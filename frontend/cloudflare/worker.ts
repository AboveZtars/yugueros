import { buildSummary, getFilteredContacts, getRecentContacts } from "../server/dashboard.ts";
import { buildPropertiesSummary, getFilteredProperties } from "../server/properties.ts";
import {
  buildLeadExportDataset,
  buildPropertyExportDataset,
  hasLeadPartialCriteria,
  hasPropertyPartialCriteria,
  serializeCsv,
  serializeExcelXml
} from "../server/exportCore.ts";
import {
  createClienteRow,
  deleteClienteRow,
  createPropiedadRow,
  deleteGooglePeopleState,
  deletePropiedadRow,
  fetchClientesRows,
  fetchPropiedadesRows,
  getGooglePeopleState,
  getPropiedadRow,
  restorePropiedadRow,
  setGooglePeopleState,
  updateClienteRow,
  updatePropiedadRow,
  updatePropiedadWordpressMetadata
} from "./d1.ts";
import {
  createPropertyWithWordpressSyncCore,
  deletePropertyWithWordpressSyncCore,
  updatePropertyWithWordpressSyncCore
} from "../server/propertySyncCore.ts";
import { deleteWordpressProperty, syncWordpressProperty, uploadWordpressMedia } from "../server/wordpress.ts";
import {
  buildGooglePeopleAuthUrl,
  completeGooglePeopleOAuth,
  disconnectGooglePeople,
  getGooglePeopleStatus,
  previewGooglePeopleContacts,
  syncGooglePeopleContacts
} from "../server/googlePeople.ts";

type Env = {
  DB: unknown;
  WORDPRESS_BASE_URL?: string;
  WORDPRESS_USERNAME?: string;
  WORDPRESS_APP_PASSWORD?: string;
  WORDPRESS_PROPERTIES_CPT_SLUG?: string;
  WORDPRESS_SET_FEATURED_IMAGE?: string;
  WORDPRESS_UPLOAD_TIMEOUT_MS?: string;
  GOOGLE_PEOPLE_CLIENT_ID?: string;
  GOOGLE_PEOPLE_CLIENT_SECRET?: string;
  GOOGLE_PEOPLE_REDIRECT_BASE_URL?: string;
  GOOGLE_PEOPLE_SCOPES?: string;
  GOOGLE_PEOPLE_SYNC_PAGE_SIZE?: string;
};

type WorkerContext = {
  env: Env;
  config: ReturnType<typeof getCloudflareConfig>;
};

const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function parseLimit(value: string | null, fallbackLimit: number, maxLimit = 100) {
  return Math.min(Math.max(Number(value || fallbackLimit), 1), maxLimit);
}

function parseExportFormat(value: string | null) {
  const format = String(value || "").trim().toLowerCase();

  if (format === "csv" || format === "excel" || format === "sqlite") {
    return format;
  }

  const error = new Error("Debes indicar un formato valido: csv, excel o sqlite.");
  // @ts-expect-error custom error shape
  error.statusCode = 400;
  throw error;
}

function parseExportScope(value: string | null) {
  const scope = String(value || "").trim().toLowerCase();
  if (!scope) return "full";
  if (scope === "full" || scope === "partial") return scope;

  const error = new Error("Debes indicar un alcance valido: full o partial.");
  // @ts-expect-error custom error shape
  error.statusCode = 400;
  throw error;
}

function buildTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function fileResponse(body: BodyInit, contentType: string, filename: string) {
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": contentType,
      "cache-control": "no-store",
      "content-disposition": `attachment; filename="${filename}"`
    }
  });
}

function buildCloudflareExportResponse(dataset: ReturnType<typeof buildLeadExportDataset> | ReturnType<typeof buildPropertyExportDataset>, format: string) {
  const timestamp = buildTimestamp();

  if (format === "csv") {
    return fileResponse(serializeCsv(dataset), "text/csv; charset=utf-8", `${dataset.baseName}-${timestamp}.csv`);
  }

  if (format === "excel") {
    return fileResponse(
      serializeExcelXml(dataset),
      "application/vnd.ms-excel; charset=utf-8",
      `${dataset.baseName}-${timestamp}.xls`
    );
  }

  const error = new Error("La exportacion SQLite no esta disponible desde Cloudflare Worker. Usa el backend local o exporta los datos primero.");
  // @ts-expect-error custom error shape
  error.statusCode = 501;
  throw error;
}

