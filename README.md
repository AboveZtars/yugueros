# CRM secundario inmobiliario: Node/SQLite, React, n8n y Cloudflare

Este repositorio contiene un CRM secundario para gestionar leads, contactos y propiedades inmobiliarias. La base operativa local se guarda en `data/crm.sqlite`, el dashboard se sirve con React/Vite, la API local corre en Node/TypeScript y el despliegue en Cloudflare usa Workers + D1.

Flujo principal local:

```text
Gmail/IMAP -> n8n -> API Node/TypeScript -> SQLite -> Dashboard React
                                     |
                                     -> WordPress para propiedades
Google People API -------------------^
```

Baserow se incluye como origen de importacion para datos existentes mediante `scripts/migrate-baserow-to-sqlite.mjs`.

## 1. Funcionamiento del CRM

### Leads/contactos

La vista "Dashboard de contactos" muestra:

- KPIs de total, compradores, alquiler, vendedores y otros.
- Grafico de distribucion por categoria comercial.
- Busqueda y filtros por texto, categoria, tipo de inmueble, rol detectado y `needs_review`.
- Alta manual de leads desde el dashboard.
- Edicion y borrado de leads existentes.
- Exportacion de leads en CSV, Excel XML (`.xls`) o SQLite desde el backend local.
- Exportacion completa o parcial. La parcial exige filtros o rango de fechas.
- Conexion OAuth con Google People API para previsualizar contactos nuevos y sincronizar solo los seleccionados.

Los leads se guardan en la tabla `clientes`. El payload normaliza campos como nombre, telefono, email, categoria, tipo de inmueble, rol, fuente, zona, notas, referencia y fechas. Para altas manuales, el nombre es obligatorio y debe existir telefono o email. Las importaciones desde origenes existentes pueden permitir filas incompletas y marcarlas con `needs_review`.

La deduplicacion activa usa `hash_dedupe` cuando viene informado. Si existe una fila con el mismo hash, la API actualiza la fila existente en vez de crear otra. En Google People, antes de mostrar la previsualizacion tambien se descartan contactos que ya coinciden por hash, email o telefono.

### Propiedades

La vista "Propiedades" muestra:

- KPIs de total, activas, en venta y precio medio.
- Busqueda y filtros por texto, operacion, tipo de inmueble, ciudad, precio maximo y caracteristicas booleanas.
- Alta, edicion y borrado de propiedades.
- Subida de imagenes a WordPress mediante `/api/wordpress/media`.
- Sincronizacion obligatoria con WordPress al crear o editar.
- Envio a papelera en WordPress al borrar si la propiedad tenia `wordpress_post_id`.
- Exportacion de propiedades en CSV, Excel XML (`.xls`) o SQLite desde el backend local.

Las propiedades se guardan en la tabla `propiedades`. Campos obligatorios para crear o editar:

- `referencia`
- `titulo`
- `precio` mayor que cero
- `ciudad`

El CRM resuelve el tipo de transaccion de WordPress desde los datos de entrada. Los tipos soportados son:

- `En Venta` -> id `10`, slug `en-venta`
- `En Alquiler` -> id `11`, slug `en-alquiler`
- `Alquiler / Posibilidad de Venta` -> id `12`, slug `alquiler-posibilidad-de-venta`
- `TERRENO` -> id `16`, slug `terreno`

Si no se indica tipo de transaccion, se usa `En Venta`. Si se indica un tipo explicito que no coincide con esos valores, la API devuelve error.

La sincronizacion con WordPress es transaccional a nivel de aplicacion:

- Si falla WordPress al crear una propiedad, se borra la fila nueva en SQLite/D1.
- Si falla WordPress al editar, se restaura la fila anterior.
- Si falla WordPress al borrar, no se elimina la fila del CRM.
- Si WordPress confirma, se guardan `wordpress_post_id`, `wordpress_url`, `last_wordpress_sync` y se limpia `wordpress_sync_error`.

### Google People API

El dashboard permite conectar Google Contacts sin n8n:

