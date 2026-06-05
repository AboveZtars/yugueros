import fs from "node:fs/promises";
import path from "node:path";
import { getConfig } from "../frontend/server/config.ts";
import {
  createPropiedadRow,
  fetchPropiedadesRows,
  patchPropiedadRow,
  updatePropiedadRow,
  updatePropiedadWordpressMetadata
} from "../frontend/server/sqlite.ts";
import { syncWordpressProperty, uploadWordpressMedia } from "../frontend/server/wordpress.ts";

const config = getConfig();
const sourceRoot = "C:\\Users\\Rafael\\Documents\\ESYDE\\Practicas\\terrenos no publicados en portales";
const sourceLabel = "Ficha interna eXp / no publicada en portales";
const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);
const mimeTypes = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".avif", "image/avif"]
]);

const properties = [
  {
    folder: "ALDEASECA",
    referencia: "EXP14044",
    titulo: "Chalet adosado con piscina a 5 minutos de Salamanca",
    tipoInmueble: "Chalet",
    operacion: "Venta",
    estadoPublicacion: "Activa",
    precio: 250000,
    superficieConstruidaM2: 220,
    superficieUtilM2: 205,
    habitaciones: 4,
    banos: 3,
    garaje: true,
    garajeIncluidoPrecio: true,
    trastero: true,
    terraza: true,
    balcon: true,
    jardin: true,
    estadoVivienda: "Buen estado",
    calefaccionTipo: "Individual",
    calefaccionCombustible: "Gas natural",
    ciudad: "Aldeaseca de la Armuna",
    provincia: "Salamanca",
    zonaTexto: "Villares de la Reina, Salamanca",
    caracteristicasDestacadas:
      "Chalet adosado, Urbanizacion de 16 chalets, Piscina de adultos, Piscina infantil, Jardin comunitario, Garaje para dos vehiculos, Terraza de 20 m2 con barbacoa, Buhardilla acondicionada, Calefaccion individual de gas natural",
    descripcion:
      "Chalet adosado en Aldeaseca de la Armuna, a unos 5 minutos de Salamanca capital. La vivienda cuenta con 220 m2 construidos y 205 m2 utiles distribuidos en cuatro plantas, con cuatro habitaciones, tres banos, garaje amplio para dos vehiculos, despensa, lavanderia, trastero, salon-comedor, cocina independiente, terraza de 20 m2 con barbacoa y buhardilla acondicionada. Forma parte de una urbanizacion de 16 chalets con piscina de adultos, piscina infantil, solarium y jardin comunitario.",
    fuente: sourceLabel
  },
  {
    folder: "APARTAMENTO_GRANDE_ARIASPINEL",
    referencia: "EXP11762",
    titulo: "Apartamento en Prosperidad - Delicias",
    tipoInmueble: "Piso",
    operacion: "Venta",
    estadoPublicacion: "Activa",
    precio: 131999,
    superficieConstruidaM2: 46,
    superficieUtilM2: 38,
    banos: 1,
    ascensor: true,
    estadoVivienda: "Buen estado",
    calefaccionTipo: "Individual",
    calefaccionCombustible: "Electrica",
    ciudad: "Salamanca",
    provincia: "Salamanca",
    barrio: "Prosperidad - Delicias",
    zonaTexto: "Prosperidad - Delicias, Salamanca",
    caracteristicasDestacadas:
      "Apartamento en planta baja, Concepto estudio, Salon-cocina abierta, Cocina amueblada, Bano completo con radiador toallero, Climatizacion individual por bomba frio-calor, Ascensor",
    descripcion:
      "Apartamento en planta baja en el barrio de la Prosperidad, junto al edificio de la Junta de Castilla y Leon. Dispone de 46 m2 construidos y 38 m2 utiles, distribuidos como estudio con salon-cocina abierta, zona de descanso integrada y bano completo con radiador toallero. Cuenta con climatizacion individual por bomba de frio-calor y ascensor, en una zona consolidada de Salamanca con servicios y buenas comunicaciones.",
    fuente: sourceLabel
  },
  {
    folder: "APARTAMENTO_PEQUE\u00d1O_ARIASPINEL",
    referencia: "EXP11763",
    titulo: "Estudio en Prosperidad - Delicias",
    tipoInmueble: "Piso",
    operacion: "Venta",
    estadoPublicacion: "Activa",
    precio: 127999,
    superficieConstruidaM2: 38,
    superficieUtilM2: 32,
    banos: 1,
    ascensor: true,
    estadoVivienda: "Buen estado",
    calefaccionTipo: "Individual",
    calefaccionCombustible: "Electrica",
    ciudad: "Salamanca",
    provincia: "Salamanca",
    barrio: "Prosperidad - Delicias",
    zonaTexto: "Prosperidad - Delicias, Salamanca",
    caracteristicasDestacadas:
      "Estudio en planta baja, Salon-cocina abierta, Cocina equipada con muebles, Bano completo con radiador toallero, Climatizacion individual por bomba frio-calor, Ascensor, Antiguedad 2025",
    descripcion:
      "Estudio en planta baja en el barrio de la Prosperidad, junto al edificio de la Junta de Castilla y Leon. Tiene 38 m2 construidos y 32 m2 utiles, con salon-cocina abierta, zona de descanso integrada y bano completo con radiador toallero. La vivienda incorpora climatizacion individual por bomba de frio-calor, ascensor y cocina equipada con muebles.",
    fuente: sourceLabel
  },
  {
    folder: "CASA_HERGUIJUELADELASIERRA",
    referencia: "EXP07758",
    titulo: "Casa rural en Herguijuela de la Sierra",
    tipoInmueble: "Chalet",
    operacion: "Venta",
    estadoPublicacion: "Activa",
    precio: 34990,
    superficieConstruidaM2: 180,
    superficieUtilM2: 165,
    habitaciones: 4,
    banos: 1,
    planta: 2,
    balcon: true,
    trastero: true,
    estadoVivienda: "A reformar",
    ciudad: "Herguijuela de la Sierra",
    provincia: "Salamanca",
    zonaTexto: "Parque natural de las Batuecas",
    caracteristicasDestacadas:
      "Casa rural, Dos plantas y sotano, Cocina equipada, Comedor amplio, Cuadra, Trasteros, Balcon, Vistas a la Sierra de Francia, Cercana a La Alberca",
    descripcion:
      "Casa rural en Herguijuela de la Sierra, cerca de La Alberca. La vivienda suma 180 m2 construidos y 165 m2 utiles distribuidos en dos plantas y sotano, con cuatro habitaciones, un bano, cocina equipada, comedor amplio, balcon, cuadra y varios espacios de trastero. Ofrece vistas a la Sierra de Francia y se presenta como una oportunidad para rehabilitar en un entorno natural.",
    fuente: sourceLabel,
    needsReview: true,
    reviewReason: "La carpeta fuente no incluye fotos visibles asociadas a esta ficha."
  },
  {
    folder: "CASA_HERVAS",
    referencia: "EXP08069",
    titulo: "Casa para reformar en el centro de Hervas",
    tipoInmueble: "Chalet",
    operacion: "Venta",
    estadoPublicacion: "Activa",
    precio: 97900,
    superficieConstruidaM2: 730,
    habitaciones: 6,
    banos: 2,
    planta: 3,
    balcon: true,
    jardin: true,
    estadoVivienda: "A reformar",
    ciudad: "Hervas",
    provincia: "Caceres",
    barrio: "Centro",
    zonaTexto: "Centro, Hervas",
    caracteristicasDestacadas:
      "Casa de gran formato, Dos casas en una, Tres plantas, Jardin, Balcon, A 50 metros de la plaza, Posibilidad de local comercial, Potencial para vivienda o casa rural",
    descripcion:
      "Casa de gran formato en el centro de Hervas, a unos 50 metros de la plaza. La propiedad se compone de dos casas en una, con 730 m2 construidos distribuidos en tres plantas, seis habitaciones, dos banos, jardin y balcon. Requiere reforma integral y ofrece margen para uso residencial, alquiler rural o incluso un local comercial en planta baja.",
    fuente: sourceLabel
  },
  {
    folder: "FINCA_TERRADILLOS",
    referencia: "EXP08629",
    titulo: "Finca frente al Hotel Don Fadrique",
    tipoInmueble: "Terreno",
    operacion: "Venta",
    estadoPublicacion: "Activa",
    precio: 146900,
    superficieConstruidaM2: 120,
    habitaciones: 3,
    banos: 2,
    jardin: true,
    estadoVivienda: "Desconocido",
    ciudad: "Terradillos",
    provincia: "Salamanca",
    zonaTexto: "Area de Terradillos - Alba de Tormes",
    caracteristicasDestacadas:
      "Finca rustica y urbanizable, Frente al Hotel Don Fadrique, 10 hectareas segun descripcion, 4 hectareas urbanizables, 6 hectareas rusticas, Tenada de 50 m2 con porche, Sondeo legalizado, Acometida de agua potable, Potencial residencial, agricola y turistico",
    descripcion:
      "Finca frente al Hotel Don Fadrique con potencial residencial, agricola y turistico. La ficha describe unas 10 hectareas en total, con 4 hectareas urbanizables y 6 hectareas rusticas, ademas de una tenada de 50 m2 con porche, sondeo legalizado y acometida de agua potable. La ubicacion y la mezcla de suelo permiten plantear distintos usos de inversion.",
    fuente: sourceLabel,
    needsReview: true,
    reviewReason: "La ficha indica 9 ha en caracteristicas y 10 ha en la descripcion; conviene validar la superficie total."
  },
  {
    folder: "LOCAL_CAMINODELASAGUAS",
    referencia: "EXP08810",
    titulo: "Local comercial cerca del centro de Salamanca",
    tipoInmueble: "Local",
    operacion: "Alquiler",
    estadoPublicacion: "Activa",
    precio: 300,
    superficieConstruidaM2: 42,
    banos: 1,
    trastero: true,
    estadoVivienda: "Buen estado",
    ciudad: "Salamanca",
    provincia: "Salamanca",
    barrio: "Prosperidad",
    zonaTexto: "Plaza de las Aguas, Salamanca",
    caracteristicasDestacadas:
      "Local comercial, Dos escaparates a dos calles, Alta visibilidad, Trastero, Aseo propio, Cercano al centro, Apto para comercio u oficina",
    descripcion:
      "Local comercial en alquiler en la Plaza de las Aguas, a unos 10 minutos del centro de Salamanca. Dispone de 42 m2 construidos, dos grandes escaparates orientados a calles distintas, aseo propio y un cuarto trastero. La configuracion resulta adecuada tanto para comercio como para despacho profesional o servicios de proximidad.",
    fuente: sourceLabel,
    needsReview: true,
    reviewReason: "La carpeta fuente no incluye fotos visibles asociadas a esta ficha."
  },
  {
    folder: "LOCAL_JACINTOS",
    referencia: "EXP08102",
    titulo: "Local versatil en Garrido Norte",
    tipoInmueble: "Local",
    operacion: "Venta",
    estadoPublicacion: "Activa",
    precio: 129000,
    superficieConstruidaM2: 137,
    banos: 2,
    garaje: true,
    estadoVivienda: "A reformar",
    ciudad: "Salamanca",
    provincia: "Salamanca",
    barrio: "Garrido Norte",
    zonaTexto: "Calle Los Tilos, Salamanca",
    caracteristicasDestacadas:
      "Local comercial, Almacen-garaje, Oficina reformada, Dos aseos, Espacio versatil, Actualmente alquilado hasta marzo de 2026, Rentabilidad inmediata",
    descripcion:
      "Local comercial de 137 m2 construidos en Garrido Norte, en la calle Los Tilos. Se organiza en dos zonas: un amplio almacen-garaje con aseo y una parte delantera acondicionada como oficina moderna y luminosa. La ficha indica que el inmueble permanece alquilado hasta marzo de 2026, lo que aporta rentabilidad inmediata.",
    fuente: sourceLabel
  },
  {
    folder: "TERRENO_CALVARRASA",
    referencia: "EXP08182",
    titulo: "Parcela urbana en Calvarrasa de Arriba",
    tipoInmueble: "Terreno",
    operacion: "Venta",
    estadoPublicacion: "Activa",
    precio: 14900,
    superficieConstruidaM2: 862,
    estadoVivienda: "Desconocido",
    ciudad: "Calvarrasa de Arriba",
    provincia: "Salamanca",
    zonaTexto: "Urbanizacion Santa Teresa / Los Zamoranos",
    caracteristicasDestacadas:
      "Terreno urbano, Parcela de 862 m2, Urbanizacion Los Zamoranos, A unos 11 minutos de Salamanca, Potencial para vivienda unifamiliar, Sin agua ni luz actualmente",
    descripcion:
      "Parcela urbana de 862 m2 en Calvarrasa de Arriba, dentro de una urbanizacion residencial situada a unos 11 minutos de Salamanca. La ficha la presenta como una oportunidad para construir vivienda unifamiliar o desarrollar un proyecto de inversion. Actualmente no dispone de suministros de agua ni luz.",
    fuente: sourceLabel
  }
];

