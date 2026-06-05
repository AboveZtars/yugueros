import crypto from "node:crypto";

let jwtAuthCache = null;
const resolvedTableIdCache = new Map();
const fieldsCache = new Map();

function getList(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

function requireBaserowConfig(config) {
  const hasTokenAuth = Boolean(config.baserowApiToken);
  const hasJwtAuth = Boolean(config.baserowEmail && config.baserowPassword);

  if (!hasTokenAuth && !hasJwtAuth) {
    const error = new Error("Missing required Baserow config: BASEROW_API_TOKEN or BASEROW_EMAIL/BASEROW_PASSWORD");
    error.statusCode = 500;
    throw error;
  }
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let payload = null;

  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!response.ok) {
    const detail = typeof payload === "string" ? payload : JSON.stringify(payload);
    const error = new Error(`Baserow request failed with HTTP ${response.status}: ${detail || response.statusText}`);
    error.baserowStatus = response.status;
    error.details = payload;
    error.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    throw error;
  }

  return payload;
}

async function getBaserowHeaders(config) {
  if (config.baserowApiToken) {
    return {
      Authorization: `Token ${config.baserowApiToken}`
    };
  }

  if (!jwtAuthCache || jwtAuthCache.expiresAt <= Date.now()) {
    const auth = await requestJson(`${config.baserowBaseUrl}/api/user/token-auth/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: config.baserowEmail,
        password: config.baserowPassword
      })
    });

    if (!auth?.access_token) {
      const error = new Error("Baserow did not return a JWT access token.");
      error.statusCode = 502;
      throw error;
    }

    jwtAuthCache = {
      token: auth.access_token,
      expiresAt: Date.now() + 50 * 60 * 1000
    };
  }

  return {
    Authorization: `JWT ${jwtAuthCache.token}`
  };
}

function clearBaserowAuthCache() {
  jwtAuthCache = null;
}

async function requestJsonWithAuthRetry(url, config, headers, options = {}) {
  try {
    return await requestJson(url, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  } catch (error) {
    if (config.baserowApiToken || error.baserowStatus !== 401) throw error;

    clearBaserowAuthCache();
    const retryHeaders = await getBaserowHeaders(config);
    return requestJson(url, { ...options, headers: { ...retryHeaders, ...(options.headers || {}) } });
  }
}

async function resolveTableId(config, headers, explicitTableId, tableName) {
  if (explicitTableId) return explicitTableId;
  if (resolvedTableIdCache.has(tableName)) return resolvedTableIdCache.get(tableName);

  const workspaces = getList(await requestJson(`${config.baserowBaseUrl}/api/workspaces/`, { headers }));
  const workspace = config.workspaceName ? workspaces.find((item) => item.name === config.workspaceName) : workspaces[0];
  if (!workspace) {
    const error = new Error("Baserow workspace not found.");
    error.statusCode = 500;
    throw error;
  }

  const applications = getList(await requestJson(`${config.baserowBaseUrl}/api/applications/workspace/${workspace.id}/`, { headers }));
  const database = applications.find((item) => item.type === "database" && item.name === config.databaseName);
  if (!database) {
    const error = new Error(`Baserow database "${config.databaseName}" not found.`);
    error.statusCode = 500;
    throw error;
  }

  const embeddedTable = database.tables?.find((item) => item.name === tableName);
  if (embeddedTable?.id) {
    resolvedTableIdCache.set(tableName, embeddedTable.id);
    return embeddedTable.id;
  }

  const tables = getList(await requestJson(`${config.baserowBaseUrl}/api/database/tables/database/${database.id}/`, { headers }));
  const table = tables.find((item) => item.name === tableName);
  if (!table) {
    const error = new Error(`Baserow table "${tableName}" not found.`);
    error.statusCode = 500;
    throw error;
  }

  resolvedTableIdCache.set(tableName, table.id);
  return table.id;
}

async function getBaserowContext(config, explicitTableId, tableName) {
  requireBaserowConfig(config);

  const headers = await getBaserowHeaders(config);
  const tableId = await resolveTableId(config, headers, explicitTableId, tableName);

  return { headers, tableId };
}

async function fetchTableFields(config, headers, tableId) {
  if (fieldsCache.has(tableId)) return fieldsCache.get(tableId);

  const fields = getList(await requestJson(`${config.baserowBaseUrl}/api/database/fields/table/${tableId}/`, { headers }));
  fieldsCache.set(tableId, fields);
  return fields;
}

function mapSelectValue(fields, fieldName, value) {
  if (!value) return null;
  const field = fields.find((item) => item.name === fieldName);
  const option = field?.select_options?.find((item) => item.value === value);

  if (!option) {
    const error = new Error(`Baserow select option "${value}" not found for "${fieldName}".`);
    error.statusCode = 400;
    throw error;
  }

  return option.id;
}

function cleanText(value) {
  return String(value || "").trim();
}

function cleanNumber(value, fieldLabel) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    const error = new Error(`${fieldLabel} debe ser un numero valido.`);
    error.statusCode = 400;
    throw error;
  }

  return parsed;
}

function cleanBoolean(value) {
  return Boolean(value);
}

function cleanDate(value) {
  const text = cleanText(value);
  return text || null;
}

function hasField(fields, fieldName) {
  return fields.some((field) => field.name === fieldName);
}

function isWritableField(field) {
  if (!field || field.read_only) return false;
  return !["created_on", "last_modified", "created_by", "last_modified_by", "formula", "lookup", "rollup"].includes(field.type);
}

function normalizeBaserowWriteValue(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (Object.hasOwn(value, "id") && Object.hasOwn(value, "value")) return value.id;
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeBaserowWriteValue(item));
  }

  return value;
}

function buildRowRestorePayload(row, fields) {
  const payload = {};
  const fieldNames = new Set(fields.filter(isWritableField).map((field) => field.name));

  for (const [key, value] of Object.entries(row || {})) {
    if (fieldNames.has(key)) {
      payload[key] = normalizeBaserowWriteValue(value);
    }
  }

  return payload;
}

function buildLeadPayload(input, fields) {
  const nombreCompleto = cleanText(input.nombreCompleto);
  const telefono = cleanText(input.telefono);
  const email = cleanText(input.email);
  const categoria = cleanText(input.categoria) || "Desconocido";
  const tipoInmueble = cleanText(input.tipoInmueble) || "Sin tipo";
  const rolDetectado = cleanText(input.rolDetectado) || "Lead";
  const fuente = cleanText(input.fuente);
  const zona = cleanText(input.zona);
  const notas = cleanText(input.notas);

  if (!nombreCompleto) {
    const error = new Error("El nombre del lead es obligatorio.");
    error.statusCode = 400;
    throw error;
  }

  if (!telefono && !email) {
    const error = new Error("Anade al menos telefono o email.");
    error.statusCode = 400;
    throw error;
  }

  const hashSource = [nombreCompleto.toLowerCase(), telefono, email.toLowerCase(), Date.now()].join("|");

  return {
    nombre_origen_excel: nombreCompleto,
    nombre_origen_excel_raw: nombreCompleto,
    nombre_completo: nombreCompleto,
    telefono_1: telefono || null,
    email: email || null,
    categoria_cliente: mapSelectValue(fields, "categoria_cliente", categoria),
    rol_detectado: mapSelectValue(fields, "rol_detectado", rolDetectado),
    tipo_inmueble: mapSelectValue(fields, "tipo_inmueble", tipoInmueble),
    zona_o_referencia_texto: zona || null,
    fuente: fuente || null,
    notas: notas || null,
    origen_importacion: "Dashboard manual",
    needs_review: false,
    hash_dedupe: crypto.createHash("sha1").update(hashSource).digest("hex").slice(0, 24),
    fecha_importacion: new Date().toISOString()
  };
}

export function buildPropertyPayload(input, fields) {
  const referencia = cleanText(input.referencia);
  const titulo = cleanText(input.titulo);
  const operacion = cleanText(input.operacion) || "Venta";
  const tipoInmueble = cleanText(input.tipoInmueble) || "Piso";
  const estadoPublicacion = cleanText(input.estadoPublicacion) || "Activa";
  const ciudad = cleanText(input.ciudad);
  const precio = cleanNumber(input.precio, "El precio");

  if (!referencia) {
    const error = new Error("La referencia es obligatoria.");
    error.statusCode = 400;
    throw error;
  }

  if (!titulo) {
    const error = new Error("El titulo de la propiedad es obligatorio.");
    error.statusCode = 400;
    throw error;
  }

  if (precio === null || precio <= 0) {
    const error = new Error("El precio debe ser mayor que cero.");
    error.statusCode = 400;
    throw error;
  }

  if (!ciudad) {
    const error = new Error("La ciudad es obligatoria.");
    error.statusCode = 400;
    throw error;
  }

  const superficieConstruida = cleanNumber(input.superficieConstruidaM2, "La superficie construida");
  const precioM2 = cleanNumber(input.precioM2, "El precio por m2");

  const payload = {
    referencia,
    titulo,
    operacion: mapSelectValue(fields, "operacion", operacion),
    tipo_inmueble: mapSelectValue(fields, "tipo_inmueble", tipoInmueble),
    estado_publicacion: mapSelectValue(fields, "estado_publicacion", estadoPublicacion),
    precio,
    precio_m2: precioM2 || (superficieConstruida ? Math.round(precio / superficieConstruida) : null),
    superficie_construida_m2: superficieConstruida,
    superficie_util_m2: cleanNumber(input.superficieUtilM2, "La superficie util"),
    habitaciones: cleanNumber(input.habitaciones, "Las habitaciones"),
    banos: cleanNumber(input.banos, "Los banos"),
    planta: cleanNumber(input.planta, "La planta"),
    exterior: cleanBoolean(input.exterior),
    ascensor: cleanBoolean(input.ascensor),
    garaje: cleanBoolean(input.garaje),
    garaje_incluido_precio: cleanBoolean(input.garajeIncluidoPrecio),
    trastero: cleanBoolean(input.trastero),
    terraza: cleanBoolean(input.terraza),
    balcon: cleanBoolean(input.balcon),
    jardin: cleanBoolean(input.jardin),
    amueblado: cleanBoolean(input.amueblado),
    armarios_empotrados: cleanBoolean(input.armariosEmpotrados),
    patio: cleanBoolean(input.patio),
    estado_vivienda: mapSelectValue(fields, "estado_vivienda", cleanText(input.estadoVivienda) || "Desconocido"),
    orientacion: cleanText(input.orientacion) || null,
    calefaccion_tipo: mapSelectValue(fields, "calefaccion_tipo", cleanText(input.calefaccionTipo) || "Desconocido"),
    calefaccion_combustible: mapSelectValue(fields, "calefaccion_combustible", cleanText(input.calefaccionCombustible) || "Desconocido"),
    gastos_comunidad_mes: cleanNumber(input.gastosComunidadMes, "Los gastos de comunidad"),
    certificado_energetico_estado: mapSelectValue(fields, "certificado_energetico_estado", cleanText(input.certificadoEnergeticoEstado) || "Desconocido"),
    caracteristicas_destacadas: cleanText(input.caracteristicasDestacadas) || null,
    direccion: cleanText(input.direccion) || null,
    barrio: cleanText(input.barrio) || null,
    ciudad,
    provincia: cleanText(input.provincia) || "Salamanca",
    zona_texto: cleanText(input.zonaTexto) || null,
    descripcion: cleanText(input.descripcion) || null,
    url_publica: cleanText(input.urlPublica) || null,
    fuente: cleanText(input.fuente) || "Dashboard manual",
    fecha_actualizacion_portal: cleanDate(input.fechaActualizacionPortal),
    multimedia_fotos_count: cleanNumber(input.multimediaFotosCount, "El numero de fotos"),
    imagenes_urls: cleanText(input.imagenesUrls) || null,
    tiene_plano: cleanBoolean(input.tienePlano),
    tiene_video: cleanBoolean(input.tieneVideo),
    tiene_tour_virtual: cleanBoolean(input.tieneTourVirtual),
    sync_wordpress: true,
    ultima_sync: new Date().toISOString(),
    needs_review: cleanBoolean(input.needsReview),
    review_reason: cleanText(input.reviewReason) || null
  };

  if (hasField(fields, "wordpress_media_ids")) {
    payload.wordpress_media_ids = cleanText(input.wordpressMediaIds) || null;
  }

  return payload;
}

export async function fetchClientesRows(config) {
  const { headers, tableId } = await getBaserowContext(config, config.clientesTableId, config.clientesTableName);
  const rows = [];
  let page = 1;

  while (true) {
    const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/`);
    url.searchParams.set("user_field_names", "true");
    url.searchParams.set("size", "200");
    url.searchParams.set("page", String(page));

    const payload = await requestJsonWithAuthRetry(url, config, headers);
    rows.push(...(payload.results || []));

    if (!payload.next) break;
    page += 1;
  }

  return rows;
}