- OAuth empieza en `/api/google/people/oauth/start`.
- El callback es `/api/google/people/oauth/callback`.
- El estado OAuth, token, sync token y previews se guardan en `google_people_state`.
- La primera sincronizacion es completa; las siguientes usan `nextSyncToken` si Google lo mantiene vigente.
- Antes de importar se abre una previsualizacion con contactos nuevos.
- Si el usuario no selecciona todos los contactos nuevos, no se avanza el sync token para no perder pendientes.
- El scope por defecto es `https://www.googleapis.com/auth/contacts.readonly`.

### n8n e IMAP

n8n gestiona la entrada de emails de leads:

- Workflow: `workflows/n8n-email-to-sqlite-template.json`.
- Entrada esperada: etiqueta/carpeta IMAP `Inmovilla-Leads`.
- API destino por defecto desde Docker: `http://host.docker.internal:5174`.
- Endpoint usado para upsert: `/api/leads`.

La plantilla de n8n documenta una deduplicacion por email, telefono, referencia y metadatos del mensaje antes de llamar a la API. La API final deduplica por `hash_dedupe` si el workflow lo envia.

### Idealista

El job `scripts/sync-idealista-agent-properties.mjs` revisa el perfil publico del agente en Idealista y alinea propiedades con SQLite y WordPress:

- Si ya existe en SQLite y WordPress, la ignora.
- Si existe en SQLite pero falta en WordPress, la publica y guarda metadata.
- Si existe en WordPress pero no en SQLite, crea la fila y enlaza `wordpress_post_id`.
- Si no existe en ningun lado, crea la fila y la publica.

El job usa HTML publico de Idealista, no una API contractual. Si cambia el marcado o se bloquea la peticion, debe fallar de forma explicita.

## 2. Requisitos

- Docker Desktop instalado y arrancado.
- Docker Compose v2 disponible con `docker compose version`.
- Node 22 o superior.
- Puertos locales libres: `5678` para n8n, `5173` para web y `5174` para API.
- Al menos 2 GB de RAM y 10 GB libres.
- PowerShell en Windows. Bash, Git Bash o WSL tambien sirven para los scripts `.sh`.

## 3. Configuracion inicial

```bash
cp .env.example .env
```

Edita `.env` y cambia al menos:

```env
N8N_ENCRYPTION_KEY=replace-with-a-long-random-hex-string
```

Puedes generar una clave con:

```bash
openssl rand -hex 32
```

No cambies `N8N_ENCRYPTION_KEY` despues de guardar credenciales en n8n, porque n8n la usa para cifrarlas.

Variables principales:

- `SQLITE_DB_PATH`: ruta de la base local. Por defecto `./data/crm.sqlite`.
- `DASHBOARD_API_BASE_URL`: URL que usa n8n para llamar a la API.
- `WORDPRESS_BASE_URL`, `WORDPRESS_USERNAME`, `WORDPRESS_APP_PASSWORD`: publicacion de propiedades.
- `WORDPRESS_PROPERTIES_CPT_SLUG`: slug del CPT de WordPress. Por defecto `propiedad`.
- `WORDPRESS_SET_FEATURED_IMAGE`: si se usa la primera imagen como destacada.
- `GOOGLE_PEOPLE_CLIENT_ID`, `GOOGLE_PEOPLE_CLIENT_SECRET`: OAuth del dashboard.
- `GOOGLE_PEOPLE_REDIRECT_BASE_URL`: base opcional para construir el callback OAuth.
- `IDEALISTA_AGENT_URL`, `IDEALISTA_AGENT_URLS`: origenes del job de Idealista.

## 4. Diagnostico local

Desde la carpeta del proyecto:

```bash
bash scripts/diagnose.sh
```

En Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/diagnose.ps1
```

El diagnostico valida Docker, Docker Compose, daemon, puertos `5678`, `5173` y `5174`, RAM, disco libre y `docker-compose.yml`.

Si aparece `Docker daemon is not reachable`, abre Docker Desktop y vuelve a ejecutar el diagnostico.

## 5. Arranque y parada local

Arranque rapido recomendado:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1
```

En Bash:

```bash
bash scripts/start-local.sh
```

Servicios locales:

- n8n: http://127.0.0.1:5678
- Dashboard web: http://127.0.0.1:5173
- API local: http://127.0.0.1:5174
- Healthcheck API: http://127.0.0.1:5174/api/health
- SQLite CRM: `data/crm.sqlite`

