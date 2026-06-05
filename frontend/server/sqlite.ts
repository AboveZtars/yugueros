import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  CLIENTE_COLUMNS,
  INTERACCION_COLUMNS,
  PROPIEDAD_COLUMNS,
  buildLeadPayload,
  buildPropertyPayload,
  cleanDate,
  cleanText,
  filterPayload,
  legacyId,
  normalizeRow,
  requireValidId,
  selectValue
} from "./crmPayloads.ts";

const dbCache = new Map();
export { buildPropertyPayload } from "./crmPayloads.ts";

function sqliteDbPath(config) {
  return path.resolve(config.sqliteDbPath || path.join(config.frontendRoot, "..", "data", "crm.sqlite"));
}

function runMigrations(db, migrationsDir) {
  db.exec("CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");

  const applied = new Set(db.prepare("SELECT name FROM _migrations").all().map((row) => row.name));
  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;

    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)").run(file, new Date().toISOString());
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

export function getSqliteDatabase(config) {
  const dbPath = sqliteDbPath(config);
  if (dbCache.has(dbPath)) return dbCache.get(dbPath);

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA journal_mode = WAL");
  runMigrations(db, path.join(config.frontendRoot, "server", "migrations"));
  dbCache.set(dbPath, db);
  return db;
}

function insertRow(db, table, payload, allowedColumns) {
  const filtered = filterPayload(payload, allowedColumns);
  const columns = Object.keys(filtered);

  if (!columns.length) {
    const error = new Error(`No hay campos validos para insertar en ${table}.`);
    error.statusCode = 400;
    throw error;
  }

  const placeholders = columns.map((column) => `@${column}`).join(", ");
  const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`;
  const result = db.prepare(sql).run(filtered);
  return Number(result.lastInsertRowid);
}

function updateRow(db, table, id, payload, allowedColumns) {
  const filtered = filterPayload(payload, allowedColumns);
  const columns = Object.keys(filtered);

  if (!columns.length) return;

  filtered.id = id;
  const assignments = columns.map((column) => `${column} = @${column}`).join(", ");
  db.prepare(`UPDATE ${table} SET ${assignments}, updated_at = @updated_at WHERE id = @id`).run({
    ...filtered,
    updated_at: new Date().toISOString()
  });
}

function getRowById(db, table, id) {
  return normalizeRow(db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id));
}

function getRowByLegacyId(db, table, id) {
  return normalizeRow(db.prepare(`SELECT * FROM ${table} WHERE legacy_baserow_id = ?`).get(id));
}

export async function fetchClientesRows(config) {
  const db = getSqliteDatabase(config);
  return db.prepare("SELECT * FROM clientes ORDER BY id DESC").all().map(normalizeRow);
}

export async function createClienteRow(config, input) {
  const db = getSqliteDatabase(config);
  const payload = buildLeadPayload(input);
  const existing = payload.hash_dedupe ? db.prepare("SELECT * FROM clientes WHERE hash_dedupe = ?").get(payload.hash_dedupe) : null;

  if (existing) {
    updateRow(db, "clientes", existing.id, payload, CLIENTE_COLUMNS);
    return getRowById(db, "clientes", existing.id);
  }

  const id = insertRow(db, "clientes", payload, CLIENTE_COLUMNS);
  return getRowById(db, "clientes", id);
}

export async function deleteClienteRow(config, rowId) {
  const id = requireValidId(rowId, "El ID del contacto no es valido.");
  const db = getSqliteDatabase(config);
  db.prepare("DELETE FROM clientes WHERE id = ?").run(id);
  return null;
}

export async function updateClienteRow(config, rowId, input) {
  const id = requireValidId(rowId, "El ID del contacto no es valido.");
  const db = getSqliteDatabase(config);
  const existing = getRowById(db, "clientes", id);

  if (!existing) {
    const error = new Error("Contacto no encontrado.");
    error.statusCode = 404;
    throw error;
  }

  const payload = buildLeadPayload({ ...existing, ...(input || {}) });
  updateRow(db, "clientes", id, payload, CLIENTE_COLUMNS);
  return getRowById(db, "clientes", id);
}

export async function fetchPropiedadesRows(config) {
  const db = getSqliteDatabase(config);
  return db.prepare("SELECT * FROM propiedades ORDER BY id DESC").all().map(normalizeRow);
}

export async function getPropiedadRow(config, rowId) {
  const id = requireValidId(rowId, "El ID de la propiedad no es valido.");
  const db = getSqliteDatabase(config);
  const row = getRowById(db, "propiedades", id);

  if (!row) {
    const error = new Error("Propiedad no encontrada.");
    error.statusCode = 404;
    throw error;
  }

  return row;
}

export async function createPropiedadRow(config, input) {
  const db = getSqliteDatabase(config);
  const payload = buildPropertyPayload(input);
  const id = insertRow(db, "propiedades", payload, PROPIEDAD_COLUMNS);
  return getRowById(db, "propiedades", id);
}

export async function updatePropiedadRow(config, rowId, input) {
  const id = requireValidId(rowId, "El ID de la propiedad no es valido.");
  const db = getSqliteDatabase(config);
  const payload = buildPropertyPayload(input);
  updateRow(db, "propiedades", id, payload, PROPIEDAD_COLUMNS);
  return getRowById(db, "propiedades", id);
}

export async function patchPropiedadRow(config, rowId, payload) {
  const id = requireValidId(rowId, "El ID de la propiedad no es valido.");
  const db = getSqliteDatabase(config);
  updateRow(db, "propiedades", id, payload || {}, PROPIEDAD_COLUMNS);
  return getRowById(db, "propiedades", id);
}

export async function updatePropiedadWordpressMetadata(config, rowId, { wordpressPostId, wordpressUrl, lastWordpressSync, wordpressSyncError }) {
  return patchPropiedadRow(config, rowId, {
    wordpress_post_id: wordpressPostId ?? null,
    wordpress_url: wordpressUrl || null,
    last_wordpress_sync: lastWordpressSync || new Date().toISOString(),
    wordpress_sync_error: wordpressSyncError || ""
  });
}

export async function deletePropiedadRow(config, rowId) {
  const id = requireValidId(rowId, "El ID de la propiedad no es valido.");
  const db = getSqliteDatabase(config);
  db.prepare("DELETE FROM propiedades WHERE id = ?").run(id);
  return null;
}

export async function restorePropiedadRow(config, rowId, previousRow) {
  return patchPropiedadRow(config, rowId, previousRow);
}

export async function getGooglePeopleState(config, key) {
  const db = getSqliteDatabase(config);
  const row = db.prepare("SELECT value FROM google_people_state WHERE key = ?").get(String(key));
  if (!row?.value) return null;

  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

export async function setGooglePeopleState(config, key, value) {
  const db = getSqliteDatabase(config);
  db.prepare(
    `
    INSERT INTO google_people_state (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `
  ).run(String(key), JSON.stringify(value || null), new Date().toISOString());
}

export async function deleteGooglePeopleState(config, key) {
  const db = getSqliteDatabase(config);
  db.prepare("DELETE FROM google_people_state WHERE key = ?").run(String(key));
}

export async function importClienteRows(config, rows) {
  const db = getSqliteDatabase(config);
  let created = 0;
  let updated = 0;

  for (const row of rows || []) {
    const payload = buildLeadPayload({ ...row, legacy_baserow_id: legacyId(row), allowIncomplete: true });
    const existing =
      (payload.legacy_baserow_id ? getRowByLegacyId(db, "clientes", payload.legacy_baserow_id) : null) ||
      (payload.hash_dedupe ? db.prepare("SELECT * FROM clientes WHERE hash_dedupe = ?").get(payload.hash_dedupe) : null);

    if (existing) {
      updateRow(db, "clientes", existing.id, payload, CLIENTE_COLUMNS);
      updated += 1;
    } else {
      insertRow(db, "clientes", payload, CLIENTE_COLUMNS);
      created += 1;
    }
  }

  return { created, updated };
}

export async function importPropiedadRows(config, rows) {
  const db = getSqliteDatabase(config);
  let created = 0;
  let updated = 0;

  for (const row of rows || []) {
    const payload = buildPropertyPayload({
      ...row,
      tipoInmueble: selectValue(row.tipo_inmueble),
      estadoPublicacion: selectValue(row.estado_publicacion),
      estadoVivienda: selectValue(row.estado_vivienda),
      calefaccionTipo: selectValue(row.calefaccion_tipo),
      calefaccionCombustible: selectValue(row.calefaccion_combustible),
      certificadoEnergeticoEstado: selectValue(row.certificado_energetico_estado),
      legacy_baserow_id: legacyId(row)
    });
    const existing =
      (payload.legacy_baserow_id ? getRowByLegacyId(db, "propiedades", payload.legacy_baserow_id) : null) ||
      db.prepare("SELECT * FROM propiedades WHERE referencia = ?").get(payload.referencia);

    if (existing) {
      updateRow(db, "propiedades", existing.id, payload, PROPIEDAD_COLUMNS);
      updated += 1;
    } else {
      insertRow(db, "propiedades", payload, PROPIEDAD_COLUMNS);
      created += 1;
    }
  }

  return { created, updated };
}

export async function importInteraccionRows(config, rows) {
  const db = getSqliteDatabase(config);
  let created = 0;
  let updated = 0;

  for (const row of rows || []) {
    const payload = filterPayload(
      {
        legacy_baserow_id: legacyId(row),
        lead: cleanText(row.lead) || null,
        fecha: cleanDate(row.fecha),
        tipo_evento: cleanText(row.tipo_evento) || null,
        descripcion: cleanText(row.descripcion) || null,
        origen: cleanText(row.origen) || null
      },
      INTERACCION_COLUMNS
    );
    const existing = payload.legacy_baserow_id ? getRowByLegacyId(db, "interacciones", payload.legacy_baserow_id) : null;

    if (existing) {
      updateRow(db, "interacciones", existing.id, payload, INTERACCION_COLUMNS);
      updated += 1;
    } else {
      insertRow(db, "interacciones", payload, INTERACCION_COLUMNS);
      created += 1;
    }
  }

  return { created, updated };
}
