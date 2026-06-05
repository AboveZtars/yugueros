export const CLIENTE_COLUMNS = [
  "legacy_baserow_id",
  "nombre_origen_excel",
  "nombre_origen_excel_raw",
  "nombre_completo",
  "telefono_1",
  "telefono_2",
  "email",
  "categoria_cliente",
  "rol_detectado",
  "tipo_inmueble",
  "zona_o_referencia_texto",
  "organizacion",
  "fuente",
  "notas",
  "ano_origen",
  "origen_importacion",
  "telefono_2_raw_excel",
  "tipo_inmueble_raw_excel",
  "categoria_raw_excel",
  "needs_review",
  "review_reason",
  "hash_dedupe",
  "excel_row_number",
  "fecha_importacion",
  "referencia",
  "operacion",
  "email_message_id",
  "estado_lead",
  "fecha_recepcion",
  "ultima_actualizacion",
  "dedupe_source",
  "original_subject"
];

export const PROPIEDAD_COLUMNS = [
  "legacy_baserow_id",
  "referencia",
  "titulo",
  "operacion",
  "tipo_transaccion_id",
  "tipo_transaccion_nombre",
  "tipo_transaccion_slug",
  "tipo_inmueble",
  "estado_publicacion",
  "precio",
  "precio_m2",
  "superficie_construida_m2",
  "superficie_util_m2",
  "habitaciones",
  "banos",
  "planta",
  "exterior",
  "ascensor",
  "garaje",
  "garaje_incluido_precio",
  "trastero",
  "terraza",
  "balcon",
  "jardin",
  "amueblado",
  "armarios_empotrados",
  "patio",
  "estado_vivienda",
  "orientacion",
  "calefaccion_tipo",
  "calefaccion_combustible",
  "gastos_comunidad_mes",
  "certificado_energetico_estado",
  "caracteristicas_destacadas",
  "direccion",
  "barrio",
  "ciudad",
  "provincia",
  "zona_texto",
  "descripcion",
  "url_publica",
  "fuente",
  "fecha_actualizacion_portal",
  "multimedia_fotos_count",
  "imagenes_urls",
  "tiene_plano",
  "tiene_video",
  "tiene_tour_virtual",
  "ultima_sync",
  "needs_review",
  "review_reason",
  "wordpress_post_id",
  "wordpress_url",
  "wordpress_media_ids",
  "sync_wordpress",
  "last_wordpress_sync",
  "wordpress_sync_error"
];

export const INTERACCION_COLUMNS = ["legacy_baserow_id", "lead", "fecha", "tipo_evento", "descripcion", "origen"];

export const WORDPRESS_TRANSACTION_TYPES = [
  { id: 10, name: "En Venta", slug: "en-venta", operacion: "Venta" },
  { id: 11, name: "En Alquiler", slug: "en-alquiler", operacion: "Alquiler" },
  {
    id: 12,
    name: "Alquiler / Posibilidad de Venta",
    slug: "alquiler-posibilidad-de-venta",
    operacion: "Alquiler / Posibilidad de Venta"
  },
  { id: 16, name: "TERRENO", slug: "terreno", operacion: "TERRENO" }
] as const;

export const BOOLEAN_COLUMNS = new Set([
  "needs_review",
  "exterior",
  "ascensor",
  "garaje",
  "garaje_incluido_precio",
  "trastero",
  "terraza",
  "balcon",
  "jardin",
  "amueblado",
  "armarios_empotrados",
  "patio",
  "tiene_plano",
  "tiene_video",
  "tiene_tour_virtual",
  "sync_wordpress"
]);

export function cleanText(value: unknown) {
  return String(value || "").trim();
}

export function cleanNumber(value: unknown, fieldLabel: string) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    const error = new Error(`${fieldLabel} debe ser un numero valido.`);
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  return parsed;
}

export function cleanBoolean(value: unknown) {
  return value ? 1 : 0;
}

export function cleanDate(value: unknown) {
  const text = cleanText(value);
  return text || null;
}

export function selectValue(value: unknown) {
  if (typeof value === "object" && value !== null) return (value as { value?: string }).value || "";
  return value || "";
}

