# Google People API para contactos del CRM

Esta integracion permite conectar una cuenta Google desde el dashboard y sincronizar sus contactos hacia la tabla `clientes`, sin pasar por n8n. El token OAuth y el token incremental de sincronizacion se guardan en la tabla `google_people_state`.

## URLs para Google Cloud

OAuth client type:

```text
Web application
```

Authorized JavaScript origins:

```text
https://crm-practicas-dashboard.yugueros.workers.dev
http://127.0.0.1:5173
http://127.0.0.1:5174
```

Authorized redirect URIs:

```text
https://crm-practicas-dashboard.yugueros.workers.dev/api/google/people/oauth/callback
http://127.0.0.1:5174/api/google/people/oauth/callback
```

La URL de produccion es la que debes usar para credenciales productivas. La local solo sirve para probar con `npm run dev`.

## Variables

En local, agrega al `.env` real:

```env
GOOGLE_PEOPLE_CLIENT_ID=...
GOOGLE_PEOPLE_CLIENT_SECRET=...
GOOGLE_PEOPLE_REDIRECT_BASE_URL=http://127.0.0.1:5174
GOOGLE_PEOPLE_SCOPES=https://www.googleapis.com/auth/contacts.readonly
GOOGLE_PEOPLE_SYNC_PAGE_SIZE=500
```

En Cloudflare, los secretos deben cargarse con Wrangler:

```bash
cd frontend
npx wrangler secret put GOOGLE_PEOPLE_CLIENT_ID
npx wrangler secret put GOOGLE_PEOPLE_CLIENT_SECRET
```

`GOOGLE_PEOPLE_REDIRECT_BASE_URL`, `GOOGLE_PEOPLE_SCOPES` y `GOOGLE_PEOPLE_SYNC_PAGE_SIZE` ya estan definidos en `frontend/wrangler.jsonc`.

## Endpoints del CRM

```text
GET    /api/google/people/status
GET    /api/google/people/oauth/start
GET    /api/google/people/oauth/callback
POST   /api/google/people/sync
DELETE /api/google/people
```

Flujo desde el dashboard:

1. El usuario pulsa `Conectar Google`.
2. El backend redirige a Google con `access_type=offline` y `prompt=consent`.
3. Google vuelve a `/api/google/people/oauth/callback`.
4. El backend intercambia el `code` por tokens y guarda el `refresh_token`.
5. El usuario pulsa `Google sync` para importar o actualizar contactos.

## Sincronizacion

La primera sincronizacion es completa. Despues se usa `nextSyncToken` de People API para pedir solo cambios incrementales. Si Google devuelve `EXPIRED_SYNC_TOKEN`, el backend vuelve automaticamente a una sincronizacion completa.

Cada contacto se guarda como lead con:

```text
fuente = Google Contacts
origen_importacion = Google People API
hash_dedupe = google_people:{resourceName}
```

Ese `hash_dedupe` hace que un contacto existente se actualice en vez de duplicarse.

## Migraciones

Local SQLite:

```text
frontend/server/migrations/003_add_google_people_state.sql
```

Cloudflare D1:

```text
frontend/cloudflare/migrations/0003_add_google_people_state.sql
```

Aplicar en Cloudflare:

```bash
cd frontend
npm run cf:d1:migrate:remote
```

Si Wrangler devuelve `Authentication error [code: 10000]`, primero hay que arreglar el login/token de Cloudflare y volver a ejecutar la migracion remota.

## Referencias

- OAuth 2.0 Web Server Applications: https://developers.google.com/identity/protocols/oauth2/web-server
- People API `people.connections.list`: https://developers.google.com/people/api/rest/v1/people.connections/list
