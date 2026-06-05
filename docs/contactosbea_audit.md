# Auditoria de `contactosbea_final.xlsx`

Archivo auditado: `C:\Users\Rafael\Downloads\contactosbea_final.xlsx`

## Resumen

- Hojas detectadas: `Resumen`, `Contactos`
- Filas de datos en `Contactos`: `1020`
- Columnas en `Contactos`:
  - `Nombre`
  - `Telefono 1`
  - `Telefono 2`
  - `Email`
  - `Categoria`
  - `Tipo Inmueble`
  - `Ano`
  - `Organizacion`
  - `Fuente / Notas`
  - `Notas extra`
  - `Origen`

## Hallazgos principales

- La hoja no es un CRM limpio. Es una mezcla de contacto, clasificacion comercial y notas operativas.
- `Nombre` actua como campo principal, pero tambien contiene:
  - categoria o prefijo comercial (`C`, `V`, `Alquiler`, `Lead`, `Cliente`, `Inmobiliaria`)
  - estado/intencion (`Interesado`, `Propietario`, `Comprador`)
  - referencias narrativas de inmueble, zona o agente
- `Telefono 1` es el dato mas util para deduplicacion y contacto.
- `Telefono 2` no es fiable como segundo telefono. Solo `6` valores parecen telefonos validos; gran parte del resto son numeros cortos o codigos.
- `Email` esta practicamente vacio como columna estructurada. Solo `1` valor es email valido en esa columna; en toda la fila solo aparecen `3` emails detectables.
- `Categoria` tampoco esta bien estructurada. Solo `6` celdas tienen texto util en esa columna.
- `Tipo Inmueble` parece poblado en todas las filas, pero contiene mezcla de valores validos y codigos/numeros. No debe importarse ciegamente como seleccion limpia.
- `Fuente / Notas` y `Notas extra` contienen mucho valor de negocio, pero como texto libre.
- `Origen` si es util para trazabilidad, aunque solo aparece en `44` filas como dato explícito de columna.

## Cobertura de datos observada

- `Nombre`: `1020/1020`
- `Telefono 1`: `1018/1020`
- `Telefono 1` con formato de telefono plausible: `982`
- `Telefono 2`: `1007/1020`
- `Telefono 2` con formato de telefono plausible: `6`
- `Email`: `7/1020`
- `Email` con formato valido en esa columna: `1`
- Filas con algun email detectable en cualquier campo: `3`
- `Categoria`: `6/1020`
- `Tipo Inmueble`: `1020/1020`, pero con contaminacion de codigos numericos
- `Ano`: `216/1020`
- `Organizacion`: `97/1020`
- `Fuente / Notas`: `68/1020`
- `Notas extra`: `403/1020`
- `Origen`: `44/1020`

## Patrones de negocio detectados

- Prefijo `C ` al inicio de `Nombre`: `409` filas
- Prefijo `V ` al inicio de `Nombre`: `116` filas
- `Nombre` contiene `Interesad`: `385` filas
- `Nombre` contiene `Comprador`: `17` filas
- `Nombre` contiene `Propietari`: `10` filas

Ejemplos reales del campo `Nombre`:

- `C Alberto Comprador Parcela Mota`
- `C Adela Interesada Casa Hervas`
- `V Ana Piso Cerca Plaza Mayor`
- `Alquiler Abigail Morillo Interesada Lazarillo`
- `Lead Carlos Cliente Pizarrales`
- `Inmobiliaria Carmen Romero Gestion Inmobiliaria`

Conclusión: el Excel mezcla al menos estos conceptos en una sola cadena:

- tipo de contacto o pipeline
- rol del contacto
- interes inmobiliario
- ubicacion o referencia
- notas operativas

## Lo que no conviene hacer

- No conviene crear una tabla Baserow que copie 1:1 las columnas y tratarlas como datos limpios.
- No conviene confiar en `Telefono 2`, `Email`, `Categoria` o `Tipo Inmueble` como columnas normalizadas sin una capa de limpieza.

## Recomendacion para Baserow

La opcion correcta para este piloto es una tabla de clientes normalizada, pero preservando el texto original del Excel.

### Campos recomendados

| Campo Baserow | Tipo sugerido | Motivo |
| --- | --- | --- |
| `nombre_origen_excel` | Texto | Campo primario compatible con Baserow para identificar visualmente la fila. |
| `nombre_origen_excel_raw` | Texto largo | Conserva el contenido literal completo de `Nombre`. |
| `nombre_completo` | Texto | Nombre limpio del contacto, cuando pueda separarse. |
| `telefono_1` | Telefono o texto | Campo operativo principal. |
| `telefono_2` | Telefono o texto | Solo si realmente es telefono; si no, dejar vacio. |
| `email` | Email | Muy escaso, pero debe existir. |
| `categoria_cliente` | Seleccion simple | `Comprador`, `Vendedor`, `Alquiler`, `Otros`, `Desconocido`. |
| `rol_detectado` | Seleccion simple | `Interesado`, `Propietario`, `Cliente`, `Inmobiliaria`, `Lead`, `Otro`. |
| `tipo_inmueble` | Seleccion simple | `Piso`, `Chalet`, `Local`, `Terreno`, `Otro`, `Sin tipo`. |
| `zona_o_referencia_texto` | Texto | Lugar, calle o referencia detectada desde `Nombre` o notas. |
| `organizacion` | Texto | Empresa o inmobiliaria si aplica. |
| `fuente` | Texto o seleccion simple | Portal, referido, anuncio, eXp, etc. |
| `notas` | Texto largo | Fusion de `Fuente / Notas` y `Notas extra` ya limpias. |
| `ano_origen` | Numero o texto | Valor de `Ano` si existe y es fiable. |
| `origen_importacion` | Texto | `Archivo 1`, `Archivo 2` o importacion manual. |
| `telefono_2_raw_excel` | Texto | Solo para auditoria/migracion, no para uso diario. |
| `tipo_inmueble_raw_excel` | Texto | Conserva el valor bruto si viene contaminado. |
| `categoria_raw_excel` | Texto | Conserva el valor bruto si no se pudo normalizar. |
| `needs_review` | Checkbox | Marca filas con parseo ambiguo. |
| `hash_dedupe` | Texto | Dedupe por telefono/email/nombre. |
| `fecha_importacion` | Fecha/hora | Trazabilidad. |

## Recomendacion de importacion

Importaria en dos capas:

1. Capa raw:
   guardar los valores originales del Excel para no perder informacion.
2. Capa normalizada:
   poblar solo los campos limpios y marcando `needs_review` cuando el parseo no sea fiable.

Eso evita destruir informacion en el primer import y permite refinar el parser despues.

## Decision recomendada

Para Baserow no replicaria el Excel tal cual.

Crearia una tabla `Clientes` con:

- campos operativos limpios
- campos raw de soporte
- trazabilidad de importacion
- bandera de revision manual

Si el siguiente paso es automatizarlo, lo correcto es crear un script que:

- audite el Excel
- mapee cada fila a este esquema
- genere un CSV limpio para importar
- o cree el schema en Baserow por API y cargue los registros
