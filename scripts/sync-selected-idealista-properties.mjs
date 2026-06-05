import { getConfig } from "../frontend/server/config.ts";
import { fetchPropiedadesRows } from "../frontend/server/sqlite.ts";
import { createPropertyWithWordpressSync, updatePropertyWithWordpressSync } from "../frontend/server/propertySync.ts";

const config = getConfig();

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function selectValue(value) {
  if (value && typeof value === "object") return value.value || "";
  return value || "";
}

function isSameProperty(row, property) {
  const rowUrl = normalize(row.url_publica || row.urlPublica);
  const propertyUrl = normalize(property.urlPublica);
  const rowReference = normalize(row.referencia);
  const propertyReference = normalize(property.referencia);
  const rowAddress = normalize(row.direccion || row.direccion);
  const propertyAddress = normalize(property.direccion);
  const rowCity = normalize(row.ciudad);
  const propertyCity = normalize(property.ciudad);
  const rowTitle = normalize(row.titulo);
  const propertyTitle = normalize(property.titulo);

  if (rowReference && propertyReference && rowReference === propertyReference) return true;
  if (rowUrl && propertyUrl && rowUrl === propertyUrl) return true;
  if (rowAddress && propertyAddress && rowCity === propertyCity && rowAddress === propertyAddress) return true;
  return Boolean(rowTitle && propertyTitle && rowCity === propertyCity && rowTitle === propertyTitle);
}

function propertyInput(property) {
  return {
    ...property,
    fuente: property.fuente || "Idealista",
    operacion: property.operacion || "Venta",
    estadoPublicacion: property.estadoPublicacion || "Activa",
    estadoVivienda: property.estadoVivienda || "Desconocido",
    calefaccionTipo: property.calefaccionTipo || "Desconocido",
    calefaccionCombustible: property.calefaccionCombustible || "Desconocido",
    certificadoEnergeticoEstado: property.certificadoEnergeticoEstado || "Desconocido"
  };
}

