import fs from "node:fs/promises";
import fssync from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const defaultInput = "C:\\Users\\Rafael\\Downloads\\contactosbea_final.xlsx";
const defaultOutputDir = path.join(projectRoot, "outputs", "contactosbea_final");

function argValue(flag, fallback = "") {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback;
}

function decodeXml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function colToIndex(col) {
  let n = 0;
  for (const ch of col) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

function isUsefulText(value) {
  return !!String(value || "").trim();
}

function normalizePhone(value) {
  const raw = String(value || "").trim();
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 9) return `+34${digits}`;
  if (digits.length === 11 && digits.startsWith("34")) return `+${digits}`;
  return "";
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function detectPortal(text) {
  const candidates = [
    ["Idealista", /idealista/i],
    ["Fotocasa", /fotocasa/i],
    ["Pisos.com", /pisos\.com/i],
    ["Inmovilla/eXp", /inmovilla|\bexp\b|\bexp\./i],
    ["Cartel", /cartel/i],
    ["WhatsApp", /whatsapp/i],
    ["Referido", /referid/i],
    ["IAD", /\biad\b/i]
  ];
  for (const [label, pattern] of candidates) {
    if (pattern.test(text)) return label;
  }
  return "";
}

function deriveCategory(text, rawCategory) {
  const raw = String(rawCategory || "").trim();
  if (/^(Comprador|Vendedor|Alquiler|Otros?)$/i.test(raw)) return raw === "Otros" ? "Otros" : raw;
  if (/^V\b/i.test(text) || /propietari|vende|vendedor/i.test(text)) return "Vendedor";
  if (/alquil/i.test(text)) return "Alquiler";
  if (/comprador|interesad/i.test(text)) return "Comprador";
  if (/cliente|lead|inmobiliaria/i.test(text)) return "Otros";
  return "Desconocido";
}

function deriveRole(text) {
  if (/interesad/i.test(text)) return "Interesado";
  if (/propietari/i.test(text)) return "Propietario";
  if (/^cliente\b|\bcliente\b/i.test(text)) return "Cliente";
  if (/^inmobiliaria\b|\binmobiliaria\b/i.test(text)) return "Inmobiliaria";
  if (/^lead\b|\blead\b/i.test(text)) return "Lead";
  return "Otro";
}

function derivePropertyType(text, rawType) {
  const raw = String(rawType || "").trim();
  if (/^(Piso|Chalet|Local|Terreno)$/i.test(raw)) {
    return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
  }
  if (/piso|apartamento|vivienda/i.test(text)) return "Piso";
  if (/chalet|casa/i.test(text)) return "Chalet";
  if (/local/i.test(text)) return "Local";
  if (/terreno|parcela|solar/i.test(text)) return "Terreno";
  return "Sin tipo";
}

function deriveOrganization(text, rawOrg) {
  const raw = String(rawOrg || "").trim();
  if (raw && !/^\d+$/.test(raw)) return raw;
  const inmobiliaria = text.match(/^Inmobiliaria\s+(.+)$/i);
  if (inmobiliaria) return inmobiliaria[1].trim();
  return "";
}

function cleanRawName(name) {
  return String(name || "")
    .replace(/^\d+\s*/, "")
    .replace(/^(C|V)\s+/i, "")
    .replace(/^(Alquiler|Lead|Cliente|Inmobiliaria)\s+/i, "")
    .trim();
}

function deriveFullName(name) {
  const cleaned = cleanRawName(name);
  const stopWords = new Set([
    "interesado", "interesada", "comprador", "compradora", "propietario", "propietaria",
    "piso", "chalet", "local", "terreno", "parcela", "casa", "cliente", "lead",
    "inmobiliaria", "alquiler", "venta", "comprar", "calle", "av", "avenida"
  ]);
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const picked = [];
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (stopWords.has(lower)) break;
    if (!/[A-Za-z]/.test(token)) break;
    picked.push(token);
    if (picked.length >= 4) break;
  }
  return picked.join(" ").trim();
}

