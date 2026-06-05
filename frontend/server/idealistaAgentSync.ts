import { createPropiedadRow, fetchPropiedadesRows, updatePropiedadWordpressMetadata } from "./sqlite.ts";
import { createPropertyWithWordpressSync } from "./propertySync.ts";
import { syncWordpressProperty } from "./wordpress.ts";

export const DEFAULT_IDEALISTA_AGENT_SLUG = "jose-antonio-yugueros-c032b350-98b9-4131-b109-74767e47defd";
export const DEFAULT_IDEALISTA_AGENT_URL = `https://www.idealista.com/pro/${DEFAULT_IDEALISTA_AGENT_SLUG}/`;
const DEFAULT_IDEALISTA_AGENT_CATEGORY_PATHS = [
  "venta-viviendas",
  "venta-terrenos",
  "venta-edificios",
  "venta-locales",
  "venta-garajes",
  "alquiler-viviendas",
  "alquiler-terrenos",
  "alquiler-edificios",
  "alquiler-locales"
];

const defaultDependencies = {
  fetchIdealistaAgentListings,
  fetchPropiedadesRows,
  createPropertyWithWordpressSync,
  createPropiedadRow,
  syncWordpressProperty,
  updatePropiedadWordpressMetadata,
  findWordpressProperty
};

function flagValue(value, defaultValue = true) {
  if (value === undefined || value === null || value === "") return defaultValue;
  return !["0", "false", "no", "off"].includes(String(value).trim().toLowerCase());
}

function numberValue(value, fallback = null) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function decodeHtml(value) {
  const named = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: "\"",
    apos: "'",
    nbsp: " ",
    euro: "euro"
  };

  return String(value || "").replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (_match, entity) => {
    const lower = entity.toLowerCase();

    if (lower.startsWith("#x")) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    }

    if (lower.startsWith("#")) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    }

    return named[lower] ?? "";
  });
}

