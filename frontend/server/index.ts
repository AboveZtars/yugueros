import express from "express";
import path from "node:path";
import { getConfig } from "./config.ts";
import {
  createClienteRow,
  deleteClienteRow,
  deleteGooglePeopleState,
  fetchClientesRows,
  fetchPropiedadesRows,
  getGooglePeopleState,
  setGooglePeopleState,
  updateClienteRow
} from "./sqlite.ts";
import { buildSummary, getFilteredContacts, getRecentContacts } from "./dashboard.ts";
import { buildExportFile, buildLeadExportDataset, buildPropertyExportDataset, hasLeadPartialCriteria, hasPropertyPartialCriteria } from "./exports.ts";
import { buildPropertiesSummary, getFilteredProperties } from "./properties.ts";
import { createPropertyWithWordpressSync, deletePropertyWithWordpressSync, updatePropertyWithWordpressSync } from "./propertySync.ts";
import { uploadWordpressMedia } from "./wordpress.ts";
import {
  buildGooglePeopleAuthUrl,
  completeGooglePeopleOAuth,
  disconnectGooglePeople,
  getGooglePeopleStatus,
  previewGooglePeopleContacts,
  syncGooglePeopleContacts
} from "./googlePeople.ts";

const config = getConfig();
const app = express();

app.use(express.json({ limit: "64kb" }));

function parseLimit(value, fallbackLimit, maxLimit = 100) {
  return Math.min(Math.max(Number(value || fallbackLimit), 1), maxLimit);
}

function sendExport(res, file) {
  res.setHeader("Content-Type", file.contentType);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
  res.status(200).send(file.body);
}

function parseExportFormat(value) {
  const format = String(value || "").trim().toLowerCase();

  if (format === "csv" || format === "excel" || format === "sqlite") {
    return format;
  }

  const error = new Error("Debes indicar un formato valido: csv, excel o sqlite.");
  error.statusCode = 400;
  throw error;
}

function parseExportScope(value) {
  const scope = String(value || "").trim().toLowerCase();
  if (!scope) return "full";
  if (scope === "full" || scope === "partial") return scope;

  const error = new Error("Debes indicar un alcance valido: full o partial.");
  error.statusCode = 400;
  throw error;
}

function validatePartialExport(scope, filters, hasCriteria) {
  if (scope !== "partial") return;
  if (hasCriteria(filters)) return;

  const error = new Error("La exportacion parcial requiere un rango de fechas o filtros.");
  error.statusCode = 400;
  throw error;
}

function requestOrigin(req) {
  return `${req.protocol}://${req.get("host")}`;
}

function googlePeopleDeps() {
  return {
    createClienteRow,
    fetchClientesRows,
    getGooglePeopleState,
    setGooglePeopleState,
    deleteGooglePeopleState
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/dashboard/summary", async (_req, res, next) => {
  try {
    const rows = await fetchClientesRows(config);
    res.json(buildSummary(rows));
  } catch (error) {
    next(error);
  }
});

app.get("/api/dashboard/recent-contacts", async (req, res, next) => {
  try {
    const limit = parseLimit(req.query.limit, 10, 50);
    const rows = await fetchClientesRows(config);
    res.json(getRecentContacts(rows, limit));
  } catch (error) {
    next(error);
  }
});

app.get("/api/leads", async (req, res, next) => {
  try {
    const limit = parseLimit(req.query.limit, 25);
    const rows = await fetchClientesRows(config);

    res.json(
      getFilteredContacts(
        rows,
        {
          search: req.query.search,
          categoria: req.query.categoria,
          tipoInmueble: req.query.tipoInmueble,
          rolDetectado: req.query.rolDetectado,
          needsReview: req.query.needsReview
        },
        limit
      )
    );
  } catch (error) {
    next(error);
  }
});

app.get("/api/leads/export", async (req, res, next) => {
  try {
    const format = parseExportFormat(req.query.format);
    const scope = parseExportScope(req.query.scope);
    const exportFilters = {
      search: req.query.search,
      categoria: req.query.categoria,
      tipoInmueble: req.query.tipoInmueble,
      rolDetectado: req.query.rolDetectado,
      needsReview: req.query.needsReview,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo
    };
    validatePartialExport(scope, exportFilters, hasLeadPartialCriteria);
    const rows = await fetchClientesRows(config);
    const dataset = buildLeadExportDataset(rows, exportFilters, { scope });

    sendExport(res, buildExportFile(dataset, format));
  } catch (error) {
    next(error);
  }
});

