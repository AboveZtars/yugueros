import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  buildLeadExportDataset,
  buildPropertyExportDataset,
  buildTimestamp,
  inferSqliteColumnType,
  normalizeSqliteValue,
  quoteIdentifier,
  serializeCsv,
  serializeExcelXml
} from "./exportCore.ts";

export { buildLeadExportDataset, buildPropertyExportDataset, serializeCsv, serializeExcelXml } from "./exportCore.ts";
export { hasLeadPartialCriteria, hasPropertyPartialCriteria } from "./exportCore.ts";

export function createSqliteBuffer(dataset) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "crm-export-"));
  const filePath = path.join(tempDir, `${dataset.tableName}.sqlite`);
  const db = new DatabaseSync(filePath);

  try {
    const definitions = dataset.columns
      .map((column) => `${quoteIdentifier(column.key)} ${inferSqliteColumnType(dataset.rows, column.key)}`)
      .join(", ");
    db.exec(`CREATE TABLE ${quoteIdentifier(dataset.tableName)} (${definitions})`);

    if (dataset.rows.length) {
      const columnNames = dataset.columns.map((column) => quoteIdentifier(column.key)).join(", ");
      const placeholders = dataset.columns.map((column) => `@${column.key}`).join(", ");
      const statement = db.prepare(`INSERT INTO ${quoteIdentifier(dataset.tableName)} (${columnNames}) VALUES (${placeholders})`);

      for (const row of dataset.rows) {
        const payload = dataset.columns.reduce((entry, column) => {
          entry[column.key] = normalizeSqliteValue(row[column.key]);
          return entry;
        }, {});
        statement.run(payload);
      }
    }
  } finally {
    db.close();
  }

  try {
    return fs.readFileSync(filePath);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function buildExportFile(dataset, format) {
  const timestamp = buildTimestamp();

  if (format === "csv") {
    return {
      body: serializeCsv(dataset),
      contentType: "text/csv; charset=utf-8",
      filename: `${dataset.baseName}-${timestamp}.csv`
    };
  }

  if (format === "excel") {
    return {
      body: serializeExcelXml(dataset),
      contentType: "application/vnd.ms-excel; charset=utf-8",
      filename: `${dataset.baseName}-${timestamp}.xls`
    };
  }

  if (format === "sqlite") {
    return {
      body: createSqliteBuffer(dataset),
      contentType: "application/vnd.sqlite3",
      filename: `${dataset.baseName}-${timestamp}.sqlite`
    };
  }

  const error = new Error("Formato de exportacion no soportado.");
  error.statusCode = 400;
  throw error;
}