function validatePartialExport(scope: string, filters: Record<string, unknown>, hasCriteria: (filters: Record<string, unknown>) => boolean) {
  if (scope !== "partial") return;
  if (hasCriteria(filters)) return;

  const error = new Error("La exportacion parcial requiere un rango de fechas o filtros.");
  // @ts-expect-error custom error shape
  error.statusCode = 400;
  throw error;
}

function getCloudflareConfig(env: Env) {
  return {
    wordpressBaseUrl: String(env.WORDPRESS_BASE_URL || "").replace(/\/$/, ""),
    wordpressUsername: String(env.WORDPRESS_USERNAME || ""),
    wordpressAppPassword: String(env.WORDPRESS_APP_PASSWORD || ""),
    wordpressPropertiesCptSlug: String(env.WORDPRESS_PROPERTIES_CPT_SLUG || "propiedad"),
    wordpressSetFeaturedImage: String(env.WORDPRESS_SET_FEATURED_IMAGE || "true"),
    wordpressUploadTimeoutMs: Number(env.WORDPRESS_UPLOAD_TIMEOUT_MS || 30000),
    googlePeopleClientId: String(env.GOOGLE_PEOPLE_CLIENT_ID || ""),
    googlePeopleClientSecret: String(env.GOOGLE_PEOPLE_CLIENT_SECRET || ""),
    googlePeopleRedirectBaseUrl: String(env.GOOGLE_PEOPLE_REDIRECT_BASE_URL || "").replace(/\/$/, ""),
    googlePeopleScopes: String(env.GOOGLE_PEOPLE_SCOPES || "https://www.googleapis.com/auth/contacts.readonly"),
    googlePeopleSyncPageSize: Number(env.GOOGLE_PEOPLE_SYNC_PAGE_SIZE || 500)
  };
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: jsonHeaders
  });
}

function emptyResponse(status = 204) {
  return new Response(null, { status });
}

async function readJsonBody<T>(request: Request) {
  const text = await request.text();
  return (text ? JSON.parse(text) : {}) as T;
}

function buildErrorResponse(error: unknown) {
  const typedError = error as { statusCode?: number; baserowStatus?: number | null; sqliteStatus?: number | null; details?: unknown };
  const statusCode = typedError?.statusCode || 500;

  console.error("[cloudflare-api]", {
    statusCode,
    message: error instanceof Error ? error.message : String(error),
    storageStatus: typedError?.baserowStatus || typedError?.sqliteStatus || null,
    details: typedError?.details || null,
    stack: error instanceof Error ? error.stack : null
  });

  return jsonResponse(
    {
      error: error instanceof Error ? error.message : "Unexpected dashboard API error",
      statusCode,
      storageStatus: typedError?.baserowStatus || typedError?.sqliteStatus || null,
      details: typedError?.details || null,
      stack: null
    },
    statusCode
  );
}

function buildPropertySyncDependencies() {
  return {
    createPropiedadRow,
    deletePropiedadRow,
    getPropiedadRow,
    restorePropiedadRow,
    updatePropiedadRow,
    updatePropiedadWordpressMetadata,
    deleteWordpressProperty: (context: WorkerContext, postId: number | string) => deleteWordpressProperty(context.config, postId),
    syncWordpressProperty: (context: WorkerContext, property: Record<string, unknown>) => syncWordpressProperty(context.config, property)
  };
}

function buildGooglePeopleDependencies() {
  return {
    createClienteRow,
    fetchClientesRows,
    getGooglePeopleState,
    setGooglePeopleState,
    deleteGooglePeopleState
  };
}

