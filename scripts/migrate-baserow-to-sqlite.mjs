import { getConfig } from "../frontend/server/config.ts";
import {
  fetchBaserowTableRows,
  fetchClientesRows as fetchBaserowClientesRows,
  fetchPropiedadesRows as fetchBaserowPropiedadesRows
} from "../frontend/server/baserow.ts";
import { importClienteRows, importInteraccionRows, importPropiedadRows } from "../frontend/server/sqlite.ts";

function parseArgs(argv) {
  return {
    skipClientes: argv.includes("--skip-clientes"),
    skipLeads: argv.includes("--skip-leads"),
    skipPropiedades: argv.includes("--skip-propiedades"),
    skipInteracciones: argv.includes("--skip-interacciones")
  };
}

async function migrateClientes(config, options) {
  if (options.skipClientes) return { skipped: true };

  const rows = await fetchBaserowClientesRows(config);
  const result = await importClienteRows(config, rows);
  return { ...result, total: rows.length };
}

async function migrateLegacyLeads(config, options) {
  if (options.skipLeads) return { skipped: true };
  if (config.baserowLeadsTableId && config.baserowLeadsTableId === config.clientesTableId) return { skipped: true, reason: "BASEROW_LEADS_TABLE_ID coincide con BASEROW_CLIENTES_TABLE_ID" };

  const rows = await fetchBaserowTableRows(config, config.baserowLeadsTableId, "Contactos / Leads");
  const result = await importClienteRows(config, rows);
  return { ...result, total: rows.length };
}

async function migratePropiedades(config, options) {
  if (options.skipPropiedades) return { skipped: true };

  const rows = await fetchBaserowPropiedadesRows(config);
  const result = await importPropiedadRows(config, rows);
  return { ...result, total: rows.length };
}

async function migrateInteracciones(config, options) {
  if (options.skipInteracciones) return { skipped: true };

  const rows = await fetchBaserowTableRows(config, config.baserowInteractionsTableId, "Interacciones");
  const result = await importInteraccionRows(config, rows);
  return { ...result, total: rows.length };
}

async function withOptionalTable(label, fn) {
  try {
    return await fn();
  } catch (error) {
    if (/table ".+" not found/i.test(error.message || "")) {
      return { skipped: true, reason: `${label} no existe en Baserow` };
    }

    throw error;
  }
}

async function main() {
  const config = getConfig();
  const options = parseArgs(process.argv.slice(2));
  const startedAt = new Date().toISOString();

  const summary = {
    startedAt,
    sqliteDbPath: config.sqliteDbPath,
    clientes: await migrateClientes(config, options),
    leads: await withOptionalTable("Contactos / Leads", () => migrateLegacyLeads(config, options)),
    propiedades: await migratePropiedades(config, options),
    interacciones: await withOptionalTable("Interacciones", () => migrateInteracciones(config, options)),
    finishedAt: new Date().toISOString()
  };

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