function deriveLocationReference(name, fullName) {
  const cleaned = cleanRawName(name);
  if (!cleaned) return "";
  let remainder = cleaned;
  if (fullName) {
    const escaped = fullName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    remainder = remainder.replace(new RegExp(`^${escaped}\\s*`, "i"), "");
  }
  remainder = remainder
    .replace(/^(Interesado|Interesada|Comprador|Compradora|Propietario|Propietaria|Cliente|Lead)\s*/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return remainder;
}

function chooseEmail(...values) {
  for (const value of values) {
    const text = String(value || "");
    const match = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (match) return match[0].toLowerCase();
  }
  return "";
}

function makeHash(parts) {
  return crypto.createHash("sha256").update(parts.filter(Boolean).join("|").toLowerCase()).digest("hex").slice(0, 24);
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

async function extractSheetRows(inputPath, worksheetFile) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "contactosbea-"));
  const zipPath = path.join(tmpDir, "workbook.zip");
  await fs.copyFile(inputPath, zipPath);
  execFileSync("powershell.exe", [
    "-NoProfile",
    "-Command",
    `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${tmpDir.replace(/'/g, "''")}' -Force`
  ], { stdio: "ignore" });

  const sharedStringsPath = path.join(tmpDir, "xl", "sharedStrings.xml");
  const sharedStringsXml = fssync.existsSync(sharedStringsPath) ? await fs.readFile(sharedStringsPath, "utf8") : "";
  const sharedStrings = [...sharedStringsXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) =>
    decodeXml(
      (match[1].match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [])
        .map((part) => (part.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || "")
        .join("")
    )
  );

  const wsXml = await fs.readFile(path.join(tmpDir, "xl", "worksheets", worksheetFile), "utf8");
  const rows = [...wsXml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)].map((rowMatch) => {
    const rowNumber = Number(rowMatch[1]);
    const rowXml = rowMatch[2];
    const row = [];
    for (const cellMatch of rowXml.matchAll(/<c[^>]*r="([A-Z]+)(\d+)"([^>]*)>([\s\S]*?)<\/c>/g)) {
      const col = cellMatch[1];
      const attrs = cellMatch[3];
      const inner = cellMatch[4];
      const typeMatch = attrs.match(/ t="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : "";
      const valueMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
      const raw = valueMatch ? valueMatch[1] : "";
      let value = "";
      if (cellType === "s") value = sharedStrings[Number(raw)] ?? "";
      else if (cellType === "inlineStr") {
        const inline = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        value = inline ? decodeXml(inline[1]) : "";
      } else {
        value = raw;
      }
      row[colToIndex(col)] = value;
    }
    row.__rowNumber = rowNumber;
    return row;
  });

  await fs.rm(tmpDir, { recursive: true, force: true });
  return rows;
}

