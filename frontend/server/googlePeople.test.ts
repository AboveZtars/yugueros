import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildGooglePeopleAuthUrl,
  googlePeopleRedirectUri,
  mapGooglePersonToLead,
  previewGooglePeopleContacts,
  syncGooglePeopleContacts
} from "./googlePeople.ts";

function createStateStore(initial: Record<string, unknown> = {}, rows: Record<string, unknown>[] = []) {
  const state = new Map(Object.entries(initial));

  return {
    state,
    deps: {
      getGooglePeopleState: async (_context: unknown, key: string) => state.get(key) || null,
      setGooglePeopleState: async (_context: unknown, key: string, value: unknown) => {
        state.set(key, value);
      },
      deleteGooglePeopleState: async (_context: unknown, key: string) => {
        state.delete(key);
      },
      fetchClientesRows: vi.fn(async () => rows),
      createClienteRow: vi.fn(async (_context: unknown, input: Record<string, unknown>) => input)
    }
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("googlePeople integration helpers", () => {
  it("builds the production OAuth callback URL", () => {
    expect(googlePeopleRedirectUri({ googlePeopleRedirectBaseUrl: "https://crm-practicas-dashboard.yugueros.workers.dev/" }, "")).toBe(
      "https://crm-practicas-dashboard.yugueros.workers.dev/api/google/people/oauth/callback"
    );
  });

  it("builds and stores a Google OAuth URL with offline access", async () => {
    const { deps, state } = createStateStore();
    const result = await buildGooglePeopleAuthUrl(
      {},
      {
        googlePeopleClientId: "client-id",
        googlePeopleClientSecret: "client-secret",
        googlePeopleScopes: "https://www.googleapis.com/auth/contacts.readonly"
      },
      "http://127.0.0.1:5174",
      deps
    );

    const url = new URL(result.authUrl);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:5174/api/google/people/oauth/callback");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(state.get("oauth_state")).toEqual(expect.objectContaining({ redirectUri: result.redirectUri }));
  });

  it("maps a Google person to a stable CRM lead payload", () => {
    expect(
      mapGooglePersonToLead(
        {
          resourceName: "people/c123",
          names: [{ displayName: "Ana Contacto" }],
          emailAddresses: [{ value: "ana@example.com" }],
          phoneNumbers: [{ value: "+34600000001" }],
          organizations: [{ name: "Yugueros", title: "Cliente" }]
        },
        "2026-06-01T08:00:00.000Z"
      )
    ).toEqual(
      expect.objectContaining({
        nombre_completo: "Ana Contacto",
        telefono_1: "+34600000001",
        email: "ana@example.com",
        organizacion: "Yugueros - Cliente",
        fuente: "Google Contacts",
        origen_importacion: "Google People API",
        hash_dedupe: "google_people:people/c123"
      })
    );
  });

  it("syncs changed Google contacts and stores the next sync token", async () => {
    const { deps, state } = createStateStore({
      token: {
        access_token: "access-token",
        refresh_token: "refresh-token",
        expires_at: Date.now() + 60_000
      }
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          connections: [
            {
              resourceName: "people/c123",
              names: [{ displayName: "Ana Contacto" }],
              emailAddresses: [{ value: "ana@example.com" }]
            },
            {
              resourceName: "people/deleted",
              metadata: { deleted: true }
            }
          ],
          nextSyncToken: "sync-token-2"
        })
      )
    );

    const result = await syncGooglePeopleContacts(
      {},
      {
        googlePeopleClientId: "client-id",
        googlePeopleClientSecret: "client-secret"
      },
      {},
      deps
    );

    expect(result).toEqual(
      expect.objectContaining({
        fetched: 2,
        upserted: 1,
        skippedDeleted: 1,
        fullSync: true
      })
    );
    expect(deps.createClienteRow).toHaveBeenCalledWith({}, expect.objectContaining({ hash_dedupe: "google_people:people/c123" }));
    expect(state.get("sync")).toEqual(expect.objectContaining({ nextSyncToken: "sync-token-2", totalImported: 1 }));
  });

  it("previews only new Google contacts after dedupe against CRM rows", async () => {
    const { deps } = createStateStore(
      {
        token: {
          access_token: "access-token",
          refresh_token: "refresh-token",
          expires_at: Date.now() + 60_000
        }
      },
      [{ email: "ana@example.com", telefono_1: "+34600000001", hash_dedupe: "legacy:ana" }]
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          connections: [
            {
              resourceName: "people/existing",
              names: [{ displayName: "Ana Existente" }],
              emailAddresses: [{ value: "ana@example.com" }]
            },
            {
              resourceName: "people/new",
              names: [{ displayName: "Luis Nuevo" }],
              emailAddresses: [{ value: "luis@example.com" }]
            },
            {
              resourceName: "people/new-duplicate",
              names: [{ displayName: "Luis Duplicado" }],
              emailAddresses: [{ value: "luis@example.com" }]
            }
          ],
          nextSyncToken: "sync-token-3"
        })
      )
    );

    const preview = await previewGooglePeopleContacts(
      {},
      {
        googlePeopleClientId: "client-id",
        googlePeopleClientSecret: "client-secret"
      },
      {},
      deps
    );

    expect(preview).toEqual(
      expect.objectContaining({
        newContactsCount: 1,
        existingUpdatesCount: 1,
        skippedDuplicate: 1
      })
    );
    expect(preview.contacts).toEqual([expect.objectContaining({ resourceName: "people/new", displayName: "Luis Nuevo" })]);
  });

  it("syncs only selected new contacts from a preview", async () => {
    const { deps, state } = createStateStore({
      preview: {
        id: "preview-1",
        generatedAt: "2026-06-01T08:00:00.000Z",
        expiresAt: Date.now() + 60_000,
        forceFull: false,
        fullSync: true,
        nextSyncToken: "sync-token-4",
        fetched: 2,
        skippedDeleted: 0,
        skippedEmpty: 0,
        skippedExisting: 0,
        skippedDuplicate: 0,
        existingUpdates: [{ nombre_completo: "Ana Existente", hash_dedupe: "google_people:people/existing", allowIncomplete: true }],
        contacts: [
          {
            resourceName: "people/new-1",
            displayName: "Luis Nuevo",
            email: "luis@example.com",
            telefono: "",
            organizacion: "",
            payload: { nombre_completo: "Luis Nuevo", email: "luis@example.com", hash_dedupe: "google_people:people/new-1", allowIncomplete: true }
          },
          {
            resourceName: "people/new-2",
            displayName: "Marta Nueva",
            email: "marta@example.com",
            telefono: "",
            organizacion: "",
            payload: { nombre_completo: "Marta Nueva", email: "marta@example.com", hash_dedupe: "google_people:people/new-2", allowIncomplete: true }
          }
        ]
      }
    });

    const result = await syncGooglePeopleContacts(
      {},
      {
        googlePeopleClientId: "client-id",
        googlePeopleClientSecret: "client-secret"
      },
      { previewId: "preview-1", selectedResourceNames: ["people/new-1"] },
      deps
    );

    expect(result).toEqual(expect.objectContaining({ created: 1, updated: 0, pendingUnselected: 1 }));
    expect(deps.createClienteRow).toHaveBeenCalledTimes(1);
    expect(deps.createClienteRow).toHaveBeenCalledWith({}, expect.objectContaining({ hash_dedupe: "google_people:people/new-1" }));
    expect(state.get("sync")).toBeUndefined();
  });
});