Para parar todo:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/stop-local.ps1
```

```bash
bash scripts/stop-local.sh
```

### Arranque manual

Levanta n8n:

```bash
docker compose up -d
docker compose ps
```

Ver logs:

```bash
docker compose logs -f n8n
```

Instala dependencias del dashboard la primera vez:

```bash
cd frontend
npm install
```

Levanta web + API:

```bash
cd frontend
npm run dev
```

O separa procesos:

```bash
cd frontend
npm run dev:api
```

```bash
cd frontend
npm run dev:web
```

Los scripts `npm run dev` y `npm run dev:api` ejecutan la API con `node --experimental-strip-types`.

## 6. Base de datos y migraciones

El backend crea y migra automaticamente la base SQLite al arrancar. Migraciones locales:

```text
frontend/server/migrations/
```

Migraciones Cloudflare D1:

```text
frontend/cloudflare/migrations/
```

Tablas principales:

- `clientes`: leads/contactos.
- `propiedades`: inmuebles y metadata de WordPress.
- `interacciones`: historico importado.
- `google_people_state`: OAuth, tokens, previews y estado incremental de Google People.

La migracion inicial crea `clientes`, `propiedades` e `interacciones`. La migracion `002` agrega campos de tipo de transaccion de WordPress a propiedades. La migracion `003` agrega estado de Google People.

## 7. API local

Endpoints principales:

- `GET /api/health`
- `GET /api/dashboard/summary`
- `GET /api/dashboard/recent-contacts?limit=10`
- `GET /api/leads`
- `POST /api/leads`
- `PATCH /api/leads/:id`
- `DELETE /api/leads/:id`
- `GET /api/leads/export?format=csv|excel|sqlite&scope=full|partial`
- `GET /api/properties/summary`
- `GET /api/properties`
- `POST /api/properties`
- `PATCH /api/properties/:id`
- `DELETE /api/properties/:id`
- `GET /api/properties/export?format=csv|excel|sqlite&scope=full|partial`
- `POST /api/wordpress/media`
- `GET /api/google/people/status`
- `GET /api/google/people/oauth/start`
- `GET /api/google/people/oauth/callback`
- `POST /api/google/people/preview`
- `POST /api/google/people/sync`
- `DELETE /api/google/people`

Filtros de leads:

- `search`
- `categoria`
- `tipoInmueble`
- `rolDetectado`
- `needsReview`
- `limit`

Filtros de propiedades:

- `search`
- `operacion`
- `tipoInmueble`
- `ciudad`
- `precioMax`
- `mustHave`
- `limit`

Las exportaciones parciales tambien aceptan `dateFrom` y `dateTo`.

## 8. Despliegue en Cloudflare

El repo incluye despliegue de:

- frontend como assets estaticos
- backend como Cloudflare Worker
- base de datos como Cloudflare D1

Archivos principales:

- [frontend/wrangler.jsonc](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/wrangler.jsonc)
- [frontend/cloudflare/worker.ts](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/cloudflare/worker.ts)
- [frontend/cloudflare/d1.ts](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/cloudflare/d1.ts)
- [docs/cloudflare-deploy.md](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/docs/cloudflare-deploy.md)

Flujo corto:

```bash
cd frontend
npm install
npx wrangler login
npx wrangler d1 create crm-practicas-db
```

Despues de pegar el `database_id` real en `frontend/wrangler.jsonc`:

```bash
cd frontend
npm run cf:d1:migrate:remote
cd ..
node scripts/export-sqlite-to-d1-sql.mjs
cd frontend
npm run cf:d1:seed:remote
npx wrangler secret put WORDPRESS_BASE_URL
npx wrangler secret put WORDPRESS_USERNAME
npx wrangler secret put WORDPRESS_APP_PASSWORD
npx wrangler secret put GOOGLE_PEOPLE_CLIENT_ID
npx wrangler secret put GOOGLE_PEOPLE_CLIENT_SECRET
npm run cf:deploy
```

La guia completa esta en [docs/cloudflare-deploy.md](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/docs/cloudflare-deploy.md).

Atajos incluidos:

- [scripts/deploy-cloudflare.ps1](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/scripts/deploy-cloudflare.ps1)
- [scripts/deploy-cloudflare.sh](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/scripts/deploy-cloudflare.sh)

URLs desplegadas:

- dashboard publico: `https://crm-practicas-dashboard.yugueros.workers.dev`
- healthcheck API: `https://crm-practicas-dashboard.yugueros.workers.dev/api/health`
- resumen CRM: `https://crm-practicas-dashboard.yugueros.workers.dev/api/dashboard/summary`
- leads: `https://crm-practicas-dashboard.yugueros.workers.dev/api/leads`
- propiedades: `https://crm-practicas-dashboard.yugueros.workers.dev/api/properties`
- Google People OAuth callback: `https://crm-practicas-dashboard.yugueros.workers.dev/api/google/people/oauth/callback`

