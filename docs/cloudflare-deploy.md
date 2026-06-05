# Despliegue en Cloudflare: frontend + backend

Esta ruta despliega:

- frontend React/Vite como assets estaticos
- backend API como `Cloudflare Worker`
- base de datos como `Cloudflare D1`

`n8n` queda fuera de este despliegue. El Worker cubre solo el CRM/dashboard y la sincronizacion con WordPress.

## 1. Que cambio en el repo

Se anadio:

- Worker Cloudflare en [worker.ts](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/cloudflare/worker.ts)
- adaptador D1 en [d1.ts](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/cloudflare/d1.ts)
- migracion D1 en [0001_init.sql](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/cloudflare/migrations/0001_init.sql)
- configuracion Wrangler en [wrangler.jsonc](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/wrangler.jsonc)
- exportador SQLite -> SQL para D1 en [export-sqlite-to-d1-sql.mjs](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/scripts/export-sqlite-to-d1-sql.mjs)

La API conserva los mismos endpoints:

- `GET /api/health`
- `GET /api/dashboard/summary`
- `GET /api/dashboard/recent-contacts`
- `GET /api/leads`
- `POST /api/leads`
- `GET /api/properties`
- `GET /api/properties/summary`
- `POST /api/properties`
- `PATCH /api/properties/:id`
- `DELETE /api/properties/:id`
- `POST /api/wordpress/media`

## 2. Requisitos

- Node 22+
- cuenta Cloudflare
- `npm install` ejecutado en `frontend`
- sesion iniciada en Cloudflare con Wrangler

## 3. Instalar dependencias del frontend

Desde la raiz del proyecto:

```bash
cd frontend
npm install
```

## 4. Autenticarse en Cloudflare

```bash
cd frontend
npx wrangler login
```

## 5. Crear la base D1

```bash
cd frontend
npx wrangler d1 create crm-practicas-db
```

Wrangler devolvera algo asi:

```text
database_name = "crm-practicas-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Abre [wrangler.jsonc](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/wrangler.jsonc) y sustituye:

```json
"database_id": "REPLACE_WITH_YOUR_D1_DATABASE_ID"
```

por el `database_id` real.

## 6. Aplicar el esquema D1

Local:

```bash
cd frontend
npm run cf:d1:migrate:local
```

Remoto:

```bash
cd frontend
npm run cf:d1:migrate:remote
```

La migracion usa [0001_init.sql](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/cloudflare/migrations/0001_init.sql).

## 7. Comandos operativos separados

### Exportar datos locales a `d1-seed.sql`

Comando base:

```bash
node scripts/export-sqlite-to-d1-sql.mjs
```

Atajos:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/export-cloudflare-data.ps1
```

```bash
bash scripts/export-cloudflare-data.sh
```

Eso genera [d1-seed.sql](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/outputs/cloudflare/d1-seed.sql).

### Desplegar solo cambios de codigo

Comando base:

```bash
cd frontend
npm run cf:deploy
```

Atajos:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy-cloudflare-code.ps1
```

```bash
bash scripts/deploy-cloudflare-code.sh
```

Esto:

1. compila el frontend
2. despliega Worker + assets
3. no exporta SQLite local
4. no reseedea D1

### Hacer todo: exportar, migrar, seed y desplegar

Atajos:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy-cloudflare-all.ps1
```

```bash
bash scripts/deploy-cloudflare-all.sh
```

Esto:

1. exporta `data/crm.sqlite` a `outputs/cloudflare/d1-seed.sql`
2. compila el frontend
3. aplica migraciones D1
4. importa el seed en D1
5. despliega Worker + assets

El script legacy sigue disponible en:

- [deploy-cloudflare.ps1](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/scripts/deploy-cloudflare.ps1)
- [deploy-cloudflare.sh](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/scripts/deploy-cloudflare.sh)

## 8. Importar los datos en D1

Local:

