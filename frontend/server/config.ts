import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, "..");
const projectRoot = path.resolve(frontendRoot, "..");

dotenv.config({ path: path.join(projectRoot, ".env") });
dotenv.config({ path: path.join(frontendRoot, ".env"), override: true });

function resolveProjectPath(value, fallback) {
  const target = value || fallback;
  return path.isAbsolute(target) ? target : path.join(projectRoot, target);
}

export function getConfig() {
  return {
    port: Number(process.env.DASHBOARD_API_PORT || 5174),
    sqliteDbPath: resolveProjectPath(process.env.SQLITE_DB_PATH, path.join("data", "crm.sqlite")),
    baserowBaseUrl: (process.env.BASEROW_BASE_URL || process.env.BASEROW_PUBLIC_URL || "http://localhost:8080").replace(/\/$/, ""),
    baserowApiToken: process.env.BASEROW_API_TOKEN || "",
    baserowLeadsTableId: process.env.BASEROW_LEADS_TABLE_ID || "",
    baserowInteractionsTableId: process.env.BASEROW_INTERACTIONS_TABLE_ID || "",
    clientesTableId: process.env.BASEROW_CLIENTES_TABLE_ID || "",
    propiedadesTableId: process.env.BASEROW_PROPIEDADES_TABLE_ID || "",
    baserowEmail: process.env.BASEROW_EMAIL || "",
    baserowPassword: process.env.BASEROW_PASSWORD || "",
    workspaceName: process.env.BASEROW_WORKSPACE_NAME || "",
    databaseName: process.env.BASEROW_DATABASE_NAME || "CRM Secundario Inmobiliaria",
    clientesTableName: process.env.BASEROW_CLIENTES_TABLE_NAME || "Clientes",
    propiedadesTableName: process.env.BASEROW_PROPIEDADES_TABLE_NAME || "Propiedades",
    wordpressBaseUrl: (process.env.WORDPRESS_BASE_URL || "").replace(/\/$/, ""),
    wordpressUsername: process.env.WORDPRESS_USERNAME || "",
    wordpressAppPassword: process.env.WORDPRESS_APP_PASSWORD || "",
    wordpressPropertiesCptSlug: process.env.WORDPRESS_PROPERTIES_CPT_SLUG || "propiedad",
    wordpressSetFeaturedImage: process.env.WORDPRESS_SET_FEATURED_IMAGE || "true",
    wordpressUploadTimeoutMs: Number(process.env.WORDPRESS_UPLOAD_TIMEOUT_MS || 30000),
    idealistaAgentSlug:
      process.env.IDEALISTA_AGENT_SLUG || "jose-antonio-yugueros-c032b350-98b9-4131-b109-74767e47defd",
    idealistaAgentUrl:
      process.env.IDEALISTA_AGENT_URL ||
      "https://www.idealista.com/pro/jose-antonio-yugueros-c032b350-98b9-4131-b109-74767e47defd/",
    idealistaAgentUrls: process.env.IDEALISTA_AGENT_URLS || "",
    idealistaSyncMaxPages: Number(process.env.IDEALISTA_SYNC_MAX_PAGES || 5),
    idealistaSyncFetchTimeoutMs: Number(process.env.IDEALISTA_SYNC_FETCH_TIMEOUT_MS || 20000),
    idealistaSyncValidateWordpress: process.env.IDEALISTA_SYNC_VALIDATE_WORDPRESS || "true",
    idealistaSyncFallbackCity: process.env.IDEALISTA_SYNC_FALLBACK_CITY || "Salamanca",
    idealistaSyncFallbackProvince: process.env.IDEALISTA_SYNC_FALLBACK_PROVINCE || "Salamanca",
    googlePeopleClientId: process.env.GOOGLE_PEOPLE_CLIENT_ID || "",
    googlePeopleClientSecret: process.env.GOOGLE_PEOPLE_CLIENT_SECRET || "",
    googlePeopleRedirectBaseUrl: (process.env.GOOGLE_PEOPLE_REDIRECT_BASE_URL || process.env.PUBLIC_DASHBOARD_BASE_URL || "").replace(/\/$/, ""),
    googlePeopleScopes: process.env.GOOGLE_PEOPLE_SCOPES || "https://www.googleapis.com/auth/contacts.readonly",
    googlePeopleSyncPageSize: Number(process.env.GOOGLE_PEOPLE_SYNC_PAGE_SIZE || 500),
    frontendRoot
  };
}
