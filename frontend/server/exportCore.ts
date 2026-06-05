import { getFilteredContacts } from "./dashboard.ts";
import { getFilteredProperties } from "./properties.ts";

export const LEAD_EXPORT_COLUMNS = [
  { key: "id", label: "ID" },
  { key: "nombreCompleto", label: "Nombre completo" },
  { key: "telefono", label: "Telefono" },
  { key: "email", label: "Email" },
  { key: "categoria", label: "Categoria" },
  { key: "tipoInmueble", label: "Tipo inmueble" },
  { key: "rolDetectado", label: "Rol detectado" },
  { key: "fuente", label: "Fuente" },
  { key: "zona", label: "Zona / referencia" },
  { key: "origenImportacion", label: "Origen importacion" },
  { key: "fechaImportacion", label: "Fecha importacion" },
  { key: "needsReview", label: "Needs review" }
];

export const PROPERTY_EXPORT_COLUMNS = [
  { key: "id", label: "ID" },
  { key: "referencia", label: "Referencia" },
  { key: "titulo", label: "Titulo" },
  { key: "operacion", label: "Operacion" },
  { key: "tipoInmueble", label: "Tipo inmueble" },
  { key: "estadoPublicacion", label: "Estado publicacion" },
  { key: "precio", label: "Precio" },
  { key: "precioM2", label: "Precio m2" },
  { key: "superficieConstruidaM2", label: "Superficie construida m2" },
  { key: "superficieUtilM2", label: "Superficie util m2" },
  { key: "habitaciones", label: "Habitaciones" },
  { key: "banos", label: "Banos" },
  { key: "planta", label: "Planta" },
  { key: "direccion", label: "Direccion" },
  { key: "barrio", label: "Barrio" },
  { key: "ciudad", label: "Ciudad" },
  { key: "provincia", label: "Provincia" },
  { key: "zonaTexto", label: "Zona texto" },
  { key: "exterior", label: "Exterior" },
  { key: "ascensor", label: "Ascensor" },
  { key: "garaje", label: "Garaje" },
  { key: "garajeIncluidoPrecio", label: "Garaje incluido precio" },
  { key: "trastero", label: "Trastero" },
  { key: "terraza", label: "Terraza" },
  { key: "balcon", label: "Balcon" },
  { key: "jardin", label: "Jardin" },
  { key: "patio", label: "Patio" },
  { key: "amueblado", label: "Amueblado" },
  { key: "armariosEmpotrados", label: "Armarios empotrados" },
  { key: "estadoVivienda", label: "Estado vivienda" },
  { key: "orientacion", label: "Orientacion" },
  { key: "calefaccionTipo", label: "Calefaccion tipo" },
  { key: "calefaccionCombustible", label: "Calefaccion combustible" },
  { key: "gastosComunidadMes", label: "Gastos comunidad mes" },
  { key: "certificadoEnergeticoEstado", label: "Certificado energetico" },
  { key: "caracteristicasDestacadas", label: "Caracteristicas destacadas" },
  { key: "descripcion", label: "Descripcion" },
  { key: "urlPublica", label: "URL publica" },
  { key: "fuente", label: "Fuente" },
  { key: "fechaActualizacionPortal", label: "Fecha actualizacion portal" },
  { key: "multimediaFotosCount", label: "Numero fotos" },
  { key: "imagenesUrls", label: "Imagenes URLs" },
  { key: "wordpressMediaIds", label: "WordPress media IDs" },
  { key: "syncWordpress", label: "Sync WordPress" },
  { key: "wordpressPostId", label: "WordPress post ID" },
  { key: "wordpressUrl", label: "WordPress URL" },
  { key: "lastWordpressSync", label: "Ultima sync WordPress" },
  { key: "wordpressSyncStatus", label: "Estado sync WordPress" },
  { key: "wordpressSyncError", label: "Error sync WordPress" },
  { key: "tienePlano", label: "Tiene plano" },
  { key: "tieneVideo", label: "Tiene video" },
  { key: "tieneTourVirtual", label: "Tiene tour virtual" },
  { key: "needsReview", label: "Needs review" },
  { key: "reviewReason", label: "Motivo revision" }
];

const LEAD_PARTIAL_FILTER_KEYS = ["search", "categoria", "tipoInmueble", "rolDetectado", "needsReview", "dateFrom", "dateTo"];
const PROPERTY_PARTIAL_FILTER_KEYS = ["search", "operacion", "tipoInmueble", "ciudad", "precioMax", "mustHave", "dateFrom", "dateTo"];

function projectRow(row, columns) {
  return columns.reduce((projected, column) => {
    projected[column.key] = row?.[column.key] ?? null;
    return projected;
  }, {});
}

