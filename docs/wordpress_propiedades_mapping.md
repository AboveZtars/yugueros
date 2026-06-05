# Mapeo WordPress Propiedades

Este documento define la primera version estable del mapeo entre la tabla SQLite `propiedades` y el contenido publicado en WordPress usando el CPT `Propiedades` y los campos dinamicos de SCF/ACF.

## Requisito REST

El grupo `Campos Propiedades` debe tener activado `Show in REST API = true`.

Sin ese ajuste, el endpoint `wp-json/wp/v2/propiedad` acepta el objeto `acf`, pero no registra ninguna subpropiedad. En ese estado WordPress crea el post, pero ignora `descripcion`, `precio`, `referencia`, `ubicacion` y el resto de campos SCF/ACF.

## Campos auxiliares en SQLite

Estos campos no alimentan la ficha comercial directamente, pero son necesarios para operar la sincronizacion:

- `wordpress_post_id`: ID del post en WordPress para crear/actualizar sin duplicados.
- `wordpress_url`: URL final publicada.
- `imagenes_urls`: lista de URLs origen, una por linea.
- `wordpress_media_ids`: IDs de adjuntos de WordPress subidos desde el dashboard, uno por linea.
- `sync_wordpress`: queda activo para propiedades guardadas desde el dashboard; la sincronizacion se intenta siempre.
- `last_wordpress_sync`: ultima sincronizacion completada.
- `wordpress_sync_error`: ultimo error de sincronizacion guardado por el backend Node/TypeScript.

## Regla de estado

- `estado_publicacion = Activa` -> WordPress `publish`
- `estado_publicacion = Borrador` -> WordPress `draft`
- `estado_publicacion = Reservada` -> WordPress `draft`
- `estado_publicacion = Vendida` -> WordPress `draft`
- `estado_publicacion = Alquilada` -> WordPress `draft`

## Mapeo principal SQLite -> WordPress / ACF

### Post WordPress

- `post_title` <- `titulo`
- `post_status` <- regla de estado anterior
- `post_type` <- `propiedad`

### Campos ACF

- `descripcion` <- `descripcion`
- `ubicacion` <- composicion con `direccion`, `barrio`, `ciudad`, `provincia`
- `referencia` <- `referencia`
- `precio` <- `precio`
- `superficie_habitable` <- `superficie_util_m2`
- `n_habitaciones` <- `habitaciones`
- `n_banos` <- `banos`
- `ano_de_construccion` <- vacio hasta que exista campo equivalente en SQLite
- `amueblado` <- `Si` si `amueblado = true`, `No` si `amueblado = false`
- `imagenes` <- adjuntos de `wordpress_media_ids`

## Mapeo de caracteristicas

El campo ACF `caracteristicas` es un checkbox multiopcion. En esta primera version el backend Node/TypeScript construye la lista a partir de los campos mejor estructurados de SQLite y de coincidencias literales en `caracteristicas_destacadas`.

### Reglas directas desde booleanos

- `amueblado = true` -> `Si` en el campo simple `amueblado`
- `amueblado = false` -> `No` en el campo simple `amueblado`
- `ascensor = true` -> `✅ Elevador / Ascensor`
- `garaje = true` -> `✅ Garaje privado`
- `garaje_incluido_precio = true` -> `✅ Plaza de parking incluida`
- `trastero = true` -> `✅ Trastero`
- `terraza = true` -> `✅ Terraza`
- `balcon = true` -> `✅ Balcón`
- `patio = true` -> `✅ Patio`
- `jardin = true` -> `✅ Jardín privado`
- `armarios_empotrados = true` -> `✅ Armarios empotrados`

### Reglas desde selects o texto corto

- `calefaccion_tipo = Individual` -> `✅ Calefacción individual`
- `calefaccion_tipo = Central` -> `✅ Calefacción central`
- `calefaccion_combustible = Gas natural` -> `✅ Gas natural`
- `estado_vivienda = Obra nueva` -> `✅ A estrenar`

### Reglas por deteccion en `caracteristicas_destacadas`

Si el texto contiene literalmente alguno de estos valores, n8n lo anade al array `caracteristicas`:

- `✅ Cocina equipada`
- `✅ Cocina independiente`
- `✅ Suelo de madera`
- `✅ Gas natural`
- `✅ Zona residencial`
- `✅ Zona tranquila`
- `✅ Cerca de supermercado`
- `✅ Cerca de colegios`
- `✅ Transporte público cercano`

## Imagenes

`imagenes_urls` debe almacenarse en SQLite como una lista de URLs, una por linea. Si la imagen se sube desde el dashboard, tambien se guarda su ID de adjunto en `wordpress_media_ids`; el backend usa esos IDs para asociar la galeria ACF.

Flujo esperado en el backend:

1. Leer y limpiar URLs unicas.
2. Descargar cada imagen.
3. Subir cada imagen a la media library de WordPress.
4. Recoger los attachment IDs generados.
5. Escribir esos IDs en el campo ACF `imagenes`.

## Supuestos pendientes

- El slug REST confirmado del CPT `Propiedades` es `propiedad`.
- Confirmar si ACF `caracteristicas` espera labels visibles o valores internos distintos.
- Confirmar si la primera imagen subida debe marcarse tambien como imagen destacada.
