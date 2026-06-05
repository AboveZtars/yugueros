import { buildLeadPayload } from "./crmPayloads.ts";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const PEOPLE_CONNECTIONS_URL = "https://people.googleapis.com/v1/people/me/connections";
const DEFAULT_SCOPES = "https://www.googleapis.com/auth/contacts.readonly";
const TOKEN_REFRESH_SKEW_MS = 60_000;

type GooglePeopleConfig = {
  googlePeopleClientId?: string;
  googlePeopleClientSecret?: string;
  googlePeopleRedirectBaseUrl?: string;
  googlePeopleScopes?: string;
  googlePeopleSyncPageSize?: number;
};

type GooglePeopleToken = {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  expires_at?: number;
  scope?: string;
};

type GooglePeopleStateStore = {
  getGooglePeopleState: (context: unknown, key: string) => Promise<unknown>;
  setGooglePeopleState: (context: unknown, key: string, value: unknown) => Promise<void>;
  deleteGooglePeopleState: (context: unknown, key: string) => Promise<void>;
};

type GooglePeopleSyncDeps = GooglePeopleStateStore & {
  createClienteRow: (context: unknown, input: Record<string, unknown>) => Promise<unknown>;
  fetchClientesRows: (context: unknown) => Promise<Record<string, unknown>[]>;
};

type GooglePeoplePreviewContact = {
  resourceName: string;
  displayName: string;
  email: string;
  telefono: string;
  organizacion: string;
  payload: Record<string, unknown>;
};

type GooglePeoplePreview = {
  id: string;
  generatedAt: string;
  expiresAt: number;
  forceFull: boolean;
  fullSync: boolean;
  nextSyncToken: string;
  contacts: GooglePeoplePreviewContact[];
  existingUpdates: Record<string, unknown>[];
  fetched: number;
  skippedDeleted: number;
  skippedEmpty: number;
  skippedExisting: number;
  skippedDuplicate: number;
};

function statusError(message: string, statusCode = 500) {
  const error = new Error(message);
  // @ts-expect-error custom error shape
  error.statusCode = statusCode;
  throw error;
}

function requireGooglePeopleConfig(config: GooglePeopleConfig) {
  if (!config.googlePeopleClientId || !config.googlePeopleClientSecret) {
    statusError("Faltan GOOGLE_PEOPLE_CLIENT_ID o GOOGLE_PEOPLE_CLIENT_SECRET.", 500);
  }
}

function scopes(config: GooglePeopleConfig) {
  return String(config.googlePeopleScopes || DEFAULT_SCOPES).trim() || DEFAULT_SCOPES;
}

export function googlePeopleRedirectUri(config: GooglePeopleConfig, origin: string) {
  const baseUrl = String(config.googlePeopleRedirectBaseUrl || origin || "").replace(/\/$/, "");
  if (!baseUrl) statusError("No se pudo resolver la URL base para Google OAuth.", 500);
  return `${baseUrl}/api/google/people/oauth/callback`;
}

function randomState() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();

  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function tokenExpired(token: GooglePeopleToken | null | undefined) {
  return !token?.access_token || !token.expires_at || token.expires_at <= Date.now() + TOKEN_REFRESH_SKEW_MS;
}

async function readJsonResponse(response: Response) {
  const text = await response.text();

  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

function googleApiError(response: Response, payload: unknown, fallbackMessage: string) {
  const detail = typeof payload === "string" ? payload : (payload as { error_description?: string; error?: { message?: string } })?.error_description || (payload as { error?: { message?: string } })?.error?.message || JSON.stringify(payload);
  const error = new Error(`${fallbackMessage} HTTP ${response.status}: ${detail || response.statusText}`);
  // @ts-expect-error custom error shape
  error.statusCode = response.status === 401 || response.status === 403 ? 401 : 502;
  // @ts-expect-error custom error shape
  error.details = payload || null;
  return error;
}

export async function buildGooglePeopleAuthUrl(context: unknown, config: GooglePeopleConfig, origin: string, deps: GooglePeopleStateStore) {
  requireGooglePeopleConfig(config);

  const state = randomState();
  const redirectUri = googlePeopleRedirectUri(config, origin);

  await deps.setGooglePeopleState(context, "oauth_state", {
    state,
    redirectUri,
    expiresAt: Date.now() + 10 * 60 * 1000
  });

  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", String(config.googlePeopleClientId));
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopes(config));
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", state);

  return {
    authUrl: url.toString(),
    redirectUri,
    scopes: scopes(config).split(/\s+/).filter(Boolean)
  };
}

