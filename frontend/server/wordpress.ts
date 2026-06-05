import { resolveWordpressTransactionType } from "./crmPayloads.ts";

function requireWordpressConfig(config) {
  if (!config.wordpressBaseUrl || !config.wordpressUsername || !config.wordpressAppPassword) {
    const error = new Error("Missing required WordPress config: WORDPRESS_BASE_URL, WORDPRESS_USERNAME or WORDPRESS_APP_PASSWORD");
    error.statusCode = 500;
    throw error;
  }
}

function binaryLength(value) {
  if (!value) return 0;
  if (typeof value.byteLength === "number") return value.byteLength;
  if (typeof value.length === "number") return value.length;
  return 0;
}

function createBasicAuthToken(username, password) {
  const credentials = `${username}:${password}`;
  const hasBuffer = typeof Buffer !== "undefined" && typeof Buffer.from === "function";

  if (hasBuffer) {
    return Buffer.from(credentials).toString("base64");
  }

  if (typeof btoa === "function") {
    return btoa(credentials);
  }

  throw new Error("No base64 encoder disponible para autenticar contra WordPress.");
}

function cleanFilename(value) {
  return String(value || "property-image.jpg")
    .replace(/[/\\?%*:|"<>]/g, "-")
    .trim()
    .slice(0, 160) || "property-image.jpg";
}

function filenameStem(value) {
  return cleanFilename(value)
    .replace(/\.[^.]+$/, "")
    .trim();
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function selectValue(value) {
  if (typeof value === "object" && value !== null) return value.value || "";
  return value || "";
}

function numberValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function wpFeature(value) {
  return `\u2705 ${value}`;
}

function buildPropertyFeatures(property) {
  {
    const featuredText = String(property.caracteristicas_destacadas || "");
    const values = [
      property.amueblado ? wpFeature("Amueblado") : wpFeature("Sin Amueblar"),
      property.ascensor ? wpFeature("Elevador / Ascensor") : "",
      property.garaje ? wpFeature("Garaje privado") : "",
      property.garaje_incluido_precio ? wpFeature("Plaza de parking incluida") : "",
      property.trastero ? wpFeature("Trastero") : "",
      property.terraza ? wpFeature("Terraza") : "",
      property.balcon ? wpFeature("Balc\u00f3n") : "",
      property.patio ? wpFeature("Patio") : "",
      property.jardin ? wpFeature("Jard\u00edn privado") : "",
      property.armarios_empotrados ? wpFeature("Armarios empotrados") : "",
      selectValue(property.calefaccion_tipo) === "Individual" ? wpFeature("Calefacci\u00f3n individual") : "",
      selectValue(property.calefaccion_tipo) === "Central" ? wpFeature("Calefacci\u00f3n central") : "",
      selectValue(property.calefaccion_combustible) === "Gas natural" ? wpFeature("Gas natural") : "",
      selectValue(property.estado_vivienda) === "Obra nueva" ? wpFeature("A estrenar") : "",
      featuredText.includes("Cocina equipada") ? wpFeature("Cocina equipada") : "",
      featuredText.includes("Cocina independiente") ? wpFeature("Cocina independiente") : "",
      featuredText.includes("Suelo de madera") ? wpFeature("Suelo de madera") : "",
      featuredText.includes("Zona tranquila") ? wpFeature("Zona tranquila") : "",
      featuredText.includes("Cerca de supermercado") ? wpFeature("Cerca de supermercado") : "",
      featuredText.includes("Cerca de colegios") ? wpFeature("Cerca de colegios") : "",
      featuredText.includes("Transporte publico cercano") || featuredText.includes("Transporte p\u00fablico cercano") ? wpFeature("Transporte p\u00fablico cercano") : ""
    ].filter(Boolean);

    return values.filter((value, index) => values.indexOf(value) === index);
  }

  const featuredText = String(property.caracteristicas_destacadas || "");
  const values = [
    property.amueblado ? "âœ… Amueblado" : "âœ… Sin Amueblar",
    property.ascensor ? "âœ… Elevador / Ascensor" : "",
    property.garaje ? "âœ… Garaje privado" : "",
    property.garaje_incluido_precio ? "âœ… Plaza de parking incluida" : "",
    property.trastero ? "âœ… Trastero" : "",
    property.terraza ? "âœ… Terraza" : "",
    property.balcon ? "âœ… BalcÃ³n" : "",
    property.patio ? "âœ… Patio" : "",
    property.jardin ? "âœ… JardÃ­n privado" : "",
    property.armarios_empotrados ? "âœ… Armarios empotrados" : "",
    selectValue(property.calefaccion_tipo) === "Individual" ? "âœ… CalefacciÃ³n individual" : "",
    selectValue(property.calefaccion_tipo) === "Central" ? "âœ… CalefacciÃ³n central" : "",
    selectValue(property.calefaccion_combustible) === "Gas natural" ? "âœ… Gas natural" : "",
    selectValue(property.estado_vivienda) === "Obra nueva" ? "âœ… A estrenar" : "",
    featuredText.includes("Cocina equipada") ? "âœ… Cocina equipada" : "",
    featuredText.includes("Cocina independiente") ? "âœ… Cocina independiente" : "",
    featuredText.includes("Suelo de madera") ? "âœ… Suelo de madera" : "",
    featuredText.includes("Zona tranquila") ? "âœ… Zona tranquila" : "",
    featuredText.includes("Cerca de supermercado") ? "âœ… Cerca de supermercado" : "",
    featuredText.includes("Cerca de colegios") ? "âœ… Cerca de colegios" : "",
    featuredText.includes("Transporte publico cercano") || featuredText.includes("Transporte pÃºblico cercano") ? "âœ… Transporte pÃºblico cercano" : ""
  ].filter(Boolean);

  return values.filter((value, index) => values.indexOf(value) === index);
}

function buildImageIds(property) {
  return String(property.wordpress_media_ids || "")
    .split(/[\s,;]+/)
    .map((value) => Number(String(value || "").trim()))
    .filter((value) => Number.isInteger(value) && value > 0)
    .filter((value, index, values) => values.indexOf(value) === index);
}

function shouldSetFeaturedImage(config) {
  return String(config.wordpressSetFeaturedImage ?? "true") !== "false";
}

async function readJsonResponse(response) {
  const text = await response.text();

  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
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

function isRetryableWordpressHostError(response, payload) {
  const text = typeof payload === "string" ? payload : "";
  return response.status === 405 || (response.status >= 300 && response.status < 400) || text.includes("<center><h1>405 Not Allowed</h1>");
}

async function postWordpressMedia(baseUrl, { auth, contentType, safeFilename, buffer, timeoutMs }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(`${baseUrl}/wp-json/wp/v2/media`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${safeFilename.replace(/"/g, "")}"`
      },
      body: buffer,
      redirect: "manual",
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function postWordpressProperty(baseUrl, { auth, slug, postId, payload, timeoutMs }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const endpoint = `${baseUrl}/wp-json/wp/v2/${slug}${postId ? `/${postId}` : ""}`;

  try {
    return await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      redirect: "manual",
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

function buildWordpressRequestError(response, payload, fallbackMessage) {
  const detail = typeof payload === "string" ? payload : payload?.message || JSON.stringify(payload);
  const message = response
    ? `WordPress property sync failed with HTTP ${response.status}: ${detail || response.statusText}`
    : fallbackMessage || "WordPress property sync failed.";
  const error = new Error(message);
  error.statusCode = 502;
  error.wordpressStatus = response?.status || null;
  error.details = payload || null;
  return error;
}

function mediaMatchesFilename(media, safeFilename) {
  const stem = normalizeText(filenameStem(safeFilename));
  const sourceUrl = normalizeText(media?.source_url || media?.guid?.rendered || "");
  const title = normalizeText(media?.title?.raw || media?.title?.rendered || "");
  const slug = normalizeText(media?.slug || "");

  return Boolean(stem && (sourceUrl.includes(stem) || title.includes(stem) || slug.includes(stem)));
}

async function findRecentlyUploadedMedia(baseUrls, { auth, safeFilename, timeoutMs }) {
  const search = normalizeText(filenameStem(safeFilename)).split(" ").slice(0, 6).join(" ");
  if (!search) return null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    for (const baseUrl of baseUrls) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const url = new URL(`${baseUrl}/wp-json/wp/v2/media`);
        url.searchParams.set("search", search);
        url.searchParams.set("per_page", "10");
        url.searchParams.set("orderby", "date");
        url.searchParams.set("order", "desc");
        url.searchParams.set("context", "edit");

        const response = await fetch(url, {
          headers: { Authorization: `Basic ${auth}` },
          redirect: "manual",
          signal: controller.signal
        });
        const payload = await readJsonResponse(response);

        if (response.ok && Array.isArray(payload)) {
          const media = payload.find((item) => mediaMatchesFilename(item, safeFilename)) || payload[0];
          if (media?.id) {
            return {
              id: media.id,
              url: media.source_url || media.guid?.rendered || "",
              title: media.title?.rendered || safeFilename,
              mimeType: media.mime_type || ""
            };
          }
        }
      } catch {
        // Best-effort recovery for uploads that succeeded but returned a bad proxy response.
      } finally {
        clearTimeout(timeout);
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  return null;
}

export async function uploadWordpressMedia(config, { buffer, filename, mimeType }) {
  requireWordpressConfig(config);

  if (!binaryLength(buffer)) {
    const error = new Error("La imagen no puede estar vacia.");
    error.statusCode = 400;
    throw error;
  }

  const contentType = String(mimeType || "application/octet-stream").toLowerCase();
  if (!contentType.startsWith("image/")) {
    const error = new Error("Solo se pueden subir archivos de imagen.");
    error.statusCode = 400;
    throw error;
  }

  const safeFilename = cleanFilename(filename);
  const auth = createBasicAuthToken(config.wordpressUsername, config.wordpressAppPassword);
  const baseUrlCandidates = buildWordpressBaseUrlCandidates(config.wordpressBaseUrl);
  let response = null;
  let payload = null;
  let lastError = null;

  for (const baseUrl of baseUrlCandidates) {
    try {
      response = await postWordpressMedia(baseUrl, {
        auth,
        contentType,
        safeFilename,
        buffer,
        timeoutMs: Number(config.wordpressUploadTimeoutMs || 30000)
      });
      payload = await readJsonResponse(response);

      if (response.ok) break;

      if (isRetryableWordpressHostError(response, payload)) {
        const recoveredMedia = await findRecentlyUploadedMedia(baseUrlCandidates, {
          auth,
          safeFilename,
          timeoutMs: Number(config.wordpressUploadTimeoutMs || 30000)
        });

        if (recoveredMedia) return recoveredMedia;
        continue;
      }

      break;
    } catch (error) {
      lastError = error;
      if (error.name !== "AbortError") break;
    }
  }

  if ((lastError?.name === "AbortError" || (response && !response.ok && isRetryableWordpressHostError(response, payload)))) {
    const recoveredMedia = await findRecentlyUploadedMedia(baseUrlCandidates, {
      auth,
      safeFilename,
      timeoutMs: Number(config.wordpressUploadTimeoutMs || 30000)
    });

    if (recoveredMedia) return recoveredMedia;
  }

  if (!response) {
    const error = new Error(lastError?.name === "AbortError" ? "WordPress media upload timed out." : lastError?.message || "WordPress media upload failed.");
    error.statusCode = 502;
    throw error;
  }

  if (!response.ok) {
    const detail = typeof payload === "string" ? payload : payload?.message || JSON.stringify(payload);
    const error = new Error(`WordPress media upload failed with HTTP ${response.status}: ${detail || response.statusText}`);
    error.statusCode = response.status === 401 || response.status === 403 ? 502 : 500;
    throw error;
  }

  return {
    id: payload.id,
    url: payload.source_url || payload.guid?.rendered || "",
    title: payload.title?.rendered || safeFilename,
    mimeType: payload.mime_type || contentType
  };
}

export function buildWordpressPropertyPayload(config, property) {
  const imageIds = buildImageIds(property);
  const surfaceM2 = numberValue(property.superficie_util_m2) || numberValue(property.superficie_construida_m2);
  const transactionType = resolveWordpressTransactionType(property);
  const payload = {
    title: property.titulo || property.referencia || "Propiedad",
    status: selectValue(property.estado_publicacion) === "Activa" ? "publish" : "draft",
    "tipo-de-transaccion": [transactionType.id],
    acf: {
      descripcion: property.descripcion || "",
      ubicacion: [property.direccion, property.barrio, property.ciudad, property.provincia].filter(Boolean).join(", "),
      referencia: property.referencia || "",
      precio: numberValue(property.precio),
      superficie_habitable: surfaceM2,
      n_habitaciones: numberValue(property.habitaciones),
      n_banos: numberValue(property.banos),
      amueblado: property.amueblado ? "Si" : "No",
      caracteristicas: buildPropertyFeatures(property)
    }
  };

  if (imageIds.length) {
    payload.acf.imagenes = imageIds;
  }

  if (imageIds.length && shouldSetFeaturedImage(config)) {
    payload.featured_media = imageIds[0];
  }

  return payload;
}

export async function syncWordpressProperty(config, property) {
  requireWordpressConfig(config);

  const slug = String(config.wordpressPropertiesCptSlug || "propiedad").trim() || "propiedad";
  const auth = createBasicAuthToken(config.wordpressUsername, config.wordpressAppPassword);
  const baseUrlCandidates = buildWordpressBaseUrlCandidates(config.wordpressBaseUrl);
  const postId = Number(property.wordpress_post_id || 0) || null;
  const payload = buildWordpressPropertyPayload(config, property);
  let response = null;
  let responsePayload = null;
  let lastError = null;

  for (const baseUrl of baseUrlCandidates) {
    try {
      response = await postWordpressProperty(baseUrl, {
        auth,
        slug,
        postId,
        payload,
        timeoutMs: Number(config.wordpressUploadTimeoutMs || 30000)
      });
      responsePayload = await readJsonResponse(response);

      if (response.ok) break;
      if (isRetryableWordpressHostError(response, responsePayload)) continue;
      break;
    } catch (error) {
      lastError = error;
      if (error.name !== "AbortError") break;
    }
  }

  if (!response) {
    const error = new Error(lastError?.name === "AbortError" ? "WordPress property sync timed out." : lastError?.message || "WordPress property sync failed.");
    error.statusCode = 502;
    throw error;
  }

  if (!response.ok) {
    throw buildWordpressRequestError(response, responsePayload);
  }

  return {
    id: responsePayload.id,
    url: responsePayload.link || responsePayload.guid?.rendered || "",
    status: responsePayload.status || payload.status,
    payload
  };
}

export async function deleteWordpressProperty(config, postId) {
  requireWordpressConfig(config);

  const id = Number(postId || 0);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("El ID del post de WordPress no es valido.");
    error.statusCode = 400;
    throw error;
  }

  const slug = String(config.wordpressPropertiesCptSlug || "propiedad").trim() || "propiedad";
  const auth = createBasicAuthToken(config.wordpressUsername, config.wordpressAppPassword);
  const baseUrlCandidates = buildWordpressBaseUrlCandidates(config.wordpressBaseUrl);
  let response = null;
  let responsePayload = null;
  let lastError = null;

  for (const baseUrl of baseUrlCandidates) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Number(config.wordpressUploadTimeoutMs || 30000));

    try {
      const endpoint = new URL(`${baseUrl}/wp-json/wp/v2/${slug}/${id}`);
      endpoint.searchParams.set("force", "false");
      response = await fetch(endpoint, {
        method: "DELETE",
        headers: { Authorization: `Basic ${auth}` },
        redirect: "manual",
        signal: controller.signal
      });
      responsePayload = await readJsonResponse(response);

      if (response.ok) break;
      if (isRetryableWordpressHostError(response, responsePayload)) continue;
      break;
    } catch (error) {
      lastError = error;
      if (error.name !== "AbortError") break;
    } finally {
      clearTimeout(timeout);
    }
  }

  if (!response) {
    const error = new Error(lastError?.name === "AbortError" ? "WordPress property delete timed out." : lastError?.message || "WordPress property delete failed.");
    error.statusCode = 502;
    throw error;
  }

  if (!response.ok) {
    throw buildWordpressRequestError(response, responsePayload, "WordPress property delete failed.");
  }

  return {
    id,
    status: responsePayload?.status || (responsePayload?.deleted ? "deleted" : "trash")
  };
}