Limitacion Cloudflare: el Worker exporta CSV y Excel. La exportacion SQLite devuelve `501`; usa el backend local para ese formato.

## 9. Google People API

Guia operativa:

- [docs/google-people-api.md](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/docs/google-people-api.md)

URLs para OAuth local:

- Authorized JavaScript origin: `http://127.0.0.1:5174`
- Authorized redirect URI: `http://127.0.0.1:5174/api/google/people/oauth/callback`

URLs para OAuth de produccion:

- Authorized JavaScript origin: `https://crm-practicas-dashboard.yugueros.workers.dev`
- Authorized redirect URI: `https://crm-practicas-dashboard.yugueros.workers.dev/api/google/people/oauth/callback`

Secretos requeridos en Cloudflare:

```bash
cd frontend
npx wrangler secret put GOOGLE_PEOPLE_CLIENT_ID
npx wrangler secret put GOOGLE_PEOPLE_CLIENT_SECRET
```

## 10. Migrar datos existentes desde Baserow

La migracion desde Baserow usa el servicio `baserow-legacy` bajo demanda. Para importar datos existentes desde el volumen local:

```powershell
docker compose --profile legacy-baserow up -d baserow-legacy
node --experimental-strip-types scripts/migrate-baserow-to-sqlite.mjs
docker compose --profile legacy-baserow stop baserow-legacy
```

El script importa de forma idempotente:

- `Clientes` hacia `clientes`
- `Propiedades` hacia `propiedades`
- `Contactos / Leads` si `BASEROW_LEADS_TABLE_ID` esta configurado
- `Interacciones` si `BASEROW_INTERACTIONS_TABLE_ID` esta configurado

Las filas conservan el ID original en `legacy_baserow_id`. Si una fila importada no tiene telefono ni email, se guarda igualmente y queda marcada con `needs_review`.

## 11. Configurar Gmail/IMAP, Esto funciona para sincronizar nuevos contactos en caso de que lleguen a traves del correo, sin embargo, no está implementado en el flujo actual.

1. En Gmail, crea una etiqueta llamada `Inmovilla-Leads`.
2. Crea un filtro que mueva a esa etiqueta solo correos esperados de leads de Inmovilla/eXp.
3. En Google Workspace o Gmail, confirma que IMAP esta permitido para la cuenta.
4. En n8n, crea una credencial IMAP:
   - Host: `imap.gmail.com`
   - Port: `993`
   - SSL/TLS: activado
   - User: la cuenta configurada en `.env`
   - Mailbox/Folder: `Inmovilla-Leads`
5. No uses la contrasena principal. Usa contrasena de aplicacion si la politica del dominio lo permite, u OAuth/Gmail en n8n si Workspace bloquea IMAP con contrasena.

Para proteger datos reales:

- Limita el workflow a la etiqueta `Inmovilla-Leads`.
- Filtra remitentes o asuntos esperados antes de crear registros.
- No pegues tokens, contrasenas ni emails reales en archivos versionados.
- Anonimiza 5 a 10 correos reales en `samples/` antes de mejorar el parser.

## 12. Importar workflow n8n, n8n esta incluido en el proyecto como opcional para realizar flujos con IA

1. Abre n8n en http://127.0.0.1:5678.
2. Importa `workflows/n8n-email-to-sqlite-template.json`.
3. Abre el nodo `Email Trigger (IMAP)` y asigna la credencial IMAP real.
4. Revisa el nodo `Upsert Lead in Node API` y confirma que usa `DASHBOARD_API_BASE_URL`.
5. Ejecuta una prueba manual con el contenido de `samples/lead-email-example.txt`.
6. Activa el workflow solo cuando hayas confirmado que crea o actualiza registros correctamente.

## 13. Contactos Bea: normalizar e importar Excel