app.post("/api/leads", async (req, res, next) => {
  try {
    const row = await createClienteRow(config, req.body || {});
    res.status(201).json({ id: row.id });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/leads/:id", async (req, res, next) => {
  try {
    await deleteClienteRow(config, req.params.id);
    res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/leads/:id", async (req, res, next) => {
  try {
    const row = await updateClienteRow(config, req.params.id, req.body || {});
    res.json({ id: row.id });
  } catch (error) {
    next(error);
  }
});

app.get("/api/google/people/status", async (req, res, next) => {
  try {
    res.json(await getGooglePeopleStatus(config, config, requestOrigin(req), googlePeopleDeps()));
  } catch (error) {
    next(error);
  }
});

app.get("/api/google/people/oauth/start", async (req, res, next) => {
  try {
    const result = await buildGooglePeopleAuthUrl(config, config, requestOrigin(req), googlePeopleDeps());
    res.redirect(result.authUrl);
  } catch (error) {
    next(error);
  }
});

app.get("/api/google/people/oauth/callback", async (req, res, next) => {
  try {
    if (req.query.error) {
      const error = new Error(`Google OAuth rechazo la autorizacion: ${req.query.error}`);
      error.statusCode = 400;
      throw error;
    }

    await completeGooglePeopleOAuth(
      config,
      config,
      {
        code: String(req.query.code || ""),
        state: String(req.query.state || ""),
        origin: requestOrigin(req)
      },
      googlePeopleDeps()
    );
    res.redirect("/?googlePeople=connected");
  } catch (error) {
    next(error);
  }
});

app.post("/api/google/people/sync", async (req, res, next) => {
  try {
    const result = await syncGooglePeopleContacts(
      config,
      config,
      {
        forceFull: Boolean(req.body?.forceFull),
        previewId: String(req.body?.previewId || ""),
        selectedResourceNames: Array.isArray(req.body?.selectedResourceNames) ? req.body.selectedResourceNames : []
      },
      googlePeopleDeps()
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post("/api/google/people/preview", async (req, res, next) => {
  try {
    res.json(await previewGooglePeopleContacts(config, config, { forceFull: Boolean(req.body?.forceFull) }, googlePeopleDeps()));
  } catch (error) {
    next(error);
  }
});

app.delete("/api/google/people", async (_req, res, next) => {
  try {
    res.json(await disconnectGooglePeople(config, googlePeopleDeps()));
  } catch (error) {
    next(error);
  }
});

app.post(
  "/api/wordpress/media",
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "application/octet-stream"],
    limit: "20mb"
  }),
  async (req, res, next) => {
    try {
      const encodedFilename = req.header("x-file-name") || "";
      const filename = encodedFilename ? decodeURIComponent(encodedFilename) : "property-image.jpg";
      const media = await uploadWordpressMedia(config, {
        buffer: req.body,
        filename,
        mimeType: req.header("content-type")
      });

      res.status(201).json(media);
    } catch (error) {
      next(error);
    }
  }
);

app.get("/api/properties/summary", async (_req, res, next) => {
  try {
    const rows = await fetchPropiedadesRows(config);
    res.json(buildPropertiesSummary(rows));
  } catch (error) {
    next(error);
  }
});

app.get("/api/properties", async (req, res, next) => {
  try {
    const limit = parseLimit(req.query.limit, 50);
    const rows = await fetchPropiedadesRows(config);

    res.json(
      getFilteredProperties(
        rows,
        {
          search: req.query.search,
          operacion: req.query.operacion,
          tipoInmueble: req.query.tipoInmueble,
          ciudad: req.query.ciudad,
          precioMax: req.query.precioMax,
          mustHave: req.query.mustHave
        },
        limit
      )
    );
  } catch (error) {
    next(error);
  }
});

app.get("/api/properties/export", async (req, res, next) => {
  try {
    const format = parseExportFormat(req.query.format);
    const scope = parseExportScope(req.query.scope);
    const exportFilters = {
      search: req.query.search,
      operacion: req.query.operacion,
      tipoInmueble: req.query.tipoInmueble,
      ciudad: req.query.ciudad,
      precioMax: req.query.precioMax,
      mustHave: req.query.mustHave,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo
    };
    validatePartialExport(scope, exportFilters, hasPropertyPartialCriteria);
    const rows = await fetchPropiedadesRows(config);
    const dataset = buildPropertyExportDataset(rows, exportFilters, { scope });

    sendExport(res, buildExportFile(dataset, format));
  } catch (error) {
    next(error);
  }
});

app.post("/api/properties", async (req, res, next) => {
  try {
    const result = await createPropertyWithWordpressSync(config, req.body || {});
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/properties/:id", async (req, res, next) => {
  try {
    const result = await updatePropertyWithWordpressSync(config, req.params.id, req.body || {});
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.delete("/api/properties/:id", async (req, res, next) => {
  try {
    const result = await deletePropertyWithWordpressSync(config, req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

const distPath = path.join(config.frontendRoot, "dist");
app.use(express.static(distPath));
app.get(/^\/(?!api).*/, (_req, res) => {
  res.sendFile(path.join(distPath, "index.html"), (error) => {
    if (error) res.status(404).send("Dashboard build not found. Run npm.cmd run build first.");
  });
});

app.use((error, _req, res, _next) => {
  const statusCode = error.statusCode || 500;
  console.error("[dashboard-api]", {
    statusCode,
    message: error.message,
    storageStatus: error.baserowStatus || error.sqliteStatus,
    details: error.details,
    stack: error.stack
  });

  res.status(statusCode).json({
    error: error.message || "Unexpected dashboard API error",
    statusCode,
    storageStatus: error.baserowStatus || error.sqliteStatus || null,
    details: error.details || null,
    stack: process.env.NODE_ENV === "production" ? null : error.stack || null
  });
});

app.listen(config.port, "127.0.0.1", () => {
  console.log(`Dashboard API listening on http://127.0.0.1:${config.port}`);
});