export async function completeGooglePeopleOAuth(
  context: unknown,
  config: GooglePeopleConfig,
  { code, state, origin }: { code: string; state: string; origin: string },
  deps: GooglePeopleStateStore
) {
  requireGooglePeopleConfig(config);

  const storedState = (await deps.getGooglePeopleState(context, "oauth_state")) as { state?: string; redirectUri?: string; expiresAt?: number } | null;
  if (!storedState?.state || storedState.state !== state || Number(storedState.expiresAt || 0) < Date.now()) {
    statusError("La sesion OAuth de Google no es valida o ha caducado.", 400);
  }

  const redirectUri = storedState.redirectUri || googlePeopleRedirectUri(config, origin);
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: String(config.googlePeopleClientId),
      client_secret: String(config.googlePeopleClientSecret),
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    })
  });
  const payload = await readJsonResponse(response);

  if (!response.ok) {
    throw googleApiError(response, payload, "No se pudo completar OAuth con Google.");
  }

  const tokenPayload = payload as { access_token: string; refresh_token?: string; expires_in?: number; token_type?: string; scope?: string };
  const previousToken = ((await deps.getGooglePeopleState(context, "token")) || {}) as GooglePeopleToken;
  const token: GooglePeopleToken = {
    access_token: tokenPayload.access_token,
    refresh_token: tokenPayload.refresh_token || previousToken.refresh_token,
    token_type: tokenPayload.token_type,
    scope: tokenPayload.scope,
    expires_at: Date.now() + Number(tokenPayload.expires_in || 3600) * 1000
  };

  if (!token.refresh_token) {
    statusError("Google no devolvio refresh_token. Revoca el acceso anterior o usa prompt=consent y vuelve a conectar.", 502);
  }

  await deps.setGooglePeopleState(context, "token", token);
  await deps.deleteGooglePeopleState(context, "oauth_state");

  return { connected: true, redirectUri, scopes: scopes(config).split(/\s+/).filter(Boolean) };
}

async function getValidAccessToken(context: unknown, config: GooglePeopleConfig, deps: GooglePeopleStateStore) {
  requireGooglePeopleConfig(config);

  const token = (await deps.getGooglePeopleState(context, "token")) as GooglePeopleToken | null;
  if (!token?.refresh_token) statusError("Google People API no esta conectado.", 409);
  if (!tokenExpired(token)) return token.access_token;

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: String(config.googlePeopleClientId),
      client_secret: String(config.googlePeopleClientSecret),
      refresh_token: token.refresh_token,
      grant_type: "refresh_token"
    })
  });
  const payload = await readJsonResponse(response);

  if (!response.ok) {
    throw googleApiError(response, payload, "No se pudo refrescar el token de Google.");
  }

  const tokenPayload = payload as { access_token: string; expires_in?: number; token_type?: string; scope?: string };
  const refreshedToken: GooglePeopleToken = {
    ...token,
    access_token: tokenPayload.access_token,
    token_type: tokenPayload.token_type || token.token_type,
    scope: tokenPayload.scope || token.scope,
    expires_at: Date.now() + Number(tokenPayload.expires_in || 3600) * 1000
  };
  await deps.setGooglePeopleState(context, "token", refreshedToken);
  return refreshedToken.access_token;
}

function isExpiredSyncTokenError(response: Response, payload: unknown) {
  if (response.status !== 400) return false;
  const details = (payload as { error?: { details?: Array<{ reason?: string }> } })?.error?.details || [];
  return JSON.stringify(details).includes("EXPIRED_SYNC_TOKEN");
}

function personPrimaryValue(values: Array<{ value?: string; formattedType?: string }> | undefined) {
  return values?.find((item) => item.value)?.value || "";
}

function normalizeEmail(value: unknown) {
  return String(value || "").trim().toLowerCase();
}

function normalizePhone(value: unknown) {
  return String(value || "").replace(/\D+/g, "");
}

function personDisplayName(person: Record<string, unknown>) {
  const names = person.names as Array<{ displayName?: string; givenName?: string; familyName?: string }> | undefined;
  const primary = names?.find((name) => name.displayName || name.givenName || name.familyName);
  return primary?.displayName || [primary?.givenName, primary?.familyName].filter(Boolean).join(" ") || "";
}

function personOrganization(person: Record<string, unknown>) {
  const organizations = person.organizations as Array<{ name?: string; title?: string }> | undefined;
  const primary = organizations?.find((item) => item.name || item.title);
  return [primary?.name, primary?.title].filter(Boolean).join(" - ");
}