```bash
cd frontend
npm run cf:d1:seed:local
```

Remoto:

```bash
cd frontend
npm run cf:d1:seed:remote
```

Si vuelves a importar, el `seed.sql` hace `DELETE FROM` antes de insertar. Sirve para reemplazar el contenido actual de D1 por el export actual de SQLite.

Nota: el `seed.sql` generado para D1 no usa `BEGIN TRANSACTION` ni `COMMIT`, porque `wrangler d1 execute` rechaza esas sentencias en imports remotos.

## 9. Configurar secretos de WordPress

El Worker necesita secretos para publicar propiedades e imagenes en WordPress.

```bash
cd frontend
npx wrangler secret put WORDPRESS_BASE_URL
npx wrangler secret put WORDPRESS_USERNAME
npx wrangler secret put WORDPRESS_APP_PASSWORD
```

Variables no sensibles ya quedan en [wrangler.jsonc](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/wrangler.jsonc):

- `WORDPRESS_PROPERTIES_CPT_SLUG`
- `WORDPRESS_SET_FEATURED_IMAGE`
- `WORDPRESS_UPLOAD_TIMEOUT_MS`

## 10. Probar localmente con el runtime de Cloudflare

```bash
cd frontend
npm run cf:dev
```

Ese comando:

1. compila el frontend con Vite
2. arranca `wrangler dev`
3. sirve assets + Worker bajo el runtime local de Cloudflare

## 11. URLs publicas actuales

- dashboard: `https://crm-practicas-dashboard.yugueros.workers.dev`
- healthcheck: `https://crm-practicas-dashboard.yugueros.workers.dev/api/health`
- resumen dashboard: `https://crm-practicas-dashboard.yugueros.workers.dev/api/dashboard/summary`
- contactos recientes: `https://crm-practicas-dashboard.yugueros.workers.dev/api/dashboard/recent-contacts`
- leads: `https://crm-practicas-dashboard.yugueros.workers.dev/api/leads`
- resumen propiedades: `https://crm-practicas-dashboard.yugueros.workers.dev/api/properties/summary`
- propiedades: `https://crm-practicas-dashboard.yugueros.workers.dev/api/properties`

## 12. Endpoints API

- `GET /api/health`
- `GET /api/dashboard/summary`
- `GET /api/dashboard/recent-contacts`
- `GET /api/leads`
- `POST /api/leads`
- `GET /api/properties/summary`
- `GET /api/properties`
- `POST /api/properties`
- `PATCH /api/properties/:id`
- `DELETE /api/properties/:id`
- `POST /api/wordpress/media`

## 13. Flujo recomendado completo

Desde la raiz:

```bash
cd frontend
npm install
npx wrangler login
npx wrangler d1 create crm-practicas-db
```

Editar [wrangler.jsonc](/abs/path/C:/Users/Rafael/projects/crm-practicas/inmovilla-automation-pilot/frontend/wrangler.jsonc) con el `database_id`.

Luego:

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
npm run cf:deploy
```

Condicion previa para el flujo completo: `frontend/wrangler.jsonc` debe tener un `database_id` real y los secretos de WordPress ya deben existir en Cloudflare.

## 14. Que no cubre esta ruta

- no despliega `n8n`
- no migra automaticamente el job de Idealista al entorno Cloudflare
- no sincroniza `data/crm.sqlite` con D1 en tiempo real

Si quieres volver a subir cambios de datos locales a Cloudflare, repite:

1. `node scripts/export-sqlite-to-d1-sql.mjs`
2. `npm run cf:d1:seed:remote`

## 15. Observaciones tecnicas

- Se ha reemplazado el backend Cloudflare por `Worker + D1`; no usa `Express`.
- El frontend no cambia de contrato; sigue consumiendo `/api/...` en el mismo dominio.
- La validacion de leads/propiedades se comparte entre SQLite local y D1 para no divergirse.