const properties = [
  {
    referencia: "IDEALISTA-110184654",
    titulo: "Edificio hotelero en Avenida las Termas, 47",
    tipoInmueble: "Otro",
    precio: 850000,
    precioM2: 955,
    superficieConstruidaM2: 890,
    direccion: "Avenida las Termas, 47",
    barrio: "",
    ciudad: "Banos de Montemayor",
    provincia: "Caceres",
    zonaTexto: "Banos, Area de las Hurdes-Ambroz, Caceres",
    caracteristicasDestacadas:
      "Edificio hotelero, Hostal-apartamentos turisticos, Activo turistico en pleno funcionamiento, Sin inquilino, Junto al Balneario de Banos de Montemayor, Avenida principal, Construido en 2006, 46 fotos",
    descripcion:
      "Excelente oportunidad de inversion en un activo turistico en pleno funcionamiento. Hostal-apartamentos turisticos de 890 m2 ubicado en la Avenida principal de Banos de Montemayor, junto al Balneario, uno de los destinos mas reconocidos de la region. El inmueble, construido en 2006, se anuncia como edificio hotelero sin inquilino. Datos capturados desde Idealista/eXp Realty Espana.",
    urlPublica: "https://www.idealista.com/inmueble/110184654/",
    fuente: "Idealista / eXp Realty Espana",
    multimediaFotosCount: 46,
    needsReview: true,
    reviewReason:
      "La ficha individual de Idealista no devolvio contenido completo desde el navegador; se cargo toda la informacion disponible en listados indexados."
  },
  {
    referencia: "IDEALISTA-110163183",
    titulo: "Edificio en Calle Sotelo, 1",
    tipoInmueble: "Otro",
    precio: 749900,
    precioM2: 732,
    superficieConstruidaM2: 1025,
    direccion: "Calle Sotelo, 1",
    barrio: "La Lana",
    ciudad: "Zamora",
    provincia: "Zamora",
    zonaTexto: "La Lana, Zamora",
    estadoVivienda: "A reformar",
    garaje: false,
    caracteristicasDestacadas:
      "Edificio en esquina, Inversion, Centro de Zamora, Calle Sotelo esquina con San Torcuato, Maxima visibilidad, Paso peatonal, 340 m2 aproximados de parcela, 3 locales comerciales, 2 locales alquilados, 1 local disponible, Plantas residenciales, Bajo cubierta con trasteros, Ingresos desde el primer dia, Estrategia comercial y residencial, Sin inquilino segun ficha, 3 plantas, 16 fotos, Visita guiada virtual",
    descripcion:
      "Edificio completo en esquina para inversor en Calle Sotelo, La Lana, Zamora. Activo en pleno centro, esquina con San Torcuato, con maxima visibilidad, paso peatonal y entorno con actividad comercial y residencial. Cuenta con aproximadamente 340 m2 de parcela y 1.025 m2 construidos. Planta baja con 3 locales comerciales, dos actualmente alquilados y uno disponible para nueva explotacion o arrendamiento. Plantas residenciales con configuracion adecuada para proyecto de puesta en valor y viviendas con buena presencia exterior. Bajo cubierta destinado actualmente a trasteros, con recorrido para un planteamiento mas eficiente. Producto escaso para estrategia mixta comercial y residencial.",
    urlPublica: "https://www.idealista.com/inmueble/110163183/",
    fuente: "Idealista / Jose Antonio Yugueros / eXp Realty Espana",
    fechaActualizacionPortal: "2026-04-09",
    multimediaFotosCount: 16,
    tieneTourVirtual: true,
    certificadoEnergeticoEstado: "Disponible"
  },
  {
    referencia: "IDEALISTA-108038320",
    titulo: "Casa o chalet independiente en Urbanizacion Calzada Vieja",
    tipoInmueble: "Chalet",
    precio: 377000,
    precioM2: 857,
    superficieConstruidaM2: 440,
    habitaciones: 5,
    banos: 3,
    direccion: "Urbanizacion Calzada Vieja",
    barrio: "",
    ciudad: "Calvarrasa de Arriba",
    provincia: "Salamanca",
    zonaTexto: "Area Metropolitana, Salamanca",
    exterior: true,
    garaje: true,
    garajeIncluidoPrecio: true,
    trastero: true,
    terraza: true,
    balcon: true,
    jardin: true,
    estadoVivienda: "Buen estado",
    orientacion: "Este, oeste",
    calefaccionTipo: "Central",
    calefaccionCombustible: "Gasoil",
    caracteristicasDestacadas:
      "Chalet independiente, Parcela de 1.057 m2, Porche de 76 m2, Terraza de 36 m2, Piscina, Jardin, Buhardilla, Cocina independiente equipada, Garaje para varios vehiculos, Solar fotovoltaica con baterias, Depositos independientes de 6.000 litros de agua, Autosuficiencia energetica, Vistas al campo de Arapiles, Construido en 2011, 67 fotos, Planos, Video, Visita guiada virtual, Cerca de Salamanca, Supermercados cercanos, Colegios cercanos, Transporte publico cercano",
    descripcion:
      "Chalet independiente en la urbanizacion Calzada Vieja, Calvarrasa de Arriba. Vivienda de 440 m2 construidos sobre amplia parcela de 1.057 m2. Distribuida principalmente en una sola planta, con buhardilla que ofrece espacio extra para gimnasio, zona de juegos o habitacion adicional. Dispone de cinco dormitorios amplios, tres banos, cocina independiente amplia y equipada, parcela ajardinada con piscina, porche de 76 m2 y terraza de 36 m2 con vistas al campo de Arapiles. Garaje amplio con capacidad para varios vehiculos. Sistema solar fotovoltaico con baterias y depositos independientes de 6.000 litros de agua, que aportan autosuficiencia energetica. Ubicada a unos 15 minutos de Salamanca, en entorno residencial tranquilo con buenos accesos y servicios proximos.",
    urlPublica: "https://www.idealista.com/inmueble/108038320/",
    fuente: "Idealista / Jose Antonio Yugueros / eXp Realty Espana",
    fechaActualizacionPortal: "2026-02-03",
    multimediaFotosCount: 67,
    tienePlano: true,
    tieneVideo: true,
    tieneTourVirtual: true,
    certificadoEnergeticoEstado: "Disponible"
  },
  {
    referencia: "EXP13960",
    titulo: "Casa o chalet independiente en Calle Larga, 1",
    tipoInmueble: "Chalet",
    precio: 148000,
    precioM2: 320,
    superficieConstruidaM2: 463,
    habitaciones: 8,
    banos: 2,
    direccion: "Calle Larga, 1",
    barrio: "",
    ciudad: "Buenamadre",
    provincia: "Salamanca",
    zonaTexto: "Campo Charro, Salamanca",
    estadoVivienda: "Desconocido",
    caracteristicasDestacadas:
      "Casa de pueblo, Casa o chalet independiente, Campo Charro, Rebajada de 150.000 euros a 148.000 euros, Gran potencial como vivienda familiar, Segunda residencia, Proyecto de inversion turistica, Centro de dia, Residencia asistida, Parcela de 497 m2, 16 fotos",
    descripcion:
      "Se vende amplia casa de pueblo en Buenamadre, en pleno Campo Charro (Salamanca), una propiedad con gran potencial tanto como vivienda familiar o segunda residencia para disfrutar de la tranquilidad del entorno rural, como para proyecto de inversion turistica, centro de dia o residencia asistida. La vivienda cuenta con 420 m2 construidos sobre una parcela de 497 m2, lo que ofrece grandes espacios y multiples posibilidades de uso y distribucion. Datos actualizados desde la ficha de Idealista con referencia EXP13960.",
    urlPublica: "https://www.idealista.com/inmueble/111193019/",
    fuente: "Idealista / Jose Antonio Yugueros / eXp Realty Espana",
    multimediaFotosCount: 16,
    needsReview: false,
    reviewReason: ""
  },
  {
    referencia: "IDEALISTA-109871432",
    titulo: "Terreno en venta en Calle Pluton, 38",
    tipoInmueble: "Terreno",
    precio: 146900,
    precioM2: 202,
    superficieConstruidaM2: 728,
    direccion: "Calle Pluton, 38",
    barrio: "Urb. Albahonda IV",
    ciudad: "Carbajosa de la Sagrada",
    provincia: "Salamanca",
    zonaTexto: "Area Metropolitana, Salamanca",
    exterior: true,
    jardin: true,
    calefaccionCombustible: "Gas natural",
    certificadoEnergeticoEstado: "Exento",
    caracteristicasDestacadas:
      "Suelo urbano consolidado, Solar urbano, Superficie total 728 m2, Superficie edificable 291 m2, Calificado para residencial unifamiliar, Ideal para chalet independiente, Jardin, Piscina, Garaje, Amplias terrazas, Acometidas a pie de finca, Agua, Electricidad, Saneamiento, Gas natural, Calles urbanizadas, Aceras, Alumbrado publico, Estudio geotecnico, Estudio topografico, Urbanizacion Albahonda IV, Asociacion de vecinos, Piscina comunitaria, Chiringuito, 24 fotos, 3 planos, Visita guiada virtual",
    descripcion:
      "Parcela urbana en Calle Pluton, 38, Urbanizacion Albahonda IV, Carbajosa de la Sagrada. Suelo urbano consolidado en zona residencial de chalets, tranquila y cuidada, con buena conexion con Salamanca y servicios proximos como supermercados, colegios, instalaciones deportivas y transporte. Cuenta con 728 m2 de parcela y 291 m2 edificables, pensada para autopromocion de chalet independiente con jardin, piscina, garaje y terrazas. Dispone de acometidas a pie de finca: agua, electricidad, saneamiento y gas natural, ademas de calles urbanizadas con aceras y alumbrado publico. Incluye estudio geotecnico y topografico. El precio no incluye impuestos ni gastos de compraventa.",
    urlPublica: "https://www.idealista.com/inmueble/109871432/",
    fuente: "Idealista / Jose Antonio Yugueros / eXp Realty Espana",
    fechaActualizacionPortal: "2026-04-30",
    multimediaFotosCount: 24,
    tienePlano: true,
    tieneTourVirtual: true
  }
].map(propertyInput);

const rows = await fetchPropiedadesRows(config);

for (const property of properties) {
  const existing = rows.find((row) => isSameProperty(row, property));
  const action = existing ? "update" : "create";
  const input = existing
    ? {
        ...property,
        wordpressMediaIds: existing.wordpress_media_ids || "",
        imagenesUrls: existing.imagenes_urls || "",
        multimediaFotosCount: existing.wordpress_media_ids ? existing.multimedia_fotos_count : property.multimediaFotosCount
      }
    : property;

  try {
    const result = existing
      ? await updatePropertyWithWordpressSync(config, existing.id, input)
      : await createPropertyWithWordpressSync(config, input);

    console.log(JSON.stringify({
      action,
      rowId: result.id,
      existingRowId: existing?.id || null,
      referencia: property.referencia,
      titulo: property.titulo,
      previousWordpressPostId: existing?.wordpress_post_id || existing?.wordpressPostId || null,
      previousWordpressStatus: existing ? selectValue(existing.estado_publicacion) : null
    }));
  } catch (error) {
    console.error(JSON.stringify({
      action,
      existingRowId: existing?.id || null,
      referencia: property.referencia,
      titulo: property.titulo,
      error: error.message,
      details: error.details || null
    }));
    process.exitCode = 1;
  }
}
