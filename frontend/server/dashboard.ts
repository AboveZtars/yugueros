const CATEGORY_LABELS = {
  Comprador: "Compradores",
  Alquiler: "Alquiler",
  Vendedor: "Vendedores",
  Otros: "Otros",
  Desconocido: "Desconocido"
};

export function normalizeCategory(value) {
  const raw = typeof value === "object" && value !== null ? value.value : value;
  const category = String(raw || "Desconocido").trim();

  if (category === "Comprador") return "Comprador";
  if (category === "Alquiler") return "Alquiler";
  if (category === "Vendedor") return "Vendedor";
  if (category === "Otros") return "Otros";
  return "Desconocido";
}

export function buildSummary(rows) {
  const counts = {
    Comprador: 0,
    Alquiler: 0,
    Vendedor: 0,
    Otros: 0,
    Desconocido: 0
  };

  for (const row of rows) {
    counts[normalizeCategory(row.categoria_cliente)] += 1;
  }

  return {
    kpis: {
      total: rows.length,
      compradores: counts.Comprador,
      alquiler: counts.Alquiler,
      vendedores: counts.Vendedor,
      otros: counts.Otros
    },
    categoryDistribution: Object.entries(counts)
      .filter(([, value]) => value > 0)
      .map(([name, value]) => ({
        name: CATEGORY_LABELS[name],
        value
      }))
  };
}

export function mapRecentContact(row) {
  return {
    id: row.id,
    nombreCompleto: row.nombre_completo || row.nombre_origen_excel || "Sin nombre",
    telefono: row.telefono_1 || "",
    email: row.email || "",
    categoria: normalizeCategory(row.categoria_cliente),
    tipoInmueble: getSelectValue(row.tipo_inmueble) || "Sin tipo",
    rolDetectado: getSelectValue(row.rol_detectado) || "",
    fuente: row.fuente || "",
    zona: row.zona_o_referencia_texto || "",
    notas: row.notas || "",
    origenImportacion: row.origen_importacion || "",
    fechaImportacion: row.fecha_importacion || "",
    needsReview: Boolean(row.needs_review)
  };
}

export function getRecentContacts(rows, limit = 10) {
  const sorted = [...rows].sort((a, b) => {
      const dateDiff = Date.parse(b.fecha_importacion || "") - Date.parse(a.fecha_importacion || "");
      if (!Number.isNaN(dateDiff) && dateDiff !== 0) return dateDiff;
      return Number(b.id || 0) - Number(a.id || 0);
    });
  const limited = typeof limit === "number" && Number.isFinite(limit) ? sorted.slice(0, limit) : sorted;
  return limited.map(mapRecentContact);
}

function getSelectValue(value) {
  if (typeof value === "object" && value !== null) return value.value || "";
  return value || "";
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

  const rowTimestamp = Date.parse(row.fecha_importacion || row.fecha_recepcion || "");
  if (Number.isNaN(rowTimestamp)) return false;
  if (fromTimestamp !== null && rowTimestamp < fromTimestamp) return false;
  if (toTimestamp !== null && rowTimestamp > toTimestamp) return false;
  return true;
}

export function filterContacts(rows, filters = {}) {
  const search = String(filters.search || "").trim().toLowerCase();
  const categoria = String(filters.categoria || "").trim();
  const tipoInmueble = String(filters.tipoInmueble || "").trim();
  const rolDetectado = String(filters.rolDetectado || "").trim();
  const needsReview = String(filters.needsReview || "").trim();

  return rows.filter((row) => {
    if (categoria && normalizeCategory(row.categoria_cliente) !== categoria) return false;
    if (tipoInmueble && getSelectValue(row.tipo_inmueble) !== tipoInmueble) return false;
    if (rolDetectado && getSelectValue(row.rol_detectado) !== rolDetectado) return false;
    if (needsReview === "true" && !row.needs_review) return false;
    if (needsReview === "false" && row.needs_review) return false;
    if (!matchesDateRange(row, filters)) return false;

    if (!search) return true;

    return [
      row.nombre_completo,
      row.nombre_origen_excel,
      row.telefono_1,
      row.email,
      row.fuente,
      row.zona_o_referencia_texto,
      row.organizacion,
      row.notas
    ].some((value) => includesText(value, search));
  });
}

export function getFilteredContacts(rows, filters = {}, limit = 25) {
  return getRecentContacts(filterContacts(rows, filters), limit);
}