function hasPersonContactData(person: Record<string, unknown>) {
  return Boolean(
    personDisplayName(person) ||
      personPrimaryValue(person.emailAddresses as Array<{ value?: string }> | undefined) ||
      personPrimaryValue(person.phoneNumbers as Array<{ value?: string }> | undefined)
  );
}

export function mapGooglePersonToLead(person: Record<string, unknown>, importedAt = new Date().toISOString()) {
  const resourceName = String(person.resourceName || "");
  const email = personPrimaryValue(person.emailAddresses as Array<{ value?: string }> | undefined);
  const telefono = personPrimaryValue(person.phoneNumbers as Array<{ value?: string }> | undefined);
  const nombreCompleto = personDisplayName(person);
  const organizacion = personOrganization(person);

  return buildLeadPayload({
    nombreCompleto,
    telefono,
    email,
    categoria: "Desconocido",
    rolDetectado: "Lead",
    fuente: "Google Contacts",
    notas: [resourceName ? `Google resource: ${resourceName}` : "", organizacion ? `Organizacion: ${organizacion}` : ""].filter(Boolean).join("\n"),
    organizacion,
    origen_importacion: "Google People API",
    fecha_importacion: importedAt,
    ultima_actualizacion: importedAt,
    hash_dedupe: resourceName ? `google_people:${resourceName}` : "",
    allowIncomplete: true
  });
}

function mapGooglePersonToPreviewContact(person: Record<string, unknown>, importedAt: string): GooglePeoplePreviewContact {
  const payload = mapGooglePersonToLead(person, importedAt);
  return {
    resourceName: String(person.resourceName || ""),
    displayName: String(payload.nombre_completo || ""),
    email: String(payload.email || ""),
    telefono: String(payload.telefono_1 || ""),
    organizacion: String(payload.organizacion || ""),
    payload
  };
}

function buildExistingLeadIndexes(rows: Record<string, unknown>[]) {
  const hashes = new Set<string>();
  const emails = new Set<string>();
  const phones = new Set<string>();

  for (const row of rows || []) {
    const hash = String(row.hash_dedupe || "").trim();
    const email = normalizeEmail(row.email);
    const phone = normalizePhone(row.telefono_1);

    if (hash) hashes.add(hash);
    if (email) emails.add(email);
    if (phone) phones.add(phone);
  }

  return { hashes, emails, phones };
}

function payloadDedupeKeys(payload: Record<string, unknown>) {
  return {
    hash: String(payload.hash_dedupe || "").trim(),
    email: normalizeEmail(payload.email),
    phone: normalizePhone(payload.telefono_1)
  };
}

function matchesExistingLead(payload: Record<string, unknown>, indexes: ReturnType<typeof buildExistingLeadIndexes>) {
  const keys = payloadDedupeKeys(payload);
  return Boolean((keys.hash && indexes.hashes.has(keys.hash)) || (keys.email && indexes.emails.has(keys.email)) || (keys.phone && indexes.phones.has(keys.phone)));
}

function seenGoogleCandidate(payload: Record<string, unknown>, seen: Set<string>) {
  const keys = payloadDedupeKeys(payload);
  const candidates = [keys.hash ? `hash:${keys.hash}` : "", keys.email ? `email:${keys.email}` : "", keys.phone ? `phone:${keys.phone}` : ""].filter(Boolean);
  if (candidates.some((key) => seen.has(key))) return true;
  for (const key of candidates) seen.add(key);
  return false;
}

