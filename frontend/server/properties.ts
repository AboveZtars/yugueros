function selectValue(value) {
  if (typeof value === "object" && value !== null) return value.value || "";
  return value || "";
}

function numberValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function includesText(value, query) {
  return String(value || "").toLowerCase().includes(query);
}

function parseDateBoundary(value, endOfDay = false) {
  const text = String(value || "").trim();
  if (!text) return null;

  const candidate = text.includes("T") ? text : `${text}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`;
  const timestamp = Date.parse(candidate);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function matchesDateRange(row, filters) {
  const fromTimestamp = parseDateBoundary(filters.dateFrom, false);
  const toTimestamp = parseDateBoundary(filters.dateTo, true);

  if (fromTimestamp === null && toTimestamp === null) return true;

  const rowTimestamp = Date.parse(row.fecha_actualizacion_portal || row.last_wordpress_sync || row.ultima_sync || "");
  if (Number.isNaN(rowTimestamp)) return false;
  if (fromTimestamp !== null && rowTimestamp < fromTimestamp) return false;
  if (toTimestamp !== null && rowTimestamp > toTimestamp) return false;
  return true;
}

export function getWordpressSyncStatus(row) {
  const syncWordpress = Boolean(row.sync_wordpress);
  const wordpressSyncError = String(row.wordpress_sync_error || "").trim();
  const lastWordpressSync = row.last_wordpress_sync || "";
  const wordpressPostId = row.wordpress_post_id ?? null;

  if (!syncWordpress) return "No sincronizada";
  if (wordpressSyncError) return "Error";
  if (lastWordpressSync) return "Sincronizada";
  if (wordpressPostId) return "Pendiente";
  return "Pendiente";
}

export function mapProperty(row) {
  return {
    id: row.id,
    referencia: row.referencia || "",
    titulo: row.titulo || "Sin titulo",
    operacion: selectValue(row.operacion) || "Desconocido",
    tipoTransaccionId: row.tipo_transaccion_id ?? null,
    tipoTransaccionNombre: row.tipo_transaccion_nombre || "",
    tipoTransaccionSlug: row.tipo_transaccion_slug || "",
    tipoInmueble: selectValue(row.tipo_inmueble) || "Sin tipo",
    estadoPublicacion: selectValue(row.estado_publicacion) || "",
    precio: numberValue(row.precio),
    precioM2: numberValue(row.precio_m2),
    superficieConstruidaM2: numberValue(row.superficie_construida_m2),
    superficieUtilM2: numberValue(row.superficie_util_m2),
    habitaciones: row.habitaciones ?? null,
    banos: row.banos ?? null,
    planta: row.planta ?? null,
    direccion: row.direccion || "",
    barrio: row.barrio || "",
    ciudad: row.ciudad || "",
    provincia: row.provincia || "",
    zonaTexto: row.zona_texto || "",
    exterior: Boolean(row.exterior),
    ascensor: Boolean(row.ascensor),
    garaje: Boolean(row.garaje),
    garajeIncluidoPrecio: Boolean(row.garaje_incluido_precio),
    trastero: Boolean(row.trastero),
    terraza: Boolean(row.terraza),
    balcon: Boolean(row.balcon),
    jardin: Boolean(row.jardin),
    patio: Boolean(row.patio),
    amueblado: Boolean(row.amueblado),
    armariosEmpotrados: Boolean(row.armarios_empotrados),
    estadoVivienda: selectValue(row.estado_vivienda) || "Desconocido",
    orientacion: row.orientacion || "",
    calefaccionTipo: selectValue(row.calefaccion_tipo) || "Desconocido",
    calefaccionCombustible: selectValue(row.calefaccion_combustible) || "Desconocido",
    gastosComunidadMes: numberValue(row.gastos_comunidad_mes),
    certificadoEnergeticoEstado: selectValue(row.certificado_energetico_estado) || "Desconocido",
    caracteristicasDestacadas: row.caracteristicas_destacadas || "",
    descripcion: row.descripcion || "",
    urlPublica: row.url_publica || "",
    fuente: row.fuente || "",
    fechaActualizacionPortal: row.fecha_actualizacion_portal || "",
    multimediaFotosCount: numberValue(row.multimedia_fotos_count),
    imagenesUrls: row.imagenes_urls || "",
    wordpressMediaIds: row.wordpress_media_ids || "",
    syncWordpress: Boolean(row.sync_wordpress),
    wordpressPostId: row.wordpress_post_id ?? null,
    wordpressUrl: row.wordpress_url || "",
    lastWordpressSync: row.last_wordpress_sync || "",
    wordpressSyncError: row.wordpress_sync_error || "",
    wordpressSyncStatus: getWordpressSyncStatus(row),
    tienePlano: Boolean(row.tiene_plano),
    tieneVideo: Boolean(row.tiene_video),
    tieneTourVirtual: Boolean(row.tiene_tour_virtual),
    needsReview: Boolean(row.needs_review),
    reviewReason: row.review_reason || ""
  };
}

export function buildPropertiesSummary(rows) {
  const prices = rows.map((row) => numberValue(row.precio)).filter((value) => value > 0);
  const activeCount = rows.filter((row) => selectValue(row.estado_publicacion) === "Activa").length;
  const saleCount = rows.filter((row) => selectValue(row.operacion) === "Venta").length;

  return {
    kpis: {
      total: rows.length,
      activas: activeCount,
      venta: saleCount,
      precioMedio: prices.length ? Math.round(prices.reduce((sum, value) => sum + value, 0) / prices.length) : 0
    }
  };
}

export function filterProperties(rows, filters = {}) {
  const search = String(filters.search || "").trim().toLowerCase();
  const operacion = String(filters.operacion || "").trim();
  const tipoInmueble = String(filters.tipoInmueble || "").trim();
  const ciudad = String(filters.ciudad || "").trim().toLowerCase();
  const precioMax = Number(filters.precioMax || 0);
  const mustHave = String(filters.mustHave || "").trim();

  return rows.filter((row) => {
    if (operacion && selectValue(row.operacion) !== operacion) return false;
    if (tipoInmueble && selectValue(row.tipo_inmueble) !== tipoInmueble) return false;
    if (ciudad && !includesText(row.ciudad, ciudad)) return false;
    if (precioMax > 0 && numberValue(row.precio) > precioMax) return false;
    if (mustHave && !row[mustHave]) return false;
    if (!matchesDateRange(row, filters)) return false;

    if (!search) return true;

    return [
      row.referencia,
      row.titulo,
      row.direccion,
      row.barrio,
      row.ciudad,
      row.provincia,
      row.zona_texto,
      row.descripcion,
      row.caracteristicas_destacadas
    ].some((value) => includesText(value, search));
  });
}

export function getFilteredProperties(rows, filters = {}, limit = 50) {
  const sorted = filterProperties(rows, filters).sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
  const limited = typeof limit === "number" && Number.isFinite(limit) ? sorted.slice(0, limit) : sorted;
  return limited.map(mapProperty);
}