function normalizeComparable(value: unknown) {
  return cleanText(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function firstArrayValue(value: unknown) {
  return Array.isArray(value) ? value[0] : value;
}

function findWordpressTransactionType(input: Record<string, unknown>) {
  const rawId = firstArrayValue(input.tipoTransaccionId ?? input.tipo_transaccion_id ?? input.wordpressTransactionTypeId ?? input["tipo-de-transaccion"]);
  const parsedId = Number(rawId || 0);

  if (Number.isInteger(parsedId) && parsedId > 0) {
    return WORDPRESS_TRANSACTION_TYPES.find((item) => item.id === parsedId) || null;
  }

  const slug = cleanText(input.tipoTransaccionSlug ?? input.tipo_transaccion_slug);
  if (slug) {
    return WORDPRESS_TRANSACTION_TYPES.find((item) => item.slug === slug) || null;
  }

  const name = normalizeComparable(input.tipoTransaccionNombre ?? input.tipo_transaccion_nombre);
  if (name) {
    return WORDPRESS_TRANSACTION_TYPES.find((item) => normalizeComparable(item.name) === name) || null;
  }

  const operacion = normalizeComparable(selectValue(input.operacion));
  if (operacion) {
    return WORDPRESS_TRANSACTION_TYPES.find((item) => normalizeComparable(item.operacion) === operacion || normalizeComparable(item.name) === operacion) || null;
  }

  return null;
}

function hasExplicitTransactionTypeInput(input: Record<string, unknown>) {
  return Boolean(
    input.tipoTransaccionId ||
      input.tipo_transaccion_id ||
      input.wordpressTransactionTypeId ||
      input["tipo-de-transaccion"] ||
      input.tipoTransaccionSlug ||
      input.tipo_transaccion_slug ||
      input.tipoTransaccionNombre ||
      input.tipo_transaccion_nombre
  );
}

export function resolveWordpressTransactionType(input: Record<string, unknown>) {
  const transactionType = findWordpressTransactionType(input);

  if (transactionType) return transactionType;

  if (hasExplicitTransactionTypeInput(input)) {
    const error = new Error("El tipo de transaccion de WordPress no es valido.");
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  return WORDPRESS_TRANSACTION_TYPES[0];
}

export function legacyId(row: { id?: unknown; legacy_baserow_id?: unknown } | null | undefined) {
  const parsed = Number(row?.id || row?.legacy_baserow_id || 0);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function stableHash(input: string) {
  let hashA = 0x811c9dc5;
  let hashB = 0x01000193;

  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    hashA ^= code;
    hashA = Math.imul(hashA, 0x01000193) >>> 0;
    hashB ^= code;
    hashB = Math.imul(hashB, 0x45d9f3b) >>> 0;
  }

  return `${hashA.toString(16).padStart(8, "0")}${hashB.toString(16).padStart(8, "0")}${input.length
    .toString(16)
    .padStart(8, "0")}`.slice(0, 24);
}

export function normalizeRow<T extends Record<string, unknown> | null | undefined>(row: T) {
  if (!row) return row;
  const normalized = { ...row };

  for (const column of BOOLEAN_COLUMNS) {
    if (Object.hasOwn(normalized, column)) {
      normalized[column] = Boolean(normalized[column]);
    }
  }

  return normalized;
}

export function filterPayload(payload: Record<string, unknown> | null | undefined, allowedColumns: string[]) {
  const allowed = new Set(allowedColumns);
  const filtered: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(payload || {})) {
    if (!allowed.has(key)) continue;
    filtered[key] = BOOLEAN_COLUMNS.has(key) ? cleanBoolean(value) : value;
  }

  return filtered;
}

export function requireValidId(rowId: unknown, message: string) {
  const id = Number(rowId);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error(message);
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  return id;
}

export function buildLeadPayload(input: Record<string, unknown>) {
  const nombreCompleto = cleanText(input.nombreCompleto ?? input.nombre_completo ?? input.nombre_origen_excel);
  const telefono = cleanText(input.telefono ?? input.telefono_1);
  const email = cleanText(input.email);
  const categoria = cleanText(input.categoria ?? selectValue(input.categoria_cliente)) || "Desconocido";
  const tipoInmueble = cleanText(input.tipoInmueble ?? selectValue(input.tipo_inmueble)) || "Sin tipo";
  const rolDetectado = cleanText(input.rolDetectado ?? selectValue(input.rol_detectado)) || "Lead";
  const fuente = cleanText(input.fuente);
  const zona = cleanText(input.zona ?? input.zona_o_referencia_texto ?? input.referencia);
  const notas = cleanText(input.notas);

  if (!nombreCompleto && !input.allowIncomplete) {
    const error = new Error("El nombre del lead es obligatorio.");
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  if (!telefono && !email && !input.allowIncomplete) {
    const error = new Error("Anade al menos telefono o email.");
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  const hashSource = [nombreCompleto.toLowerCase(), telefono, email.toLowerCase(), Date.now()].join("|");
  const hashDedupe = cleanText(input.hash_dedupe) || stableHash(hashSource);
  const importedAt = cleanDate(input.fecha_importacion) || cleanDate(input.fecha_recepcion) || new Date().toISOString();

  return {
    legacy_baserow_id: input.legacy_baserow_id ?? null,
    nombre_origen_excel: cleanText(input.nombre_origen_excel) || nombreCompleto || "Sin nombre",
    nombre_origen_excel_raw: cleanText(input.nombre_origen_excel_raw) || nombreCompleto || "Sin nombre",
    nombre_completo: nombreCompleto || "Sin nombre",
    telefono_1: telefono || null,
    telefono_2: cleanText(input.telefono_2) || null,
    email: email || null,
    categoria_cliente: categoria,
    rol_detectado: rolDetectado,
    tipo_inmueble: tipoInmueble,
    zona_o_referencia_texto: zona || null,
    organizacion: cleanText(input.organizacion) || null,
    fuente: fuente || null,
    notas: notas || null,
    ano_origen: cleanText(input.ano_origen ?? input.anio) || null,
    origen_importacion: cleanText(input.origen_importacion) || "Dashboard manual",
    telefono_2_raw_excel: cleanText(input.telefono_2_raw_excel) || null,
    tipo_inmueble_raw_excel: cleanText(input.tipo_inmueble_raw_excel) || null,
    categoria_raw_excel: cleanText(input.categoria_raw_excel) || null,
    needs_review: cleanBoolean(input.needsReview ?? input.needs_review ?? (!telefono && !email)),
    review_reason: cleanText(input.reviewReason ?? input.review_reason) || (!telefono && !email ? "Migrado sin telefono ni email." : null),
    hash_dedupe: hashDedupe,
    excel_row_number: cleanText(input.excel_row_number) || null,
    fecha_importacion: importedAt,
    referencia: cleanText(input.referencia) || null,
    operacion: cleanText(input.operacion) || null,
    email_message_id: cleanText(input.email_message_id) || null,
    estado_lead: cleanText(input.estado_lead) || null,
    fecha_recepcion: cleanDate(input.fecha_recepcion),
    ultima_actualizacion: cleanDate(input.ultima_actualizacion) || new Date().toISOString(),
    dedupe_source: cleanText(input.dedupe_source) || null,
    original_subject: cleanText(input.original_subject) || null
  };
}

export function buildPropertyPayload(input: Record<string, unknown>) {
  const referencia = cleanText(input.referencia);
  const titulo = cleanText(input.titulo);
  const transactionType = resolveWordpressTransactionType(input);
  const operacion = transactionType.operacion;
  const tipoInmueble = cleanText(input.tipoInmueble ?? selectValue(input.tipo_inmueble)) || "Piso";
  const estadoPublicacion = cleanText(input.estadoPublicacion ?? selectValue(input.estado_publicacion)) || "Activa";
  const ciudad = cleanText(input.ciudad);
  const precio = cleanNumber(input.precio, "El precio");

  if (!referencia) {
    const error = new Error("La referencia es obligatoria.");
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  if (!titulo) {
    const error = new Error("El titulo de la propiedad es obligatorio.");
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  if (precio === null || precio <= 0) {
    const error = new Error("El precio debe ser mayor que cero.");
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  if (!ciudad) {
    const error = new Error("La ciudad es obligatoria.");
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  const superficieConstruida = cleanNumber(input.superficieConstruidaM2 ?? input.superficie_construida_m2, "La superficie construida");
  const precioM2 = cleanNumber(input.precioM2 ?? input.precio_m2, "El precio por m2");

  return {
    legacy_baserow_id: input.legacy_baserow_id ?? null,
    referencia,
    titulo,
    operacion,
    tipo_transaccion_id: transactionType.id,
    tipo_transaccion_nombre: transactionType.name,
    tipo_transaccion_slug: transactionType.slug,
    tipo_inmueble: tipoInmueble,
    estado_publicacion: estadoPublicacion,
    precio,
    precio_m2: precioM2 || (superficieConstruida ? Math.round(precio / superficieConstruida) : null),
    superficie_construida_m2: superficieConstruida,
    superficie_util_m2: cleanNumber(input.superficieUtilM2 ?? input.superficie_util_m2, "La superficie util"),
    habitaciones: cleanNumber(input.habitaciones, "Las habitaciones"),
    banos: cleanNumber(input.banos, "Los banos"),
    planta: cleanNumber(input.planta, "La planta"),
    exterior: cleanBoolean(input.exterior),
    ascensor: cleanBoolean(input.ascensor),
    garaje: cleanBoolean(input.garaje),
    garaje_incluido_precio: cleanBoolean(input.garajeIncluidoPrecio ?? input.garaje_incluido_precio),
    trastero: cleanBoolean(input.trastero),
    terraza: cleanBoolean(input.terraza),
    balcon: cleanBoolean(input.balcon),
    jardin: cleanBoolean(input.jardin),
    amueblado: cleanBoolean(input.amueblado),
    armarios_empotrados: cleanBoolean(input.armariosEmpotrados ?? input.armarios_empotrados),
    patio: cleanBoolean(input.patio),
    estado_vivienda: cleanText(input.estadoVivienda ?? selectValue(input.estado_vivienda)) || "Desconocido",
    orientacion: cleanText(input.orientacion) || null,
    calefaccion_tipo: cleanText(input.calefaccionTipo ?? selectValue(input.calefaccion_tipo)) || "Desconocido",
    calefaccion_combustible: cleanText(input.calefaccionCombustible ?? selectValue(input.calefaccion_combustible)) || "Desconocido",
    gastos_comunidad_mes: cleanNumber(input.gastosComunidadMes ?? input.gastos_comunidad_mes, "Los gastos de comunidad"),
    certificado_energetico_estado: cleanText(input.certificadoEnergeticoEstado ?? selectValue(input.certificado_energetico_estado)) || "Desconocido",
    caracteristicas_destacadas: cleanText(input.caracteristicasDestacadas ?? input.caracteristicas_destacadas) || null,
    direccion: cleanText(input.direccion) || null,
    barrio: cleanText(input.barrio) || null,
    ciudad,
    provincia: cleanText(input.provincia) || "Salamanca",
    zona_texto: cleanText(input.zonaTexto ?? input.zona_texto) || null,
    descripcion: cleanText(input.descripcion) || null,
    url_publica: cleanText(input.urlPublica ?? input.url_publica) || null,
    fuente: cleanText(input.fuente) || "Dashboard manual",
    fecha_actualizacion_portal: cleanDate(input.fechaActualizacionPortal ?? input.fecha_actualizacion_portal),
    multimedia_fotos_count: cleanNumber(input.multimediaFotosCount ?? input.multimedia_fotos_count, "El numero de fotos"),
    imagenes_urls: cleanText(input.imagenesUrls ?? input.imagenes_urls) || null,
    tiene_plano: cleanBoolean(input.tienePlano ?? input.tiene_plano),
    tiene_video: cleanBoolean(input.tieneVideo ?? input.tiene_video),
    tiene_tour_virtual: cleanBoolean(input.tieneTourVirtual ?? input.tiene_tour_virtual),
    sync_wordpress: true,
    ultima_sync: new Date().toISOString(),
    needs_review: cleanBoolean(input.needsReview ?? input.needs_review),
    review_reason: cleanText(input.reviewReason ?? input.review_reason) || null,
    wordpress_post_id: cleanNumber(input.wordpressPostId ?? input.wordpress_post_id, "El ID de WordPress"),
    wordpress_url: cleanText(input.wordpressUrl ?? input.wordpress_url) || null,
    wordpress_media_ids: cleanText(input.wordpressMediaIds ?? input.wordpress_media_ids) || null,
    last_wordpress_sync: cleanDate(input.lastWordpressSync ?? input.last_wordpress_sync),
    wordpress_sync_error: cleanText(input.wordpressSyncError ?? input.wordpress_sync_error) || ""
  };
}