Auditoria documentada en:

- [docs/contactosbea_audit.md](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/docs/contactosbea_audit.md)
- [docs/baserow_clientes_schema.json](/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/docs/baserow_clientes_schema.json)

Generar CSV limpio:

```bash
node scripts/normalize-contactosbea.mjs --input "C:\\Users\\Rafael\\Downloads\\contactosbea_final.xlsx"
```

Salida:

- `outputs/contactosbea_final/contactosbea_clientes_normalized.csv`
- `outputs/contactosbea_final/contactosbea_clientes_summary.json`

Importar el CSV normalizado a SQLite:

```bash
node --experimental-strip-types scripts/import-contactosbea-to-sqlite.mjs
```

El importador busca filas existentes por `hash_dedupe`, crea filas nuevas y actualiza las existentes.

## 14. Sincronizar propiedades de Idealista

Perfil por defecto:

```text
https://www.idealista.com/pro/jose-antonio-yugueros-c032b350-98b9-4131-b109-74767e47defd/
```

Prueba sin escribir cambios:

```bash
node --experimental-strip-types scripts/sync-idealista-agent-properties.mjs --dry-run
```

Ejecucion real:

```bash
node --experimental-strip-types scripts/sync-idealista-agent-properties.mjs
```

Variables opcionales:

```env
IDEALISTA_AGENT_URL=https://www.idealista.com/pro/jose-antonio-yugueros-c032b350-98b9-4131-b109-74767e47defd/
IDEALISTA_AGENT_URLS=
IDEALISTA_SYNC_MAX_PAGES=5
IDEALISTA_SYNC_VALIDATE_WORDPRESS=true
IDEALISTA_SYNC_FALLBACK_CITY=Salamanca
IDEALISTA_SYNC_FALLBACK_PROVINCE=Salamanca
```

Si `IDEALISTA_AGENT_URLS` queda vacio, el job revisa la URL base del agente y categorias habituales de venta/alquiler: viviendas, terrenos, edificios, locales y garajes.

En Windows puedes registrar una tarea diaria:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/register-idealista-agent-sync-task.ps1 -At 08:00
```

En Linux/macOS, una entrada cron equivalente:

```cron
0 8 * * * cd /ruta/a/inmovilla-automation-pilot && /usr/bin/node --experimental-strip-types scripts/sync-idealista-agent-properties.mjs >> .codex-logs/idealista-agent-sync.log 2>&1
```

## 15. Prueba end-to-end local

1. Arranca servicios con `scripts/start-local`.
2. Importa y configura el workflow n8n.
3. Reinicia n8n si cambiaste variables nuevas:

```bash
docker compose restart n8n
```

4. Envia un correo de prueba hacia la etiqueta/carpeta `Inmovilla-Leads`.
5. Verifica en el dashboard que se crea un cliente en SQLite.
6. Envia el mismo correo o uno con el mismo telefono/email/referencia y verifica que no duplica el lead.
7. Crea una propiedad de prueba con WordPress configurado y confirma que se guarda `wordpress_post_id`.
8. Exporta leads y propiedades para validar los datasets.

## 16. Backup local

Para evitar backups inconsistentes, para los procesos antes de copiar datos:

```bash
docker compose stop
```

```bash
bash scripts/backup.sh
```

En Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/backup.ps1
```

El backup se guarda en `backups/` e incluye configuracion, workflows, samples y datos locales de n8n/SQLite. Si existe `.env`, tambien se incluye; guarda esos backups como material sensible.

Despues del backup:

```bash
docker compose up -d
```

## 17. Limites operativos

- La operativa del CRM usa SQLite en local y D1 en Cloudflare; Baserow se usa para importaciones.
- n8n cubre la entrada de emails y llama a la API del CRM.
- La sincronizacion de Google People es de lectura hacia el CRM; no escribe de vuelta a Google Contacts.
- La sincronizacion de propiedades con WordPress es obligatoria para altas/ediciones desde el dashboard.
- El Worker de Cloudflare no exporta SQLite.
- El job de Idealista depende del HTML publico y puede requerir mantenimiento si cambia el sitio.
- No uses datos reales ni secretos en archivos versionados.
- Produccion requiere revisar usuarios/roles, backups, monitorizacion y RGPD antes de operar con datos sensibles.