function normalizeFlatValue(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "boolean") return value ? "Si" : "No";
  return String(value);
}

function escapeCsv(value) {
  const normalized = normalizeFlatValue(value);
  if (!/[",\n\r]/.test(normalized)) return normalized;
  return `"${normalized.replace(/"/g, "\"\"")}"`;
}

function escapeXml(value) {
  return normalizeFlatValue(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeWorksheetName(value) {
  return String(value || "Export")
    .replace(/[\\/*?:[\]]/g, " ")
    .trim()
    .slice(0, 31);
}

function inferSpreadsheetType(value) {
  if (typeof value === "number" && Number.isFinite(value)) return "Number";
  return "String";
}

function hasMeaningfulValue(value) {
  if (value === undefined || value === null) return false;
  if (typeof value === "number") return Number.isFinite(value) && value !== 0;
  return String(value).trim() !== "";
}

function hasPartialCriteria(filters, keys) {
  return keys.some((key) => hasMeaningfulValue(filters?.[key]));
}

export function normalizeSqliteValue(value) {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

export function inferSqliteColumnType(rows, key) {
  for (const row of rows) {
    const value = row?.[key];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value === "boolean") return "INTEGER";
    if (typeof value === "number") return Number.isInteger(value) ? "INTEGER" : "REAL";
    return "TEXT";
  }

  return "TEXT";
}

export function quoteIdentifier(value) {
  return `"${String(value).replace(/"/g, "\"\"")}"`;
}

export function buildTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

export function hasLeadPartialCriteria(filters = {}) {
  return hasPartialCriteria(filters, LEAD_PARTIAL_FILTER_KEYS);
}

export function hasPropertyPartialCriteria(filters = {}) {
  return hasPartialCriteria(filters, PROPERTY_PARTIAL_FILTER_KEYS);
}

export function buildLeadExportDataset(rows, filters = {}, options = {}) {
  const scope = options.scope === "full" ? "full" : "partial";
  const effectiveFilters = scope === "full" ? {} : filters;

  return {
    baseName: scope === "full" ? "leads-completo" : "leads-parcial",
    tableName: "leads",
    sheetName: "Leads",
    columns: LEAD_EXPORT_COLUMNS,
    rows: getFilteredContacts(rows, effectiveFilters, null).map((row) => projectRow(row, LEAD_EXPORT_COLUMNS))
  };
}

export function buildPropertyExportDataset(rows, filters = {}, options = {}) {
  const scope = options.scope === "full" ? "full" : "partial";
  const effectiveFilters = scope === "full" ? {} : filters;

  return {
    baseName: scope === "full" ? "propiedades-completo" : "propiedades-parcial",
    tableName: "propiedades",
    sheetName: "Propiedades",
    columns: PROPERTY_EXPORT_COLUMNS,
    rows: getFilteredProperties(rows, effectiveFilters, null).map((row) => projectRow(row, PROPERTY_EXPORT_COLUMNS))
  };
}

export function serializeCsv(dataset) {
  const lines = [
    dataset.columns.map((column) => escapeCsv(column.label)).join(","),
    ...dataset.rows.map((row) => dataset.columns.map((column) => escapeCsv(row[column.key])).join(","))
  ];

  return `\uFEFF${lines.join("\r\n")}`;
}

export function serializeExcelXml(dataset) {
  const sheetName = sanitizeWorksheetName(dataset.sheetName);
  const headerCells = dataset.columns
    .map((column) => `<Cell><Data ss:Type="String">${escapeXml(column.label)}</Data></Cell>`)
    .join("");
  const dataRows = dataset.rows
    .map((row) => {
      const cells = dataset.columns
        .map((column) => {
          const value = row[column.key];
          const spreadsheetType = inferSpreadsheetType(value);
          const content = spreadsheetType === "Number" ? String(value) : escapeXml(value);
          return `<Cell><Data ss:Type="${spreadsheetType}">${content}</Data></Cell>`;
        })
        .join("");

      return `<Row>${cells}</Row>`;
    })
    .join("");

  return [
    '<?xml version="1.0"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"',
    ' xmlns:o="urn:schemas-microsoft-com:office:office"',
    ' xmlns:x="urn:schemas-microsoft-com:office:excel"',
    ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    `  <Worksheet ss:Name="${escapeXml(sheetName)}">`,
    "    <Table>",
    `      <Row>${headerCells}</Row>`,
    dataRows ? `      ${dataRows}` : "",
    "    </Table>",
    "  </Worksheet>",
    "</Workbook>"
  ]
    .filter(Boolean)
    .join("\n");
}