async function handleApi(request: Request, env: Env) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const context: WorkerContext = {
    env,
    config: getCloudflareConfig(env)
  };

  if (request.method === "OPTIONS") {
    return emptyResponse();
  }

  if (request.method === "GET" && pathname === "/api/health") {
    return jsonResponse({ ok: true });
  }

  if (request.method === "GET" && pathname === "/api/dashboard/summary") {
    const rows = await fetchClientesRows(context);
    return jsonResponse(buildSummary(rows));
  }

  if (request.method === "GET" && pathname === "/api/dashboard/recent-contacts") {
    const limit = parseLimit(url.searchParams.get("limit"), 10, 50);
    const rows = await fetchClientesRows(context);
    return jsonResponse(getRecentContacts(rows, limit));
  }

  if (request.method === "GET" && pathname === "/api/leads") {
    const limit = parseLimit(url.searchParams.get("limit"), 25);
    const rows = await fetchClientesRows(context);

    return jsonResponse(
      getFilteredContacts(
        rows,
        {
          search: url.searchParams.get("search"),
          categoria: url.searchParams.get("categoria"),
          tipoInmueble: url.searchParams.get("tipoInmueble"),
          rolDetectado: url.searchParams.get("rolDetectado"),
          needsReview: url.searchParams.get("needsReview")
        },
        limit
      )
    );
  }

  if (request.method === "GET" && pathname === "/api/google/people/status") {
    return jsonResponse(await getGooglePeopleStatus(context, context.config, url.origin, buildGooglePeopleDependencies()));
  }

  if (request.method === "GET" && pathname === "/api/google/people/oauth/start") {
    const result = await buildGooglePeopleAuthUrl(context, context.config, url.origin, buildGooglePeopleDependencies());
    return Response.redirect(result.authUrl, 302);
  }

  if (request.method === "GET" && pathname === "/api/google/people/oauth/callback") {
    if (url.searchParams.get("error")) {
      const error = new Error(`Google OAuth rechazo la autorizacion: ${url.searchParams.get("error")}`);
      // @ts-expect-error custom error shape
      error.statusCode = 400;
      throw error;
    }

    await completeGooglePeopleOAuth(
      context,
      context.config,
      {
        code: url.searchParams.get("code") || "",
        state: url.searchParams.get("state") || "",
        origin: url.origin
      },
      buildGooglePeopleDependencies()
    );
    return Response.redirect(`${url.origin}/?googlePeople=connected`, 302);
  }

  if (request.method === "POST" && pathname === "/api/google/people/sync") {
    const body = await readJsonBody<Record<string, unknown>>(request);
    return jsonResponse(
      await syncGooglePeopleContacts(
        context,
        context.config,
        {
          forceFull: Boolean(body.forceFull),
          previewId: String(body.previewId || ""),
          selectedResourceNames: Array.isArray(body.selectedResourceNames) ? body.selectedResourceNames.map(String) : []
        },
        buildGooglePeopleDependencies()
      )
    );
  }

  if (request.method === "POST" && pathname === "/api/google/people/preview") {
    const body = await readJsonBody<Record<string, unknown>>(request);
    return jsonResponse(await previewGooglePeopleContacts(context, context.config, { forceFull: Boolean(body.forceFull) }, buildGooglePeopleDependencies()));
  }

  if (request.method === "DELETE" && pathname === "/api/google/people") {
    return jsonResponse(await disconnectGooglePeople(context, buildGooglePeopleDependencies()));
  }

  if (request.method === "GET" && pathname === "/api/leads/export") {
    const format = parseExportFormat(url.searchParams.get("format"));
    const scope = parseExportScope(url.searchParams.get("scope"));
    const exportFilters = {
      search: url.searchParams.get("search"),
      categoria: url.searchParams.get("categoria"),
      tipoInmueble: url.searchParams.get("tipoInmueble"),
      rolDetectado: url.searchParams.get("rolDetectado"),
      needsReview: url.searchParams.get("needsReview"),
      dateFrom: url.searchParams.get("dateFrom"),
      dateTo: url.searchParams.get("dateTo")
    };
    validatePartialExport(scope, exportFilters, hasLeadPartialCriteria);
    const rows = await fetchClientesRows(context);
    const dataset = buildLeadExportDataset(rows, exportFilters, { scope });

    return buildCloudflareExportResponse(dataset, format);
  }

  if (request.method === "POST" && pathname === "/api/leads") {
    const row = await createClienteRow(context, await readJsonBody<Record<string, unknown>>(request));
    return jsonResponse({ id: row?.id }, 201);
  }

  const leadMatch = pathname.match(/^\/api\/leads\/(\d+)$/);
  if (leadMatch && request.method === "DELETE") {
    await deleteClienteRow(context, leadMatch[1]);
    return jsonResponse({ deleted: true });
  }

  if (leadMatch && request.method === "PATCH") {
    const row = await updateClienteRow(context, leadMatch[1], await readJsonBody<Record<string, unknown>>(request));
    return jsonResponse({ id: row?.id });
  }

  if (request.method === "POST" && pathname === "/api/wordpress/media") {
    const encodedFilename = request.headers.get("x-file-name") || "";
    const filename = encodedFilename ? decodeURIComponent(encodedFilename) : "property-image.jpg";
    const media = await uploadWordpressMedia(context.config, {
      buffer: await request.arrayBuffer(),
      filename,
      mimeType: request.headers.get("content-type")
    });

    return jsonResponse(media, 201);
  }

  if (request.method === "GET" && pathname === "/api/properties/summary") {
    const rows = await fetchPropiedadesRows(context);
    return jsonResponse(buildPropertiesSummary(rows));
  }

  if (request.method === "GET" && pathname === "/api/properties") {
    const limit = parseLimit(url.searchParams.get("limit"), 50);
    const rows = await fetchPropiedadesRows(context);

    return jsonResponse(
      getFilteredProperties(
        rows,
        {
          search: url.searchParams.get("search"),
          operacion: url.searchParams.get("operacion"),
          tipoInmueble: url.searchParams.get("tipoInmueble"),
          ciudad: url.searchParams.get("ciudad"),
          precioMax: url.searchParams.get("precioMax"),
          mustHave: url.searchParams.get("mustHave")
        },
        limit
      )
    );
  }

  if (request.method === "GET" && pathname === "/api/properties/export") {
    const format = parseExportFormat(url.searchParams.get("format"));
    const scope = parseExportScope(url.searchParams.get("scope"));
    const exportFilters = {
      search: url.searchParams.get("search"),
      operacion: url.searchParams.get("operacion"),
      tipoInmueble: url.searchParams.get("tipoInmueble"),
      ciudad: url.searchParams.get("ciudad"),
      precioMax: url.searchParams.get("precioMax"),
      mustHave: url.searchParams.get("mustHave"),
      dateFrom: url.searchParams.get("dateFrom"),
      dateTo: url.searchParams.get("dateTo")
    };
    validatePartialExport(scope, exportFilters, hasPropertyPartialCriteria);
    const rows = await fetchPropiedadesRows(context);
    const dataset = buildPropertyExportDataset(rows, exportFilters, { scope });

    return buildCloudflareExportResponse(dataset, format);
  }

  if (request.method === "POST" && pathname === "/api/properties") {
    const result = await createPropertyWithWordpressSyncCore(
      context,
      await readJsonBody<Record<string, unknown>>(request),
      buildPropertySyncDependencies()
    );
    return jsonResponse(result, 201);
  }

  const propertyMatch = pathname.match(/^\/api\/properties\/(\d+)$/);
  if (propertyMatch && request.method === "PATCH") {
    const result = await updatePropertyWithWordpressSyncCore(
      context,
      propertyMatch[1],
      await readJsonBody<Record<string, unknown>>(request),
      buildPropertySyncDependencies()
    );
    return jsonResponse(result);
  }

  if (propertyMatch && request.method === "DELETE") {
    const result = await deletePropertyWithWordpressSyncCore(context, propertyMatch[1], buildPropertySyncDependencies());
    return jsonResponse(result);
  }

  return jsonResponse({ error: "Route not found", statusCode: 404 }, 404);
}

export default {
  async fetch(request: Request, env: Env) {
    try {
      return await handleApi(request, env);
    } catch (error) {
      return buildErrorResponse(error);
    }
  }
};