function naturalSort(a, b) {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function existingMediaIds(row) {
  return String(row.wordpress_media_ids || "")
    .split(/[\s,;]+/)
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);
}

async function listImages(folder) {
  const photosPath = path.join(sourceRoot, folder, "FOTOS");

  try {
    const entries = await fs.readdir(photosPath, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && imageExtensions.has(path.extname(entry.name).toLowerCase()))
      .map((entry) => path.join(photosPath, entry.name))
      .sort(naturalSort);
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

function existingImageUrls(row) {
  return String(row.imagenes_urls || "")
    .split(/\r?\n/)
    .map((value) => value.trim())
    .filter(Boolean);
}

async function uploadMissingImages(row, files) {
  const mediaIds = existingMediaIds(row);
  const imageUrls = existingImageUrls(row);

  for (let index = mediaIds.length; index < files.length; index += 1) {
    const filePath = files[index];
    const extension = path.extname(filePath).toLowerCase();
    const uploaded = await uploadWordpressMedia(config, {
      buffer: await fs.readFile(filePath),
      filename: `${row.referencia || row.id}-${path.basename(filePath)}`,
      mimeType: mimeTypes.get(extension) || "application/octet-stream"
    });

    mediaIds.push(uploaded.id);
    if (uploaded.url) imageUrls.push(uploaded.url);

    row = await patchPropiedadRow(config, row.id, {
      wordpress_media_ids: mediaIds.join("\n"),
      imagenes_urls: imageUrls.join("\n"),
      multimedia_fotos_count: mediaIds.length,
      sync_wordpress: true
    });

    console.log(
      JSON.stringify({
        action: "uploaded",
        rowId: row.id,
        referencia: row.referencia,
        index: index + 1,
        total: files.length,
        mediaId: uploaded.id,
        file: path.basename(filePath)
      })
    );
  }

  return row;
}

async function syncProperty(existingRows, property) {
  const files = await listImages(property.folder);
  const existing = existingRows.find((row) => normalize(row.referencia) === normalize(property.referencia));
  const hasExistingMedia = existingMediaIds(existing || {}).length > 0;
  const input = {
    ...property,
    multimediaFotosCount: hasExistingMedia ? existing.multimedia_fotos_count : files.length,
    imagenesUrls: existing?.imagenes_urls || "",
    wordpressMediaIds: existing?.wordpress_media_ids || ""
  };

  let row = existing
    ? await updatePropiedadRow(config, existing.id, input)
    : await createPropiedadRow(config, input);

  if (files.length > existingMediaIds(row).length) {
    row = await uploadMissingImages(row, files);
  }

  try {
    const wordpressResult = await syncWordpressProperty(config, row);
    await updatePropiedadWordpressMetadata(config, row.id, {
      wordpressPostId: wordpressResult.id,
      wordpressUrl: wordpressResult.url,
      lastWordpressSync: new Date().toISOString(),
      wordpressSyncError: ""
    });

    console.log(
      JSON.stringify({
        action: existing ? "updated" : "created",
        rowId: row.id,
        referencia: property.referencia,
        folder: property.folder,
        imageCount: files.length,
        wordpressPostId: wordpressResult.id,
        wordpressUrl: wordpressResult.url
      })
    );
  } catch (error) {
    await updatePropiedadWordpressMetadata(config, row.id, {
      wordpressPostId: row.wordpress_post_id ?? null,
      wordpressUrl: row.wordpress_url || "",
      lastWordpressSync: row.last_wordpress_sync || null,
      wordpressSyncError: error.message
    });

    throw error;
  }
}

const existingRows = await fetchPropiedadesRows(config);

for (const property of properties) {
  await syncProperty(existingRows, property);
}
