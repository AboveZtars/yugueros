import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const projectRoot = process.cwd();
const sqlitePath = path.resolve(projectRoot, "data", "crm.sqlite");
const outputPath = path.resolve(projectRoot, "outputs", "cloudflare", "d1-seed.sql");
const tables = ["clientes", "propiedades", "interacciones"];

function sqlValue(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  return `'${String(value).replace(/'/g, "''")}'`;
}

function tableColumns(db, table) {
  return db
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .map((row) => row.name);
}

function exportTable(db, table) {
  const columns = tableColumns(db, table);
  const rows = db.prepare(`SELECT * FROM ${table} ORDER BY id ASC`).all();

  const statements = [`DELETE FROM ${table};`];
  for (const row of rows) {
    const columnList = columns.join(", ");
    const values = columns.map((column) => sqlValue(row[column])).join(", ");
    statements.push(`INSERT INTO ${table} (${columnList}) VALUES (${values});`);
  }

  return {
    table,
    rowCount: rows.length,
    sql: statements.join("\n")
  };
}

if (!fs.existsSync(sqlitePath)) {
  console.error(`SQLite database not found at ${sqlitePath}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });

const db = new DatabaseSync(sqlitePath);
const sections = tables.map((table) => exportTable(db, table));
const sql = [
  "-- Generated from local SQLite for Cloudflare D1 import",
  `-- Source: ${sqlitePath}`,
  `-- Generated at: ${new Date().toISOString()}`,
  ...sections.flatMap((section) => [``, `-- ${section.table} (${section.rowCount} rows)`, section.sql]),
  ""
].join("\n");

fs.writeFileSync(outputPath, sql, "utf8");

console.log(`D1 seed written to ${outputPath}`);
for (const section of sections) {
  console.log(`- ${section.table}: ${section.rowCount} rows`);
}
