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
} from "../server/crmPayloads.ts";

type D1Context = {
  env: {
    DB: {
      prepare: (sql: string) => {
        bind: (...values: unknown[]) => {
          all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
          first: <T = Record<string, unknown>>() => Promise<T | null>;
          run: () => Promise<{ meta?: { last_row_id?: number } }>;
        };
      };
    };
  };
};

function getDb(context: D1Context) {
  return context.env.DB;
}

async function allRows<T>(context: D1Context, sql: string, values: unknown[] = []) {
  const result = await getDb(context).prepare(sql).bind(...values).all<T>();
  return (result.results || []).map((row) => normalizeRow(row) as T);
}

async function firstRow<T>(context: D1Context, sql: string, values: unknown[] = []) {
  const row = await getDb(context).prepare(sql).bind(...values).first<T>();
  return normalizeRow(row) as T | null;
}

async function runStatement(context: D1Context, sql: string, values: unknown[] = []) {
  return getDb(context).prepare(sql).bind(...values).run();
}

function buildInsertStatement(table: string, payload: Record<string, unknown>) {
  const columns = Object.keys(payload);

  if (!columns.length) {
    const error = new Error(`No hay campos validos para insertar en ${table}.`);
    // @ts-expect-error custom error shape
    error.statusCode = 400;
    throw error;
  }

  return {
    sql: `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
    values: columns.map((column) => payload[column])
  };
}

function buildUpdateStatement(table: string, id: number, payload: Record<string, unknown>) {
  const columns = Object.keys(payload);
  if (!columns.length) return null;

  return {
    sql: `UPDATE ${table} SET ${columns.map((column) => `${column} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
    values: [...columns.map((column) => payload[column]), new Date().toISOString(), id]
  };
}

async function insertRow(context: D1Context, table: string, payload: Record<string, unknown>, allowedColumns: string[]) {
  const filtered = filterPayload(payload, allowedColumns);
  const statement = buildInsertStatement(table, filtered);
  const result = await runStatement(context, statement.sql, statement.values);
  return Number(result.meta?.last_row_id || 0);
}

async function updateRow(context: D1Context, table: string, id: number, payload: Record<string, unknown>, allowedColumns: string[]) {
  const filtered = filterPayload(payload, allowedColumns);
  const statement = buildUpdateStatement(table, id, filtered);
  if (!statement) return;
  await runStatement(context, statement.sql, statement.values);
}

async function getRowById<T>(context: D1Context, table: string, id: number) {
  return firstRow<T>(context, `SELECT * FROM ${table} WHERE id = ?`, [id]);
}

async function getRowByLegacyId<T>(context: D1Context, table: string, id: number) {
  return firstRow<T>(context, `SELECT * FROM ${table} WHERE legacy_baserow_id = ?`, [id]);
}

export async function fetchClientesRows(context: D1Context) {
  return allRows<Record<string, unknown>>(context, "SELECT * FROM clientes ORDER BY id DESC");
}

export async function createClienteRow(context: D1Context, input: Record<string, unknown>) {
  const payload = buildLeadPayload(input);
  const existing = payload.hash_dedupe
    ? await firstRow<Record<string, unknown>>(context, "SELECT * FROM clientes WHERE hash_dedupe = ?", [payload.hash_dedupe])
    : null;

  if (existing?.id) {
    await updateRow(context, "clientes", Number(existing.id), payload, CLIENTE_COLUMNS);
    return getRowById(context, "clientes", Number(existing.id));
  }

  const id = await insertRow(context, "clientes", payload, CLIENTE_COLUMNS);
  return getRowById(context, "clientes", id);
}

export async function deleteClienteRow(context: D1Context, rowId: number | string) {
  const id = requireValidId(rowId, "El ID del contacto no es valido.");
  await runStatement(context, "DELETE FROM clientes WHERE id = ?", [id]);
  return null;
}

export async function updateClienteRow(context: D1Context, rowId: number | string, input: Record<string, unknown>) {
  const id = requireValidId(rowId, "El ID del contacto no es valido.");
  const existing = await getRowById<Record<string, unknown>>(context, "clientes", id);

  if (!existing) {
    const error = new Error("Contacto no encontrado.");
    // @ts-expect-error custom error shape
    error.statusCode = 404;
    throw error;
  }

  const payload = buildLeadPayload({ ...existing, ...(input || {}) });
  await updateRow(context, "clientes", id, payload, CLIENTE_COLUMNS);
  return getRowById(context, "clientes", id);
}

export async function fetchPropiedadesRows(context: D1Context) {
  return allRows<Record<string, unknown>>(context, "SELECT * FROM propiedades ORDER BY id DESC");
}

export async function getPropiedadRow(context: D1Context, rowId: number | string) {
  const id = requireValidId(rowId, "El ID de la propiedad no es valido.");
  const row = await getRowById<Record<string, unknown>>(context, "propiedades", id);

  if (!row) {
    const error = new Error("Propiedad no encontrada.");
    // @ts-expect-error custom error shape
    error.statusCode = 404;
    throw error;
  }

  return row;
}

export async function createPropiedadRow(context: D1Context, input: Record<string, unknown>) {
  const payload = buildPropertyPayload(input);
  const id = await insertRow(context, "propiedades", payload, PROPIEDAD_COLUMNS);
  return getRowById(context, "propiedades", id);
}

export async function updatePropiedadRow(context: D1Context, rowId: number | string, input: Record<string, unknown>) {
  const id = requireValidId(rowId, "El ID de la propiedad no es valido.");
  const payload = buildPropertyPayload(input);
  await updateRow(context, "propiedades", id, payload, PROPIEDAD_COLUMNS);
  return getRowById(context, "propiedades", id);
}

export async function patchPropiedadRow(context: D1Context, rowId: number | string, payload: Record<string, unknown>) {
  const id = requireValidId(rowId, "El ID de la propiedad no es valido.");
  await updateRow(context, "propiedades", id, payload || {}, PROPIEDAD_COLUMNS);
  return getRowById(context, "propiedades", id);
}

export async function updatePropiedadWordpressMetadata(
  context: D1Context,
  rowId: number | string,
  {
    wordpressPostId,
    wordpressUrl,
    lastWordpressSync,
    wordpressSyncError
  }: {
    wordpressPostId: number | null;
    wordpressUrl: string | null;
    lastWordpressSync?: string;
    wordpressSyncError?: string;
  }
) {
  return patchPropiedadRow(context, rowId, {
    wordpress_post_id: wordpressPostId ?? null,
    wordpress_url: wordpressUrl || null,
    last_wordpress_sync: lastWordpressSync || new Date().toISOString(),
    wordpress_sync_error: wordpressSyncError || ""
  });
}

export async function deletePropiedadRow(context: D1Context, rowId: number | string) {
  const id = requireValidId(rowId, "El ID de la propiedad no es valido.");
  await runStatement(context, "DELETE FROM propiedades WHERE id = ?", [id]);
  return null;
}

export async function restorePropiedadRow(context: D1Context, rowId: number | string, previousRow: Record<string, unknown>) {
  return patchPropiedadRow(context, rowId, previousRow);
}

export async function getGooglePeopleState(context: D1Context, key: string) {
  const row = await firstRow<{ value?: string }>(context, "SELECT value FROM google_people_state WHERE key = ?", [String(key)]);
  if (!row?.value) return null;

  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

export async function setGooglePeopleState(context: D1Context, key: string, value: unknown) {
  await runStatement(
    context,
    `
    INSERT INTO google_people_state (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `,
    [String(key), JSON.stringify(value || null), new Date().toISOString()]
  );
}

export async function deleteGooglePeopleState(context: D1Context, key: string) {
  await runStatement(context, "DELETE FROM google_people_state WHERE key = ?", [String(key)]);
}

export async function importClienteRows(context: D1Context, rows: Record<string, unknown>[]) {
  let created = 0;
  let updated = 0;

  for (const row of rows || []) {
    const payload = buildLeadPayload({ ...row, legacy_baserow_id: legacyId(row), allowIncomplete: true });
    const existing =
      (payload.legacy_baserow_id ? await getRowByLegacyId<Record<string, unknown>>(context, "clientes", payload.legacy_baserow_id) : null) ||
      (payload.hash_dedupe
        ? await firstRow<Record<string, unknown>>(context, "SELECT * FROM clientes WHERE hash_dedupe = ?", [payload.hash_dedupe])
        : null);

    if (existing?.id) {
      await updateRow(context, "clientes", Number(existing.id), payload, CLIENTE_COLUMNS);
      updated += 1;
    } else {
      await insertRow(context, "clientes", payload, CLIENTE_COLUMNS);
      created += 1;
    }
  }

  return { created, updated };
}

export async function importPropiedadRows(context: D1Context, rows: Record<string, unknown>[]) {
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
      (payload.legacy_baserow_id
        ? await getRowByLegacyId<Record<string, unknown>>(context, "propiedades", payload.legacy_baserow_id)
        : null) || (await firstRow<Record<string, unknown>>(context, "SELECT * FROM propiedades WHERE referencia = ?", [payload.referencia]));

    if (existing?.id) {
      await updateRow(context, "propiedades", Number(existing.id), payload, PROPIEDAD_COLUMNS);
      updated += 1;
    } else {
      await insertRow(context, "propiedades", payload, PROPIEDAD_COLUMNS);
      created += 1;
    }
  }

  return { created, updated };
}

export async function importInteraccionRows(context: D1Context, rows: Record<string, unknown>[]) {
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
    const existing = payload.legacy_baserow_id
      ? await getRowByLegacyId<Record<string, unknown>>(context, "interacciones", Number(payload.legacy_baserow_id))
      : null;

    if (existing?.id) {
      await updateRow(context, "interacciones", Number(existing.id), payload, INTERACCION_COLUMNS);
      updated += 1;
    } else {
      await insertRow(context, "interacciones", payload, INTERACCION_COLUMNS);
      created += 1;
    }
  }

  return { created, updated };
}
