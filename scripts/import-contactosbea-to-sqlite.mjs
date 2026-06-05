import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getConfig } from "../frontend/server/config.ts";
import { createClienteRow } from "../frontend/server/sqlite.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const defaultCsvPath = path.join(projectRoot, "outputs", "contactosbea_final", "contactosbea_clientes_normalized.csv");

function parseArgs(argv) {
  const csvArg = argv.find((arg) => arg.startsWith("--csv="));
  return {
    csvPath: csvArg ? path.resolve(csvArg.slice("--csv=".length)) : process.env.CONTACTOSBEA_NORMALIZED_CSV || defaultCsvPath
  };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(current);
      current = "";
    } else if (ch === "\n") {
      row.push(current.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      current = "";
    } else {
      current += ch;
    }
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.replace(/\r$/, ""));
    rows.push(row);
  }

  return rows;
}

function rowsToObjects(rows) {
  const [headers, ...dataRows] = rows;
  return dataRows
    .filter((row) => row.some((value) => String(value || "").trim()))
    .map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
}

async function main() {
  const config = getConfig();
  const options = parseArgs(process.argv.slice(2));
  const csvText = await fs.readFile(options.csvPath, "utf8");
  const rows = rowsToObjects(parseCsv(csvText));

  let imported = 0;
  for (const row of rows) {
    await createClienteRow(config, row);
    imported += 1;
  }

  console.log(JSON.stringify({ imported, sqliteDbPath: config.sqliteDbPath, csvPath: options.csvPath }, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