async function main() {
  const inputPath = argValue("--input", defaultInput);
  const outputDir = argValue("--output-dir", defaultOutputDir);
  await fs.mkdir(outputDir, { recursive: true });

  const rows = await extractSheetRows(inputPath, "sheet2.xml");
  const normalizedRows = [];
  const now = new Date().toISOString();

  for (const row of rows.slice(1)) {
    const rawName = String(row[0] || "").trim();
    if (!rawName) continue;
    const rawPhone1 = String(row[1] || "").trim();
    const rawPhone2 = String(row[2] || "").trim();
    const rawEmail = String(row[3] || "").trim();
    const rawCategory = String(row[4] || "").trim();
    const rawType = String(row[5] || "").trim();
    const rawYear = String(row[6] || "").trim();
    const rawOrg = String(row[7] || "").trim();
    const rawSourceNotes = String(row[8] || "").trim();
    const rawExtraNotes = String(row[9] || "").trim();
    const rawOrigin = String(row[10] || "").trim();

    const mergedText = [rawName, rawSourceNotes, rawExtraNotes, rawOrg].filter(Boolean).join(" | ");
    const telefono1 = normalizePhone(rawPhone1);
    const telefono2 = normalizePhone(rawPhone2);
    const email = chooseEmail(rawEmail, rawSourceNotes, rawExtraNotes, rawName);
    const nombreCompleto = deriveFullName(rawName);
    const categoria = deriveCategory(mergedText, rawCategory);
    const rol = deriveRole(mergedText);
    const tipo = derivePropertyType(mergedText, rawType);
    const organizacion = deriveOrganization(rawName, rawOrg);
    const fuente = detectPortal(mergedText) || (/^\D+$/.test(rawSourceNotes) ? rawSourceNotes : "");
    const zona = deriveLocationReference(rawName, nombreCompleto);
    const notas = [rawSourceNotes, rawExtraNotes].filter(isUsefulText).join(" | ");
    const reviewReasons = [];

    if (!telefono1 && !email) reviewReasons.push("sin_contacto_util");
    if (!nombreCompleto) reviewReasons.push("nombre_no_extraido");
    if (rawPhone2 && !telefono2 && !/^(4|6|8|10|16|18|33|38|43|46|496)$/i.test(rawPhone2)) reviewReasons.push("telefono_2_sospechoso");
    if (categoria === "Desconocido") reviewReasons.push("categoria_no_inferida");
    if (tipo === "Sin tipo" && !/^\d+$/.test(rawType || "")) reviewReasons.push("tipo_inmueble_no_inferido");

    const outputRow = {
      nombre_origen_excel: rawName,
      nombre_origen_excel_raw: rawName,
      nombre_completo: nombreCompleto,
      telefono_1: telefono1,
      telefono_2: telefono2,
      email,
      categoria_cliente: categoria,
      rol_detectado: rol,
      tipo_inmueble: tipo,
      zona_o_referencia_texto: zona,
      organizacion,
      fuente,
      notas,
      ano_origen: rawYear,
      origen_importacion: rawOrigin,
      telefono_2_raw_excel: rawPhone2,
      tipo_inmueble_raw_excel: rawType,
      categoria_raw_excel: rawCategory,
      needs_review: reviewReasons.length > 0 ? "true" : "false",
      review_reason: reviewReasons.join(";"),
      hash_dedupe: makeHash([telefono1, email, rawName]),
      excel_row_number: String(row.__rowNumber),
      fecha_importacion: now
    };
    normalizedRows.push(outputRow);
  }

  const headers = Object.keys(normalizedRows[0] || {});
  const csvLines = [headers.join(",")];
  for (const row of normalizedRows) {
    csvLines.push(headers.map((header) => csvEscape(row[header])).join(","));
  }

  const summary = {
    input_path: inputPath,
    output_rows: normalizedRows.length,
    needs_review_rows: normalizedRows.filter((row) => row.needs_review === "true").length,
    rows_with_phone_1: normalizedRows.filter((row) => row.telefono_1).length,
    rows_with_phone_2: normalizedRows.filter((row) => row.telefono_2).length,
    rows_with_email: normalizedRows.filter((row) => row.email).length,
    categories: Object.fromEntries(
      ["Comprador", "Vendedor", "Alquiler", "Otros", "Desconocido"].map((label) => [
        label,
        normalizedRows.filter((row) => row.categoria_cliente === label).length
      ])
    ),
    property_types: Object.fromEntries(
      ["Piso", "Chalet", "Local", "Terreno", "Otro", "Sin tipo"].map((label) => [
        label,
        normalizedRows.filter((row) => row.tipo_inmueble === label).length
      ])
    )
  };

  await fs.writeFile(path.join(outputDir, "contactosbea_clientes_normalized.csv"), csvLines.join("\n"), "utf8");
  await fs.writeFile(path.join(outputDir, "contactosbea_clientes_summary.json"), JSON.stringify(summary, null, 2), "utf8");

  console.log(`CSV written to ${path.join(outputDir, "contactosbea_clientes_normalized.csv")}`);
  console.log(`Summary written to ${path.join(outputDir, "contactosbea_clientes_summary.json")}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
