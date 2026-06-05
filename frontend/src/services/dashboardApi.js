async function requestJson(path, options) {
  const response = await fetch(path, options);
  const payload = await readResponsePayload(response);

  if (!response.ok) {
    throw buildApiError(path, response, payload);
  }

  return payload;
}

function buildQueryString(params = {}) {
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.set(key, value);
    }
  }

  return searchParams.toString();
}

async function readResponsePayload(response) {
  const text = await response.text();

  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

function stringifyDetail(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function buildApiError(path, response, payload) {
  const detail = typeof payload === "object" && payload !== null ? payload.details || payload : payload;
  const detailText = stringifyDetail(detail);
  const message = [
    `Error HTTP ${response.status} en ${path}`,
    typeof payload === "object" && payload?.error ? payload.error : "",
    detailText ? `Detalle: ${detailText}` : ""
  ]
    .filter(Boolean)
    .join("\n");

  console.error("[dashboard-api]", {
    path,
    status: response.status,
    payload
  });

  const error = new Error(message);
  error.status = response.status;
  error.payload = payload;
  return error;
}

function getFilenameFromDisposition(disposition) {
  const match = disposition?.match(/filename="([^"]+)"/i);
  return match?.[1] || "";
}

function triggerBrowserDownload(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

async function downloadFile(path, params = {}) {
  const queryString = buildQueryString(params);
  const url = queryString ? `${path}?${queryString}` : path;
  const response = await fetch(url);

  if (!response.ok) {
    const payload = await readResponsePayload(response);
    throw buildApiError(path, response, payload);
  }

  const filename = getFilenameFromDisposition(response.headers.get("content-disposition")) || "export";
  const blob = await response.blob();
  triggerBrowserDownload(blob, filename);
  return { filename };
}

export function getDashboardSummary() {
  return requestJson("/api/dashboard/summary");
}

export function getRecentContacts(limit = 10) {
  return requestJson(`/api/dashboard/recent-contacts?limit=${limit}`);
}

export function getLeads(filters = {}) {
  return requestJson(`/api/leads?${buildQueryString(filters)}`);
}

export async function createLead(lead) {
  return requestJson("/api/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(lead)
  });
}

export async function updateLead(id, lead) {
  return requestJson(`/api/leads/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(lead)
  });
}

export function deleteLead(id) {
  return requestJson(`/api/leads/${id}`, {
    method: "DELETE"
  });
}

export function getGooglePeopleStatus() {
  return requestJson("/api/google/people/status");
}

export async function previewGooglePeopleContacts(options = {}) {
  return requestJson("/api/google/people/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options)
  });
}

export async function syncGooglePeopleContacts(options = {}) {
  return requestJson("/api/google/people/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options)
  });
}

export async function disconnectGooglePeople() {
  return requestJson("/api/google/people", {
    method: "DELETE"
  });
}

export function getPropertiesSummary() {
  return requestJson("/api/properties/summary");
}

export function getProperties(filters = {}) {
  return requestJson(`/api/properties?${buildQueryString(filters)}`);
}

function buildExportParams(options = {}) {
  return {
    ...(options.filters || {}),
    format: options.format,
    scope: options.scope,
    dateFrom: options.dateFrom,
    dateTo: options.dateTo
  };
}

export function downloadLeadsExport(options = {}) {
  return downloadFile("/api/leads/export", buildExportParams(options));
}

export function downloadPropertiesExport(options = {}) {
  return downloadFile("/api/properties/export", buildExportParams(options));
}

export function createProperty(property) {
  return requestJson("/api/properties", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(property)
  });
}

export function updateProperty(id, property) {
  return requestJson(`/api/properties/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(property)
  });
}

export function deleteProperty(id) {
  return requestJson(`/api/properties/${id}`, {
    method: "DELETE"
  });
}

export async function uploadWordpressMedia(file) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  let response;
  let payload;

  try {
    response = await fetch("/api/wordpress/media", {
      method: "POST",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "X-File-Name": encodeURIComponent(file.name || "property-image.jpg")
      },
      body: file,
      signal: controller.signal
    });
    payload = await readResponsePayload(response);
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("La subida a WordPress ha tardado demasiado. Intenta con una imagen mas pequena o reintenta.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw buildApiError("/api/wordpress/media", response, payload);
  }

  return payload;
}