export async function fetchBaserowTableRows(config, explicitTableId, tableName) {
  const { headers, tableId } = await getBaserowContext(config, explicitTableId, tableName);
  const rows = [];
  let page = 1;

  while (true) {
    const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/`);
    url.searchParams.set("user_field_names", "true");
    url.searchParams.set("size", "200");
    url.searchParams.set("page", String(page));

    const payload = await requestJsonWithAuthRetry(url, config, headers);
    rows.push(...(payload.results || []));

    if (!payload.next) break;
    page += 1;
  }

  return rows;
}

export async function createClienteRow(config, input) {
  const { headers, tableId } = await getBaserowContext(config, config.clientesTableId, config.clientesTableName);
  const fields = await fetchTableFields(config, headers, tableId);
  const payload = buildLeadPayload(input, fields);
  const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/`);

  url.searchParams.set("user_field_names", "true");

  return requestJsonWithAuthRetry(url, config, headers, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export async function fetchPropiedadesRows(config) {
  const { headers, tableId } = await getBaserowContext(config, config.propiedadesTableId, config.propiedadesTableName);
  const rows = [];
  let page = 1;

  while (true) {
    const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/`);
    url.searchParams.set("user_field_names", "true");
    url.searchParams.set("size", "200");
    url.searchParams.set("page", String(page));

    const payload = await requestJsonWithAuthRetry(url, config, headers);
    rows.push(...(payload.results || []));

    if (!payload.next) break;
    page += 1;
  }

  return rows;
}

export async function getPropiedadRow(config, rowId) {
  const id = Number(rowId);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("El ID de la propiedad no es valido.");
    error.statusCode = 400;
    throw error;
  }

  const { headers, tableId } = await getBaserowContext(config, config.propiedadesTableId, config.propiedadesTableName);
  const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/${id}/`);

  url.searchParams.set("user_field_names", "true");

  return requestJsonWithAuthRetry(url, config, headers);
}

export async function createPropiedadRow(config, input) {
  const { headers, tableId } = await getBaserowContext(config, config.propiedadesTableId, config.propiedadesTableName);
  const fields = await fetchTableFields(config, headers, tableId);
  const payload = buildPropertyPayload(input, fields);
  const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/`);

  url.searchParams.set("user_field_names", "true");

  return requestJsonWithAuthRetry(url, config, headers, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export async function updatePropiedadRow(config, rowId, input) {
  const id = Number(rowId);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("El ID de la propiedad no es valido.");
    error.statusCode = 400;
    throw error;
  }

  const { headers, tableId } = await getBaserowContext(config, config.propiedadesTableId, config.propiedadesTableName);
  const fields = await fetchTableFields(config, headers, tableId);
  const payload = buildPropertyPayload(input, fields);
  const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/${id}/`);

  url.searchParams.set("user_field_names", "true");

  return requestJsonWithAuthRetry(url, config, headers, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export async function patchPropiedadRow(config, rowId, payload) {
  const id = Number(rowId);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("El ID de la propiedad no es valido.");
    error.statusCode = 400;
    throw error;
  }

  const { headers, tableId } = await getBaserowContext(config, config.propiedadesTableId, config.propiedadesTableName);
  const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/${id}/`);

  url.searchParams.set("user_field_names", "true");

  return requestJsonWithAuthRetry(url, config, headers, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload || {})
  });
}

export async function updatePropiedadWordpressMetadata(config, rowId, { wordpressPostId, wordpressUrl, lastWordpressSync, wordpressSyncError }) {
  const id = Number(rowId);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("El ID de la propiedad no es valido.");
    error.statusCode = 400;
    throw error;
  }

  const { headers, tableId } = await getBaserowContext(config, config.propiedadesTableId, config.propiedadesTableName);
  const fields = await fetchTableFields(config, headers, tableId);
  const payload = {};

  if (hasField(fields, "wordpress_post_id")) payload.wordpress_post_id = wordpressPostId ?? null;
  if (hasField(fields, "wordpress_url")) payload.wordpress_url = wordpressUrl || null;
  if (hasField(fields, "last_wordpress_sync")) payload.last_wordpress_sync = lastWordpressSync || new Date().toISOString();
  if (hasField(fields, "wordpress_sync_error")) payload.wordpress_sync_error = wordpressSyncError || "";

  const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/${id}/`);
  url.searchParams.set("user_field_names", "true");

  return requestJsonWithAuthRetry(url, config, headers, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export async function deletePropiedadRow(config, rowId) {
  const id = Number(rowId);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("El ID de la propiedad no es valido.");
    error.statusCode = 400;
    throw error;
  }

  const { headers, tableId } = await getBaserowContext(config, config.propiedadesTableId, config.propiedadesTableName);
  const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/${id}/`);

  url.searchParams.set("user_field_names", "true");

  return requestJsonWithAuthRetry(url, config, headers, {
    method: "DELETE"
  });
}

export async function restorePropiedadRow(config, rowId, previousRow) {
  const id = Number(rowId);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("El ID de la propiedad no es valido.");
    error.statusCode = 400;
    throw error;
  }

  const { headers, tableId } = await getBaserowContext(config, config.propiedadesTableId, config.propiedadesTableName);
  const fields = await fetchTableFields(config, headers, tableId);
  const payload = buildRowRestorePayload(previousRow, fields);
  const url = new URL(`${config.baserowBaseUrl}/api/database/rows/table/${tableId}/${id}/`);

  url.searchParams.set("user_field_names", "true");

  return requestJsonWithAuthRetry(url, config, headers, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}