async function fetchPeoplePage(accessToken: string, params: URLSearchParams) {
  const response = await fetch(`${PEOPLE_CONNECTIONS_URL}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const payload = await readJsonResponse(response);
  return { response, payload };
}

async function listGooglePeopleConnections(accessToken: string, { syncToken, pageSize }: { syncToken?: string; pageSize: number }) {
  const baseParams = new URLSearchParams({
    personFields: "names,emailAddresses,phoneNumbers,organizations,metadata",
    pageSize: String(pageSize),
    requestSyncToken: "true"
  });

  if (syncToken) baseParams.set("syncToken", syncToken);
  if (!syncToken) baseParams.set("sortOrder", "LAST_MODIFIED_DESCENDING");

  const connections: Record<string, unknown>[] = [];
  let nextPageToken = "";
  let nextSyncToken = "";

  do {
    const params = new URLSearchParams(baseParams);
    if (nextPageToken) params.set("pageToken", nextPageToken);
    const { response, payload } = await fetchPeoplePage(accessToken, params);

    if (!response.ok) {
      if (syncToken && isExpiredSyncTokenError(response, payload)) return listGooglePeopleConnections(accessToken, { pageSize });
      throw googleApiError(response, payload, "No se pudieron obtener contactos de Google People API.");
    }

    const typedPayload = payload as { connections?: Record<string, unknown>[]; nextPageToken?: string; nextSyncToken?: string };
    connections.push(...(typedPayload.connections || []));
    nextPageToken = typedPayload.nextPageToken || "";
    nextSyncToken = typedPayload.nextSyncToken || nextSyncToken;
  } while (nextPageToken);

  return { connections, nextSyncToken };
}

export async function getGooglePeopleStatus(context: unknown, config: GooglePeopleConfig, origin: string, deps: GooglePeopleStateStore) {
  const token = (await deps.getGooglePeopleState(context, "token")) as GooglePeopleToken | null;
  const syncState = ((await deps.getGooglePeopleState(context, "sync")) || {}) as { lastSyncAt?: string; nextSyncToken?: string; totalImported?: number };

  return {
    configured: Boolean(config.googlePeopleClientId && config.googlePeopleClientSecret),
    connected: Boolean(token?.refresh_token),
    scopes: scopes(config).split(/\s+/).filter(Boolean),
    redirectUri: googlePeopleRedirectUri(config, origin),
    lastSyncAt: syncState.lastSyncAt || "",
    hasSyncToken: Boolean(syncState.nextSyncToken),
    totalImported: Number(syncState.totalImported || 0)
  };
}

export async function disconnectGooglePeople(context: unknown, deps: GooglePeopleStateStore) {
  await deps.deleteGooglePeopleState(context, "token");
  await deps.deleteGooglePeopleState(context, "oauth_state");
  await deps.deleteGooglePeopleState(context, "sync");
  await deps.deleteGooglePeopleState(context, "preview");
  return { connected: false };
}

async function buildGooglePeoplePreview(
  context: unknown,
  config: GooglePeopleConfig,
  { forceFull = false }: { forceFull?: boolean } = {},
  deps: GooglePeopleSyncDeps
) {
  const accessToken = await getValidAccessToken(context, config, deps);
  const syncState = ((await deps.getGooglePeopleState(context, "sync")) || {}) as { nextSyncToken?: string; totalImported?: number };
  const pageSize = Math.min(Math.max(Number(config.googlePeopleSyncPageSize || 500), 1), 1000);
  const { connections, nextSyncToken } = await listGooglePeopleConnections(accessToken, {
    syncToken: forceFull ? "" : syncState.nextSyncToken,
    pageSize
  });

  const importedAt = new Date().toISOString();
  const existingIndexes = buildExistingLeadIndexes(await deps.fetchClientesRows(context));
  const seen = new Set<string>();
  const contacts: GooglePeoplePreviewContact[] = [];
  const existingUpdates: Record<string, unknown>[] = [];
  let skippedDeleted = 0;
  let skippedEmpty = 0;
  let skippedExisting = 0;
  let skippedDuplicate = 0;

  for (const person of connections) {
    if ((person.metadata as { deleted?: boolean } | undefined)?.deleted) {
      skippedDeleted += 1;
      continue;
    }

    if (!hasPersonContactData(person)) {
      skippedEmpty += 1;
      continue;
    }

    const contact = mapGooglePersonToPreviewContact(person, importedAt);
    if (seenGoogleCandidate(contact.payload, seen)) {
      skippedDuplicate += 1;
      continue;
    }

    if (matchesExistingLead(contact.payload, existingIndexes)) {
      existingUpdates.push(contact.payload);
      skippedExisting += 1;
      continue;
    }

    contacts.push(contact);
  }

  return {
    id: randomState(),
    generatedAt: importedAt,
    expiresAt: Date.now() + 30 * 60 * 1000,
    forceFull,
    fullSync: forceFull || !syncState.nextSyncToken,
    nextSyncToken: nextSyncToken || syncState.nextSyncToken || "",
    contacts,
    existingUpdates,
    fetched: connections.length,
    skippedDeleted,
    skippedEmpty,
    skippedExisting,
    skippedDuplicate
  };
}

function summarizePreview(preview: GooglePeoplePreview) {
  return {
    previewId: preview.id,
    generatedAt: preview.generatedAt,
    expiresAt: preview.expiresAt,
    fetched: preview.fetched,
    newContactsCount: preview.contacts.length,
    existingUpdatesCount: preview.existingUpdates.length,
    skippedDeleted: preview.skippedDeleted,
    skippedEmpty: preview.skippedEmpty,
    skippedExisting: preview.skippedExisting,
    skippedDuplicate: preview.skippedDuplicate,
    fullSync: preview.fullSync,
    contacts: preview.contacts.map(({ payload: _payload, ...contact }) => contact)
  };
}

export async function previewGooglePeopleContacts(
  context: unknown,
  config: GooglePeopleConfig,
  options: { forceFull?: boolean } = {},
  deps: GooglePeopleSyncDeps
) {
  const preview = await buildGooglePeoplePreview(context, config, options, deps);
  await deps.setGooglePeopleState(context, "preview", preview);
  return summarizePreview(preview);
}

async function syncGooglePeoplePreview(
  context: unknown,
  { previewId, selectedResourceNames = [] }: { previewId: string; selectedResourceNames?: string[] },
  deps: GooglePeopleSyncDeps
) {
  const preview = (await deps.getGooglePeopleState(context, "preview")) as GooglePeoplePreview | null;
  if (!preview || preview.id !== previewId || Number(preview.expiresAt || 0) < Date.now()) {
    statusError("La previsualizacion de Google Contacts no es valida o ha caducado.", 400);
  }

  const selected = new Set((selectedResourceNames || []).map(String));
  const selectedContacts = preview.contacts.filter((contact) => selected.has(contact.resourceName));
  const payloads = selectedContacts.map((contact) => contact.payload);
  let upserted = 0;

  for (const payload of payloads) {
    await deps.createClienteRow(context, payload);
    upserted += 1;
  }

  const syncState = ((await deps.getGooglePeopleState(context, "sync")) || {}) as { nextSyncToken?: string; totalImported?: number };
  const selectedAllNewContacts = selectedContacts.length === preview.contacts.length;
  const shouldAdvanceSyncToken = selectedAllNewContacts;
  if (shouldAdvanceSyncToken) {
    await deps.setGooglePeopleState(context, "sync", {
      nextSyncToken: preview.nextSyncToken || syncState.nextSyncToken || "",
      lastSyncAt: new Date().toISOString(),
      totalImported: Number(syncState.totalImported || 0) + upserted
    });
    await deps.deleteGooglePeopleState(context, "preview");
  }

  return {
    upserted,
    created: selectedContacts.length,
    updated: 0,
    fetched: preview.fetched,
    skippedDeleted: preview.skippedDeleted,
    skippedEmpty: preview.skippedEmpty,
    skippedExisting: preview.skippedExisting,
    skippedDuplicate: preview.skippedDuplicate,
    fullSync: preview.fullSync,
    pendingUnselected: preview.contacts.length - selectedContacts.length,
    lastSyncAt: new Date().toISOString()
  };
}

export async function syncGooglePeopleContacts(
  context: unknown,
  config: GooglePeopleConfig,
  { forceFull = false, previewId = "", selectedResourceNames = [] }: { forceFull?: boolean; previewId?: string; selectedResourceNames?: string[] } = {},
  deps: GooglePeopleSyncDeps
) {
  if (previewId) {
    return syncGooglePeoplePreview(context, { previewId, selectedResourceNames }, deps);
  }

  const preview = await buildGooglePeoplePreview(context, config, { forceFull }, deps);
  const payloads = preview.contacts.map((contact) => contact.payload);
  let upserted = 0;

  for (const payload of payloads) {
    await deps.createClienteRow(context, payload);
    upserted += 1;
  }

  const syncState = ((await deps.getGooglePeopleState(context, "sync")) || {}) as { nextSyncToken?: string; totalImported?: number };
  await deps.setGooglePeopleState(context, "sync", {
    nextSyncToken: preview.nextSyncToken || syncState.nextSyncToken || "",
    lastSyncAt: new Date().toISOString(),
    totalImported: Number(syncState.totalImported || 0) + upserted
  });

  return {
    upserted,
    created: preview.contacts.length,
    updated: 0,
    fetched: preview.fetched,
    skippedDeleted: preview.skippedDeleted,
    skippedEmpty: preview.skippedEmpty,
    skippedExisting: preview.skippedExisting,
    skippedDuplicate: preview.skippedDuplicate,
    fullSync: preview.fullSync,
    pendingUnselected: 0,
    lastSyncAt: new Date().toISOString()
  };
}