function stripTags(value) {
  return cleanText(decodeHtml(String(value || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")));
}

export function normalizeText(value) {
  return cleanText(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function extractAttr(tag, attrName) {
  const pattern = new RegExp(`${attrName}\\s*=\\s*["']([^"']*)["']`, "i");
  const match = String(tag || "").match(pattern);
  return match ? decodeHtml(match[1]) : "";
}

function absolutizeUrl(value, baseUrl) {
  const text = decodeHtml(value);
  const propertyId = extractIdealistaAdId(text);
  if (propertyId) return `https://www.idealista.com/inmueble/${propertyId}/`;

  try {
    return new URL(text, baseUrl).toString();
  } catch {
    return cleanText(value);
  }
}

export function extractIdealistaAdId(value) {
  const text = String(value || "");
  const urlMatch = text.match(/(?:^|\/)inmueble\/(\d{6,})\/?/i);
  if (urlMatch) return urlMatch[1];

  const referenceMatch = text.match(/\bIDEALISTA[-_\s]*(\d{6,})\b/i);
  return referenceMatch ? referenceMatch[1] : "";
}

function parseInteger(value) {
  const text = String(value || "").replace(/[^\d]/g, "");
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function extractPrice(text) {
  const match = String(text || "").match(/(\d{1,3}(?:\.\d{3})+|\d+)\s*(?:euro|\u20ac)/i);
  return match ? parseInteger(match[1]) : null;
}

function extractMetric(text, pattern) {
  const match = String(text || "").match(pattern);
  return match ? parseInteger(match[1]) : null;
}

function extractDescription(html) {
  const patterns = [
    /<p\b[^>]*(?:class=["'][^"']*(?:ellipsis|item-description)[^"']*["'])[^>]*>([\s\S]*?)<\/p>/i,
    /<div\b[^>]*(?:class=["'][^"']*(?:item-description|description)[^"']*["'])[^>]*>([\s\S]*?)<\/div>/i
  ];

  for (const pattern of patterns) {
    const match = String(html || "").match(pattern);
    const text = stripTags(match?.[1] || "");
    if (text) return text;
  }

  return "";
}

function extractPhotoCount(html) {
  const match = stripTags(html).match(/\b1\s*\/\s*(\d{1,3})\b/);
  return match ? parseInteger(match[1]) : null;
}

function mergeListing(existing, next) {
  if (!existing) return next;

  return {
    ...existing,
    ...Object.fromEntries(Object.entries(next).filter(([, value]) => value !== null && value !== undefined && value !== "")),
    title: existing.title?.length >= next.title?.length ? existing.title : next.title || existing.title,
    description: existing.description?.length >= next.description?.length ? existing.description : next.description || existing.description
  };
}

function collectJsonListings(value, baseUrl, listings) {
  if (!value) return;

  if (Array.isArray(value)) {
    for (const item of value) collectJsonListings(item, baseUrl, listings);
    return;
  }

  if (typeof value !== "object") return;

  const item = value.item && typeof value.item === "object" ? value.item : value;
  const url = cleanText(item.url || item["@id"] || "");
  const adId = extractIdealistaAdId(url);

  if (adId) {
    listings.set(
      adId,
      mergeListing(listings.get(adId), {
        adId,
        urlPublica: absolutizeUrl(url, baseUrl),
        title: stripTags(item.name || item.title || ""),
        price: numberValue(item.offers?.price || item.price),
        description: stripTags(item.description || "")
      })
    );
  }

  for (const nested of Object.values(value)) {
    if (nested && typeof nested === "object") collectJsonListings(nested, baseUrl, listings);
  }
}

function parseJsonLdListings(html, baseUrl) {
  const listings = new Map();
  const scriptPattern = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match = null;

  while ((match = scriptPattern.exec(String(html || "")))) {
    try {
      collectJsonListings(JSON.parse(decodeHtml(match[1])), baseUrl, listings);
    } catch {
      // Ignore malformed JSON-LD blocks; the HTML parser below is the fallback.
    }
  }

  return listings;
}

function parseAnchorListings(html, baseUrl) {
  const listings = new Map();
  const linkPattern = /<a\b([^>]*href=["'][^"']*\/?inmueble\/(\d{6,})\/?[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const source = String(html || "");
  let match = null;

  while ((match = linkPattern.exec(source))) {
    const attrs = match[1] || "";
    const adId = match[2];
    const href = extractAttr(attrs, "href");
    const title = cleanText(extractAttr(attrs, "title") || stripTags(match[3]));

    if (!title || /^(contactar|llamar|guardar|descartar|ver telefono)$/i.test(normalizeText(title))) continue;

    const around = source.slice(Math.max(0, match.index - 1500), Math.min(source.length, match.index + 3500));
    const forward = source.slice(match.index, Math.min(source.length, match.index + 3500));
    const forwardText = stripTags(forward);

    listings.set(
      adId,
      mergeListing(listings.get(adId), {
        adId,
        urlPublica: absolutizeUrl(href, baseUrl),
        title,
        price: extractPrice(forwardText),
        surfaceM2: extractMetric(forwardText, /(\d+(?:[.,]\d+)?)\s*(?:m2|m\u00b2)/i),
        rooms: extractMetric(forwardText, /(\d+)\s*hab\b/i),
        bathrooms: extractMetric(forwardText, /(\d+)\s*ba(?:n|\u00f1)o/i),
        garage: /garaje\s+incluido/i.test(forwardText),
        photoCount: extractPhotoCount(around),
        description: extractDescription(forward)
      })
    );
  }

  return listings;
}

export function parseIdealistaAgentListings(html, baseUrl = DEFAULT_IDEALISTA_AGENT_URL) {
  const listings = new Map(parseJsonLdListings(html, baseUrl));

  for (const [adId, listing] of parseAnchorListings(html, baseUrl)) {
    listings.set(adId, mergeListing(listings.get(adId), listing));
  }

  return [...listings.values()]
    .filter((item) => item.adId && item.urlPublica && item.title)
    .map((item) => ({
      ...item,
      referencia: `IDEALISTA-${item.adId}`
    }));
}

function findNextPageUrl(html, currentUrl, seenUrls) {
  const source = String(html || "");
  const relNext = source.match(/<a\b[^>]*rel=["']next["'][^>]*>/i);
  const relHref = extractAttr(relNext?.[0] || "", "href");

  if (relHref) {
    const next = absolutizeUrl(relHref, currentUrl);
    if (!seenUrls.has(next)) return next;
  }

  const currentPage = Number(currentUrl.match(/pagina-(\d+)/i)?.[1] || 1);
  const candidates = [...source.matchAll(/href=["']([^"']*pagina-(\d+)\/?[^"']*)["']/gi)]
    .map((match) => ({
      url: absolutizeUrl(match[1], currentUrl),
      page: Number(match[2])
    }))
    .filter((item) => Number.isFinite(item.page) && item.page > currentPage && !seenUrls.has(item.url))
    .sort((a, b) => a.page - b.page);

  return candidates[0]?.url || "";
}

function uniqueValues(values) {
  return values.filter((value, index) => value && values.indexOf(value) === index);
}

function parseUrlList(value) {
  if (Array.isArray(value)) return uniqueValues(value.map(cleanText));

  return uniqueValues(
    String(value || "")
      .split(/[\r\n,]+/)
      .map(cleanText)
  );
}

function buildDefaultAgentUrls(agentUrl) {
  const baseUrl = agentUrl || DEFAULT_IDEALISTA_AGENT_URL;
  const urls = [baseUrl];

  for (const path of DEFAULT_IDEALISTA_AGENT_CATEGORY_PATHS) {
    urls.push(new URL(`${path}/`, baseUrl).toString());
  }

  return uniqueValues(urls);
}

async function fetchText(url, { fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "es-ES,es;q=0.9",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
      },
      signal: controller.signal
    });
    const text = await response.text();

    if (!response.ok) {
      const error = new Error(`Idealista request failed with HTTP ${response.status}: ${text.slice(0, 300) || response.statusText}`);
      error.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
      throw error;
    }

    return text;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchIdealistaAgentListings(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const maxPages = Math.max(1, Number(options.maxPages || 5));
  const timeoutMs = Number(options.timeoutMs || 20000);
  const seenUrls = new Set();
  const listings = new Map();
  const seedUrls = parseUrlList(options.agentUrls).length
    ? parseUrlList(options.agentUrls)
    : buildDefaultAgentUrls(options.agentUrl || DEFAULT_IDEALISTA_AGENT_URL);

  for (const seedUrl of seedUrls) {
    let pageUrl = seedUrl;

    for (let page = 0; page < maxPages && pageUrl && !seenUrls.has(pageUrl); page += 1) {
      seenUrls.add(pageUrl);
      const html = await fetchText(pageUrl, { fetchImpl, timeoutMs });

      for (const listing of parseIdealistaAgentListings(html, pageUrl)) {
        listings.set(listing.adId, mergeListing(listings.get(listing.adId), listing));
      }

      pageUrl = findNextPageUrl(html, pageUrl, seenUrls);
    }
  }

  return [...listings.values()];
}

function inferPropertyType(title) {
  const normalized = normalizeText(title);
  if (/\b(terreno|solar|parcela|suelo)\b/.test(normalized)) return "Terreno";
  if (/\b(local|nave|oficina)\b/.test(normalized)) return "Local";
  if (/\b(chalet|casa|adosado|independiente)\b/.test(normalized)) return "Chalet";
  if (/\b(edificio|hotel|hostal)\b/.test(normalized)) return "Otro";
  return "Piso";
}

function inferOperation(listing) {
  const text = normalizeText(`${listing.title || ""} ${listing.description || ""}`);
  if (/\b(alquiler|alquila|arrendamiento|mes)\b/.test(text)) return "Alquiler";
  return "Venta";
}

function parseLocationFromTitle(title, options = {}) {
  const lower = String(title || "").toLowerCase();
  const marker = " en ";
  const markerIndex = lower.lastIndexOf(marker);
  const location = markerIndex >= 0 ? title.slice(markerIndex + marker.length) : "";
  const parts = location.split(",").map(cleanText).filter(Boolean);
  const fallbackCity = cleanText(options.fallbackCity);

  if (parts.length >= 2) {
    return {
      direccion: parts.slice(0, -1).join(", "),
      ciudad: parts.at(-1)
    };
  }

  return {
    direccion: parts[0] || "",
    ciudad: fallbackCity
  };
}

function provinceFromCity(city, fallbackProvince) {
  const normalized = normalizeText(city);
  const caceresTowns = new Set(["banos de montemayor", "hervas"]);
  const zamoraTowns = new Set(["zamora"]);

  if (caceresTowns.has(normalized)) return "Caceres";
  if (zamoraTowns.has(normalized)) return "Zamora";
  return cleanText(fallbackProvince) || "Salamanca";
}

export function buildIdealistaPropertyInput(listing, options = {}) {
  const title = cleanText(listing.title) || `Propiedad Idealista ${listing.adId}`;
  const { direccion, ciudad } = parseLocationFromTitle(title, options);
  const surface = numberValue(listing.surfaceM2);
  const price = numberValue(listing.price);
  const featureValues = [
    "Alta detectada en Idealista",
    listing.photoCount ? `${listing.photoCount} fotos en Idealista` : "",
    listing.garage ? "Garaje incluido segun Idealista" : "",
    surface ? `${surface} m2 construidos segun Idealista` : ""
  ].filter(Boolean);
  const description =
    cleanText(listing.description) ||
    `Propiedad detectada automaticamente desde el listado publico de Idealista del agente Jose Antonio Yugueros. Revisar datos completos antes de operar.`;

  return {
    referencia: listing.referencia || `IDEALISTA-${listing.adId}`,
    titulo: title,
    tipoInmueble: inferPropertyType(title),
    operacion: inferOperation(listing),
    estadoPublicacion: "Activa",
    precio: price,
    precioM2: price && surface ? Math.round(price / surface) : null,
    superficieConstruidaM2: surface,
    habitaciones: numberValue(listing.rooms),
    banos: numberValue(listing.bathrooms),
    garaje: Boolean(listing.garage),
    garajeIncluidoPrecio: Boolean(listing.garage),
    direccion,
    ciudad,
    provincia: provinceFromCity(ciudad, options.fallbackProvince),
    zonaTexto: ciudad || direccion || null,
    caracteristicasDestacadas: featureValues.join(", "),
    descripcion: description,
    urlPublica: listing.urlPublica,
    fuente: "Idealista / Jose Antonio Yugueros / eXp Realty Espana",
    multimediaFotosCount: numberValue(listing.photoCount),
    estadoVivienda: "Desconocido",
    calefaccionTipo: "Desconocido",
    calefaccionCombustible: "Desconocido",
    certificadoEnergeticoEstado: "Desconocido",
    needsReview: true,
    reviewReason: "Alta automatica desde listado publico de Idealista; revisar datos completos, imagenes y referencia interna."
  };
}

function idealistaInputToRow(property) {
  return {
    referencia: property.referencia,
    titulo: property.titulo,
    operacion: property.operacion,
    tipo_inmueble: property.tipoInmueble,
    estado_publicacion: property.estadoPublicacion,
    precio: property.precio,
    precio_m2: property.precioM2,
    superficie_construida_m2: property.superficieConstruidaM2,
    superficie_util_m2: property.superficieUtilM2,
    habitaciones: property.habitaciones,
    banos: property.banos,
    planta: property.planta,
    exterior: property.exterior,
    ascensor: property.ascensor,
    garaje: property.garaje,
    garaje_incluido_precio: property.garajeIncluidoPrecio,
    trastero: property.trastero,
    terraza: property.terraza,
    balcon: property.balcon,
    jardin: property.jardin,
    amueblado: property.amueblado,
    armarios_empotrados: property.armariosEmpotrados,
    patio: property.patio,
    estado_vivienda: property.estadoVivienda,
    orientacion: property.orientacion,
    calefaccion_tipo: property.calefaccionTipo,
    calefaccion_combustible: property.calefaccionCombustible,
    gastos_comunidad_mes: property.gastosComunidadMes,
    certificado_energetico_estado: property.certificadoEnergeticoEstado,
    caracteristicas_destacadas: property.caracteristicasDestacadas,
    direccion: property.direccion,
    barrio: property.barrio,
    ciudad: property.ciudad,
    provincia: property.provincia,
    zona_texto: property.zonaTexto,
    descripcion: property.descripcion,
    url_publica: property.urlPublica,
    fuente: property.fuente,
    fecha_actualizacion_portal: property.fechaActualizacionPortal,
    multimedia_fotos_count: property.multimediaFotosCount,
    imagenes_urls: property.imagenesUrls,
    tiene_plano: property.tienePlano,
    tiene_video: property.tieneVideo,
    tiene_tour_virtual: property.tieneTourVirtual,
    wordpress_media_ids: property.wordpressMediaIds,
    sync_wordpress: true,
    needs_review: property.needsReview,
    review_reason: property.reviewReason
  };
}

function hasValue(value) {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return cleanText(value) !== "";
  return true;
}

function buildWordpressSyncRow(existingRow, property, wordpressPostIdOverride) {
  const idealistaRow = idealistaInputToRow(property);
  const merged = {};
  const keys = new Set([...Object.keys(idealistaRow), ...Object.keys(existingRow || {})]);

  for (const key of keys) {
    merged[key] = hasValue(existingRow?.[key]) ? existingRow[key] : idealistaRow[key];
  }

  if (wordpressPostIdOverride !== undefined) {
    merged.wordpress_post_id = wordpressPostIdOverride;
  }

  return merged;
}

function rowReference(row) {
  return cleanText(row?.referencia || row?.referencia_inmovilla || row?.reference);
}

function rowUrl(row) {
  return cleanText(row?.url_publica || row?.urlPublica || row?.url);
}

export function findExistingIdealistaRow(rows, property) {
  const propertyAdId = extractIdealistaAdId(`${property.referencia || ""} ${property.urlPublica || ""}`);
  const propertyReference = normalizeText(property.referencia);
  const propertyUrl = normalizeText(property.urlPublica);

  return rows.find((row) => {
    const rowAdId = extractIdealistaAdId(`${rowReference(row)} ${rowUrl(row)}`);
    if (propertyAdId && rowAdId && propertyAdId === rowAdId) return true;

    const existingReference = normalizeText(rowReference(row));
    if (propertyReference && existingReference && propertyReference === existingReference) return true;

    const existingUrl = normalizeText(rowUrl(row));
    if (propertyUrl && existingUrl && propertyUrl === existingUrl) return true;

    return false;
  });
}

function hasWordpressMetadata(row) {
  return Boolean(Number(row?.wordpress_post_id || 0) || cleanText(row?.wordpress_url));
}

function buildWordpressBaseUrlCandidates(baseUrl) {
  const primary = String(baseUrl || "").replace(/\/$/, "");
  const candidates = [];

  try {
    const parsedUrl = new URL(primary);
    if (parsedUrl.hostname.startsWith("www.")) {
      const canonicalUrl = new URL(primary);
      canonicalUrl.hostname = canonicalUrl.hostname.slice(4);
      candidates.push(canonicalUrl.toString().replace(/\/$/, ""));
    }
  } catch {
    return primary ? [primary] : [];
  }

  candidates.push(primary);
  return candidates.filter((value, index) => value && candidates.indexOf(value) === index);
}

function requireWordpressReadConfig(config) {
  if (!config.wordpressBaseUrl || !config.wordpressUsername || !config.wordpressAppPassword) {
    const error = new Error("Missing required WordPress config: WORDPRESS_BASE_URL, WORDPRESS_USERNAME or WORDPRESS_APP_PASSWORD");
    error.statusCode = 500;
    throw error;
  }
}

async function readJsonResponse(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

function postMatchesProperty(post, property, row) {
  const reference = normalizeText(property.referencia);
  const adId = extractIdealistaAdId(`${property.referencia || ""} ${property.urlPublica || ""}`);
  const rowWordpressUrl = normalizeText(row?.wordpress_url);
  const postReference = normalizeText(post?.acf?.referencia);
  const postUrl = normalizeText(post?.link || post?.guid?.rendered);

  if (reference && postReference && reference === postReference) return true;
  if (adId && postReference && postReference === normalizeText(`IDEALISTA-${adId}`)) return true;
  if (adId && postReference && postReference === normalizeText(adId)) return true;
  if (rowWordpressUrl && postUrl && rowWordpressUrl === postUrl) return true;
  return false;
}

async function fetchWordpressJson(url, auth, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: "application/json"
    }
  });
  const payload = await readJsonResponse(response);
  return { response, payload };
}

export async function findWordpressProperty(config, { property, row = null, fetchImpl = fetch } = {}) {
  requireWordpressReadConfig(config);

  const auth = Buffer.from(`${config.wordpressUsername}:${config.wordpressAppPassword}`).toString("base64");
  const slug = String(config.wordpressPropertiesCptSlug || "propiedad").trim() || "propiedad";
  const baseUrlCandidates = buildWordpressBaseUrlCandidates(config.wordpressBaseUrl);
  const postId = Number(row?.wordpress_post_id || 0) || null;

  if (postId) {
    for (const baseUrl of baseUrlCandidates) {
      const { response, payload } = await fetchWordpressJson(`${baseUrl}/wp-json/wp/v2/${slug}/${postId}?context=edit`, auth, fetchImpl);

      if (response.ok) {
        return {
          exists: true,
          id: payload.id,
          url: payload.link || payload.guid?.rendered || row?.wordpress_url || "",
          source: "wordpress_post_id"
        };
      }

      if (response.status !== 404) {
        const detail = typeof payload === "string" ? payload : payload?.message || JSON.stringify(payload);
        const error = new Error(`WordPress property lookup failed with HTTP ${response.status}: ${detail || response.statusText}`);
        error.statusCode = response.status === 401 || response.status === 403 ? 502 : 500;
        throw error;
      }
    }
  }

  const searchTerms = [property?.referencia, extractIdealistaAdId(property?.urlPublica), property?.titulo]
    .map(cleanText)
    .filter((value, index, values) => value && values.indexOf(value) === index);

  for (const term of searchTerms) {
    for (const baseUrl of baseUrlCandidates) {
      const url = new URL(`${baseUrl}/wp-json/wp/v2/${slug}`);
      url.searchParams.set("search", term);
      url.searchParams.set("per_page", "10");
      url.searchParams.set("context", "edit");

      const { response, payload } = await fetchWordpressJson(url, auth, fetchImpl);

      if (!response.ok) {
        const detail = typeof payload === "string" ? payload : payload?.message || JSON.stringify(payload);
        const error = new Error(`WordPress property search failed with HTTP ${response.status}: ${detail || response.statusText}`);
        error.statusCode = response.status === 401 || response.status === 403 ? 502 : 500;
        throw error;
      }

      const matched = Array.isArray(payload) ? payload.find((post) => postMatchesProperty(post, property, row)) : null;
      if (matched) {
        return {
          exists: true,
          id: matched.id,
          url: matched.link || matched.guid?.rendered || "",
          source: "wordpress_search"
        };
      }
    }
  }

  return null;
}

function getSyncOptions(config, options = {}) {
  const agentUrls = parseUrlList(options.agentUrls || config.idealistaAgentUrls);
  const agentUrl = options.agentUrl || config.idealistaAgentUrl || DEFAULT_IDEALISTA_AGENT_URL;

  return {
    agentUrl,
    agentUrls: agentUrls.length ? agentUrls : buildDefaultAgentUrls(agentUrl),
    maxPages: Number(options.maxPages || config.idealistaSyncMaxPages || 5),
    timeoutMs: Number(options.timeoutMs || config.idealistaSyncFetchTimeoutMs || 20000),
    validateWordpress: options.validateWordpress ?? flagValue(config.idealistaSyncValidateWordpress, true),
    fallbackCity: options.fallbackCity ?? config.idealistaSyncFallbackCity ?? "Salamanca",
    fallbackProvince: options.fallbackProvince ?? config.idealistaSyncFallbackProvince ?? "Salamanca",
    dryRun: Boolean(options.dryRun)
  };
}

function validatePropertyInput(input) {
  const missing = [];
  if (!cleanText(input.referencia)) missing.push("referencia");
  if (!cleanText(input.titulo)) missing.push("titulo");
  if (!Number(input.precio)) missing.push("precio");
  if (!cleanText(input.ciudad)) missing.push("ciudad");
  return missing;
}

async function resolveWordpressPresence(config, property, existingRow, options, deps) {
  if (options.validateWordpress) {
    return deps.findWordpressProperty(config, { property, row: existingRow });
  }

  if (existingRow && hasWordpressMetadata(existingRow)) {
    return {
      exists: true,
      id: Number(existingRow.wordpress_post_id || 0) || null,
      url: existingRow.wordpress_url || "",
      source: "sqlite_metadata"
    };
  }

  return null;
}

export async function syncIdealistaAgentProperties(config, options = {}, dependencies = {}) {
  const deps = { ...defaultDependencies, ...dependencies };
  const syncOptions = getSyncOptions(config, options);
  const listings = await deps.fetchIdealistaAgentListings(syncOptions);
  const rows = await deps.fetchPropiedadesRows(config);
  const results = [];

  for (const listing of listings) {
    const property = buildIdealistaPropertyInput(listing, syncOptions);
    const missingFields = validatePropertyInput(property);

    if (missingFields.length) {
      results.push({
        action: "error",
        reason: `Datos insuficientes desde Idealista: ${missingFields.join(", ")}`,
        referencia: property.referencia,
        titulo: property.titulo,
        urlPublica: property.urlPublica
      });
      continue;
    }

    const existingRow = findExistingIdealistaRow(rows, property);
    const wordpressPresence = await resolveWordpressPresence(config, property, existingRow, syncOptions, deps);

    if (existingRow && wordpressPresence?.exists) {
      results.push({
        action: "ignored",
        reason: "Ya existe en SQLite y WordPress.",
        rowId: existingRow.id,
        wordpressPostId: wordpressPresence.id || Number(existingRow.wordpress_post_id || 0) || null,
        referencia: property.referencia,
        titulo: property.titulo
      });
      continue;
    }

    if (syncOptions.dryRun) {
      results.push({
        action: existingRow ? "would_sync_wordpress" : wordpressPresence?.exists ? "would_create_sqlite_link_wordpress" : "would_create",
        rowId: existingRow?.id || null,
        wordpressPostId: wordpressPresence?.id || null,
        referencia: property.referencia,
        titulo: property.titulo
      });
      continue;
    }

    if (existingRow) {
      const wordpressResult = await deps.syncWordpressProperty(config, buildWordpressSyncRow(existingRow, property, wordpressPresence?.exists ? wordpressPresence.id : null));
      await deps.updatePropiedadWordpressMetadata(config, existingRow.id, {
        wordpressPostId: wordpressResult.id,
        wordpressUrl: wordpressResult.url,
        lastWordpressSync: new Date().toISOString(),
        wordpressSyncError: ""
      });
      results.push({
        action: "synced_wordpress",
        rowId: existingRow.id,
        wordpressPostId: wordpressResult.id,
        wordpressUrl: wordpressResult.url,
        referencia: property.referencia,
        titulo: property.titulo
      });
      continue;
    }

    if (wordpressPresence?.exists) {
      const row = await deps.createPropiedadRow(config, {
        ...property,
        wordpressMediaIds: ""
      });
      await deps.updatePropiedadWordpressMetadata(config, row.id, {
        wordpressPostId: wordpressPresence.id,
        wordpressUrl: wordpressPresence.url,
        lastWordpressSync: new Date().toISOString(),
        wordpressSyncError: ""
      });
      results.push({
        action: "created_sqlite_linked_wordpress",
        rowId: row.id,
        wordpressPostId: wordpressPresence.id,
        wordpressUrl: wordpressPresence.url,
        referencia: property.referencia,
        titulo: property.titulo
      });
      continue;
    }

    const created = await deps.createPropertyWithWordpressSync(config, property);
    results.push({
      action: "created",
      rowId: created.id,
      referencia: property.referencia,
      titulo: property.titulo
    });
  }

  const counts = results.reduce((acc, item) => {
    acc[item.action] = (acc[item.action] || 0) + 1;
    return acc;
  }, {});

  return {
    agentUrl: syncOptions.agentUrl,
    agentUrls: syncOptions.agentUrls,
    fetched: listings.length,
    dryRun: syncOptions.dryRun,
    counts,
    results
  };
}
