import { ChevronLeft, ChevronRight, ImagePlus, RotateCcw, Save, Star, Trash2, WandSparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { uploadWordpressMedia } from "../services/dashboardApi.js";

export const EMPTY_PROPERTY_FORM = {
  referencia: "",
  titulo: "",
  operacion: "Venta",
  tipoTransaccionId: "10",
  tipoTransaccionNombre: "En Venta",
  tipoTransaccionSlug: "en-venta",
  tipoInmueble: "Piso",
  estadoPublicacion: "Activa",
  precio: "",
  precioM2: "",
  superficieConstruidaM2: "",
  superficieUtilM2: "",
  habitaciones: "",
  banos: "",
  planta: "",
  direccion: "",
  barrio: "",
  ciudad: "",
  provincia: "Salamanca",
  zonaTexto: "",
  exterior: false,
  ascensor: false,
  garaje: false,
  garajeIncluidoPrecio: false,
  trastero: false,
  terraza: false,
  balcon: false,
  jardin: false,
  amueblado: false,
  armariosEmpotrados: false,
  patio: false,
  estadoVivienda: "Desconocido",
  orientacion: "",
  calefaccionTipo: "Desconocido",
  calefaccionCombustible: "Desconocido",
  gastosComunidadMes: "",
  certificadoEnergeticoEstado: "Desconocido",
  caracteristicasDestacadas: "",
  descripcion: "",
  urlPublica: "",
  fuente: "Dashboard manual",
  fechaActualizacionPortal: "",
  multimediaFotosCount: "",
  imagenesUrls: "",
  wordpressMediaIds: "",
  tienePlano: false,
  tieneVideo: false,
  tieneTourVirtual: false,
  needsReview: false,
  reviewReason: ""
};

const TRANSACTION_TYPES = [
  { id: "10", name: "En Venta", slug: "en-venta", operacion: "Venta" },
  { id: "11", name: "En Alquiler", slug: "en-alquiler", operacion: "Alquiler" },
  { id: "12", name: "Alquiler / Posibilidad de Venta", slug: "alquiler-posibilidad-de-venta", operacion: "Alquiler / Posibilidad de Venta" },
  { id: "16", name: "TERRENO", slug: "terreno", operacion: "TERRENO" }
];
const PROPERTY_TYPES = ["Piso", "Chalet", "Local", "Terreno", "Garaje", "Otro", "Sin tipo"];
const PUBLICATION_STATES = ["Activa", "Reservada", "Vendida", "Alquilada", "Borrador"];
const HOME_STATES = ["Obra nueva", "Buen estado", "A reformar", "Desconocido"];
const HEATING_TYPES = ["Individual", "Central", "Sin calefaccion", "Desconocido"];
const HEATING_FUELS = ["Gas natural", "Gasoil", "Electrica", "Aerotermia", "Desconocido"];
const ENERGY_STATES = ["Pendiente", "Disponible", "Exento", "Desconocido"];

const FEATURE_FIELDS = [
  ["exterior", "Exterior"],
  ["ascensor", "Ascensor"],
  ["garaje", "Garaje"],
  ["garajeIncluidoPrecio", "Garaje incluido"],
  ["trastero", "Trastero"],
  ["terraza", "Terraza"],
  ["balcon", "Balcon"],
  ["jardin", "Jardin"],
  ["amueblado", "Amueblado"],
  ["armariosEmpotrados", "Armarios"],
  ["patio", "Patio"],
  ["tienePlano", "Plano"],
  ["tieneVideo", "Video"],
  ["tieneTourVirtual", "Tour virtual"],
  ["needsReview", "Revisar"]
];

function normalizeNumber(value) {
  return value === 0 || value ? String(value) : "";
}

function findTransactionType(value) {
  const id = String(value || "");
  return TRANSACTION_TYPES.find((item) => item.id === id) || null;
}

function findTransactionTypeForProperty(property) {
  const byId = findTransactionType(property?.tipoTransaccionId ?? property?.tipo_transaccion_id);
  if (byId) return byId;

  const operation = String(property?.operacion || "").trim();
  return TRANSACTION_TYPES.find((item) => item.operacion === operation || item.name === operation) || TRANSACTION_TYPES[0];
}

function buildInitialForm(property) {
  if (!property) return EMPTY_PROPERTY_FORM;
  const transactionType = findTransactionTypeForProperty(property);

  return {
    ...EMPTY_PROPERTY_FORM,
    ...property,
    operacion: transactionType.operacion,
    tipoTransaccionId: transactionType.id,
    tipoTransaccionNombre: transactionType.name,
    tipoTransaccionSlug: transactionType.slug,
    precio: normalizeNumber(property.precio),
    precioM2: normalizeNumber(property.precioM2),
    superficieConstruidaM2: normalizeNumber(property.superficieConstruidaM2),
    superficieUtilM2: normalizeNumber(property.superficieUtilM2),
    habitaciones: normalizeNumber(property.habitaciones),
    banos: normalizeNumber(property.banos),
    planta: normalizeNumber(property.planta),
    gastosComunidadMes: normalizeNumber(property.gastosComunidadMes),
    multimediaFotosCount: normalizeNumber(property.multimediaFotosCount),
    fechaActualizacionPortal: String(property.fechaActualizacionPortal || "").slice(0, 10)
  };
}

function TextInput({ label, required, children }) {
  return (
    <label className="grid gap-1 text-sm font-semibold text-ink">
      <span>
        {label}
        {required ? <span className="text-copper"> *</span> : null}
      </span>
      {children}
    </label>
  );
}

const inputClass = "h-10 w-full min-w-0 rounded-md border border-ink/15 bg-field px-3 text-sm font-normal outline-none transition focus:border-moss focus:bg-white";
const textareaClass = "min-h-24 w-full min-w-0 rounded-md border border-ink/15 bg-field px-3 py-2 text-sm font-normal outline-none transition focus:border-moss focus:bg-white";

function buildAutofillForm(current) {
  const timestamp = new Date().toISOString().replace(/\D/g, "").slice(0, 12);
  const precio = current.precio || "215000";
  const superficieConstruida = current.superficieConstruidaM2 || "95";

  return {
    ...current,
    referencia: current.referencia || `AUTO-${timestamp}`,
    titulo: current.titulo || "Piso en venta en Salamanca",
    operacion: current.operacion || "Venta",
    tipoTransaccionId: current.tipoTransaccionId || "10",
    tipoTransaccionNombre: current.tipoTransaccionNombre || "En Venta",
    tipoTransaccionSlug: current.tipoTransaccionSlug || "en-venta",
    tipoInmueble: current.tipoInmueble || "Piso",
    estadoPublicacion: current.estadoPublicacion || "Borrador",
    precio,
    precioM2: current.precioM2 || (superficieConstruida ? String(Math.round(Number(precio) / Number(superficieConstruida))) : ""),
    superficieConstruidaM2: superficieConstruida,
    superficieUtilM2: current.superficieUtilM2 || "85",
    habitaciones: current.habitaciones || "3",
    banos: current.banos || "2",
    planta: current.planta || "2",
    direccion: current.direccion || "Calle de prueba, 1",
    barrio: current.barrio || "Centro",
    ciudad: current.ciudad || "Salamanca",
    provincia: current.provincia || "Salamanca",
    zonaTexto: current.zonaTexto || "Centro, Salamanca",
    exterior: true,
    ascensor: true,
    terraza: true,
    amueblado: current.amueblado,
    armariosEmpotrados: true,
    estadoVivienda: current.estadoVivienda === "Desconocido" ? "Buen estado" : current.estadoVivienda,
    calefaccionTipo: current.calefaccionTipo === "Desconocido" ? "Individual" : current.calefaccionTipo,
    calefaccionCombustible: current.calefaccionCombustible === "Desconocido" ? "Gas natural" : current.calefaccionCombustible,
    certificadoEnergeticoEstado: current.certificadoEnergeticoEstado === "Desconocido" ? "Pendiente" : current.certificadoEnergeticoEstado,
    caracteristicasDestacadas: current.caracteristicasDestacadas || "Cocina equipada, Suelo de madera, Zona tranquila, Cerca de colegios, Transporte publico cercano",
    descripcion:
      current.descripcion ||
      "Vivienda luminosa en Salamanca con buena distribucion, servicios cercanos y caracteristicas listas para publicar como borrador desde el CRM.",
    fuente: current.fuente || "Dashboard manual",
    multimediaFotosCount: current.multimediaFotosCount || countImageUrls(current.imagenesUrls) || ""
  };
}

function countImageUrls(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean).length;
}

function splitLines(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitMediaIds(value) {
  return String(value || "")
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildImageItems(source) {
  const urls = splitLines(source?.imagenesUrls ?? source?.imagenes_urls);
  const mediaIds = splitMediaIds(source?.wordpressMediaIds ?? source?.wordpress_media_ids);
  const length = Math.max(urls.length, mediaIds.length);

  return Array.from({ length }, (_item, index) => ({
    mediaId: mediaIds[index] || "",
    url: urls[index] || ""
  })).filter((item) => item.mediaId || item.url);
}

function serializeImageItems(items) {
  const cleanItems = (items || []).filter((item) => item?.mediaId || item?.url);

  return {
    imagenesUrls: cleanItems.map((item) => item.url).filter(Boolean).join("\n"),
    wordpressMediaIds: cleanItems.map((item) => item.mediaId).filter(Boolean).join("\n"),
    multimediaFotosCount: cleanItems.length ? String(cleanItems.length) : ""
  };
}

export default function PropertyFormModal({ open, mode, property, saving, onClose, onSubmit }) {
  const [form, setForm] = useState(EMPTY_PROPERTY_FORM);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [imageUploadProgress, setImageUploadProgress] = useState("");
  const [imageUploadError, setImageUploadError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(buildInitialForm(property));
      setImageUploadError("");
      setImageUploadProgress("");
      setUploadingImages(false);
    }
  }, [open, property]);

  if (!open) return null;

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateTransactionType(value) {
    const transactionType = findTransactionType(value) || TRANSACTION_TYPES[0];
    setForm((current) => ({
      ...current,
      operacion: transactionType.operacion,
      tipoTransaccionId: transactionType.id,
      tipoTransaccionNombre: transactionType.name,
      tipoTransaccionSlug: transactionType.slug
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit({ ...form, syncWordpress: true });
  }

  async function handleImageUpload(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    setUploadingImages(true);
    setImageUploadError("");
    setImageUploadProgress(`0/${files.length}`);

    try {
      const uploadedItems = [];
      const errors = [];

      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];

        try {
          const uploaded = await uploadWordpressMedia(file);
          uploadedItems.push({
            mediaId: uploaded.id ? String(uploaded.id) : "",
            url: uploaded.url || ""
          });
        } catch (error) {
          errors.push(`${file.name || "Imagen"}: ${error.message}`);
        } finally {
          setImageUploadProgress(`${index + 1}/${files.length}`);
        }
      }

      if (uploadedItems.length) {
        setForm((current) => ({
          ...current,
          ...serializeImageItems([...buildImageItems(current), ...uploadedItems])
        }));
      }

      if (errors.length) {
        setImageUploadError(errors.join("\n"));
      }
    } finally {
      setUploadingImages(false);
      setImageUploadProgress("");
      event.target.value = "";
    }
  }

  function updateImageItems(updater) {
    setForm((current) => {
      const currentItems = buildImageItems(current);
      const nextItems = typeof updater === "function" ? updater(currentItems) : updater;
      return {
        ...current,
        ...serializeImageItems(nextItems)
      };
    });
  }

  function setPrimaryImage(index) {
    updateImageItems((items) => {
      if (index <= 0 || index >= items.length) return items;
      const nextItems = [...items];
      const [selected] = nextItems.splice(index, 1);
      return [selected, ...nextItems];
    });
  }

  function moveImage(index, direction) {
    updateImageItems((items) => {
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || index >= items.length || targetIndex >= items.length) return items;
      const nextItems = [...items];
      [nextItems[index], nextItems[targetIndex]] = [nextItems[targetIndex], nextItems[index]];
      return nextItems;
    });
  }

  function removeImage(index) {
    updateImageItems((items) => items.filter((_item, itemIndex) => itemIndex !== index));
  }

  const imageItems = buildImageItems(form);
  const primaryImageUrl = imageItems[0]?.url || "";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-x-hidden bg-ink/45 px-3 py-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="property-modal-title">
      <div className="max-h-[92vh] w-[min(1120px,calc(100vw-24px))] overflow-hidden rounded-lg border border-ink/10 bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-ink/10 px-5 py-4">
          <div>
            <h2 id="property-modal-title" className="font-display text-2xl font-semibold text-ink">
              {mode === "edit" ? "Actualizar propiedad" : "Anadir propiedad"}
            </h2>
            <p className="mt-1 text-sm text-ink/55">Los campos marcados con * son necesarios para publicar una ficha usable.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setForm((current) => buildAutofillForm(current))} className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-ink/15 px-3 text-sm font-semibold text-ink transition hover:bg-field">
              <WandSparkles className="h-4 w-4" aria-hidden="true" />
              Autollenar
            </button>
            <button type="button" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-ink/15 text-ink transition hover:bg-field" aria-label="Cerrar">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <form className="max-h-[calc(92vh-76px)] overflow-y-auto overflow-x-hidden px-5 py-5" onSubmit={handleSubmit}>
          <section className="grid min-w-0 gap-4">
            <div>
              <h3 className="font-display text-lg font-semibold">Datos comerciales</h3>
              <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                <TextInput label="Referencia" required>
                  <input required value={form.referencia} onChange={(event) => updateField("referencia", event.target.value)} className={inputClass} placeholder="EXP12036/8930" />
                </TextInput>
                <TextInput label="Tipo transaccion" required>
                  <select required value={form.tipoTransaccionId} onChange={(event) => updateTransactionType(event.target.value)} className={inputClass}>
                    {TRANSACTION_TYPES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </TextInput>
                <TextInput label="Tipo" required>
                  <select required value={form.tipoInmueble} onChange={(event) => updateField("tipoInmueble", event.target.value)} className={inputClass}>
                    {PROPERTY_TYPES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </TextInput>
                <TextInput label="Estado" required>
                  <select required value={form.estadoPublicacion} onChange={(event) => updateField("estadoPublicacion", event.target.value)} className={inputClass}>
                    {PUBLICATION_STATES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </TextInput>
              </div>
            <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_180px]">
                <TextInput label="Titulo" required>
                  <input required value={form.titulo} onChange={(event) => updateField("titulo", event.target.value)} className={inputClass} placeholder="Piso en venta en..." />
                </TextInput>
                <TextInput label="Precio" required>
                  <input required type="number" min="1" value={form.precio} onChange={(event) => updateField("precio", event.target.value)} className={inputClass} placeholder="215000" />
                </TextInput>
                <TextInput label="Precio m2">
                  <input type="number" min="0" value={form.precioM2} onChange={(event) => updateField("precioM2", event.target.value)} className={inputClass} placeholder="Auto" />
                </TextInput>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="font-display text-lg font-semibold">Ubicacion</h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <TextInput label="Ciudad" required>
                    <input required value={form.ciudad} onChange={(event) => updateField("ciudad", event.target.value)} className={inputClass} placeholder="Salamanca" />
                  </TextInput>
                  <TextInput label="Provincia">
                    <input value={form.provincia} onChange={(event) => updateField("provincia", event.target.value)} className={inputClass} placeholder="Salamanca" />
                  </TextInput>
                  <TextInput label="Direccion">
                    <input value={form.direccion} onChange={(event) => updateField("direccion", event.target.value)} className={inputClass} placeholder="Calle, plaza..." />
                  </TextInput>
                  <TextInput label="Barrio">
                    <input value={form.barrio} onChange={(event) => updateField("barrio", event.target.value)} className={inputClass} placeholder="Centro, Barrio Blanco..." />
                  </TextInput>
                </div>
                <TextInput label="Zona" required={false}>
                  <input value={form.zonaTexto} onChange={(event) => updateField("zonaTexto", event.target.value)} className={`${inputClass} mt-3`} placeholder="Zona comercial o referencia interna" />
                </TextInput>
              </div>

              <div>
                <h3 className="font-display text-lg font-semibold">Metricas</h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <TextInput label="Construidos m2">
                    <input type="number" min="0" value={form.superficieConstruidaM2} onChange={(event) => updateField("superficieConstruidaM2", event.target.value)} className={inputClass} />
                  </TextInput>
                  <TextInput label="Utiles m2">
                    <input type="number" min="0" value={form.superficieUtilM2} onChange={(event) => updateField("superficieUtilM2", event.target.value)} className={inputClass} />
                  </TextInput>
                  <TextInput label="Habitaciones">
                    <input type="number" min="0" value={form.habitaciones} onChange={(event) => updateField("habitaciones", event.target.value)} className={inputClass} />
                  </TextInput>
                  <TextInput label="Banos">
                    <input type="number" min="0" value={form.banos} onChange={(event) => updateField("banos", event.target.value)} className={inputClass} />
                  </TextInput>
                  <TextInput label="Planta">
                    <input type="number" value={form.planta} onChange={(event) => updateField("planta", event.target.value)} className={inputClass} />
                  </TextInput>
                  <TextInput label="Gastos comunidad">
                    <input type="number" min="0" step="0.01" value={form.gastosComunidadMes} onChange={(event) => updateField("gastosComunidadMes", event.target.value)} className={inputClass} />
                  </TextInput>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-display text-lg font-semibold">Caracteristicas</h3>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {FEATURE_FIELDS.map(([field, label]) => (
                  <label key={field} className="flex h-10 items-center gap-2 rounded-md border border-ink/10 bg-field px-3 text-sm font-semibold text-ink">
                    <input type="checkbox" checked={Boolean(form[field])} onChange={(event) => updateField(field, event.target.checked)} className="h-4 w-4 accent-moss" />
                    {label}
                  </label>
                ))}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <TextInput label="Estado vivienda">
                  <select value={form.estadoVivienda} onChange={(event) => updateField("estadoVivienda", event.target.value)} className={inputClass}>
                    {HOME_STATES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </TextInput>
                <TextInput label="Calefaccion">
                  <select value={form.calefaccionTipo} onChange={(event) => updateField("calefaccionTipo", event.target.value)} className={inputClass}>
                    {HEATING_TYPES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </TextInput>
                <TextInput label="Combustible">
                  <select value={form.calefaccionCombustible} onChange={(event) => updateField("calefaccionCombustible", event.target.value)} className={inputClass}>
                    {HEATING_FUELS.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </TextInput>
                <TextInput label="Certificado">
                  <select value={form.certificadoEnergeticoEstado} onChange={(event) => updateField("certificadoEnergeticoEstado", event.target.value)} className={inputClass}>
                    {ENERGY_STATES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </TextInput>
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <TextInput label="Caracteristicas destacadas">
                <textarea value={form.caracteristicasDestacadas} onChange={(event) => updateField("caracteristicasDestacadas", event.target.value)} className={textareaClass} placeholder="Cocina equipada, zona tranquila, transporte cercano..." />
              </TextInput>
              <TextInput label="Descripcion">
                <textarea value={form.descripcion} onChange={(event) => updateField("descripcion", event.target.value)} className={textareaClass} placeholder="Descripcion comercial de la propiedad" />
              </TextInput>
            </div>

            <div>
              <h3 className="font-display text-lg font-semibold">Imagenes para WordPress</h3>
              <div className="mt-3 grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
                <label className="group grid aspect-square w-full max-w-56 cursor-pointer place-items-center overflow-hidden rounded-md border border-dashed border-ink/20 bg-field text-center text-sm font-semibold text-ink/60 transition hover:border-moss hover:bg-white">
                  {primaryImageUrl ? (
                    <span className="relative h-full w-full">
                      <img src={primaryImageUrl} alt="Preview de la imagen principal de la propiedad" className="h-full w-full object-cover" />
                      <span className="absolute inset-0 flex items-center justify-center bg-ink/55 px-3 text-white opacity-0 transition group-hover:opacity-100">
                        Anadir fotos
                      </span>
                    </span>
                  ) : (
                    <span className="flex flex-col items-center justify-center gap-2 px-3">
                      <ImagePlus className="h-6 w-6 text-moss" aria-hidden="true" />
                      {uploadingImages ? `Subiendo imagenes ${imageUploadProgress}` : "Seleccionar fotos"}
                    </span>
                  )}
                  <input aria-label="Seleccionar fotos de la propiedad" type="file" accept="image/*" multiple disabled={uploadingImages} onChange={handleImageUpload} className="sr-only" />
                </label>

                <div className="min-w-0">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-ink">{imageItems.length ? `${imageItems.length} fotos` : "Sin fotos"}</p>
                      <p className="text-xs font-normal text-ink/55">La primera imagen se usara como destacada en WordPress.</p>
                    </div>
                    <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink transition hover:bg-field">
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      {uploadingImages ? `Subiendo ${imageUploadProgress}` : "Subir fotos"}
                      <input aria-label="Subir fotos" type="file" accept="image/*" multiple disabled={uploadingImages} onChange={handleImageUpload} className="sr-only" />
                    </label>
                  </div>

                  {imageUploadError ? <pre className="mt-2 whitespace-pre-wrap text-xs font-semibold text-copper">{imageUploadError}</pre> : null}

                  {imageItems.length ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {imageItems.map((item, index) => (
                        <article key={`${item.mediaId || item.url}-${index}`} className="overflow-hidden rounded-md border border-ink/10 bg-field">
                          <div className="aspect-[4/3] bg-white">
                            {item.url ? (
                              <img src={item.url} alt={`Imagen ${index + 1} de la propiedad`} className="h-full w-full object-cover" />
                            ) : (
                              <div className="grid h-full w-full place-items-center px-3 text-center text-xs font-semibold text-ink/45">
                                Imagen sin URL
                              </div>
                            )}
                          </div>
                          <div className="grid gap-2 p-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold ${index === 0 ? "bg-moss/10 text-moss" : "bg-white text-ink/60"}`}>
                                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                                {index === 0 ? "Principal" : `Imagen ${index + 1}`}
                              </span>
                              {item.mediaId ? <span className="truncate text-xs font-normal text-ink/45">ID {item.mediaId}</span> : null}
                            </div>
                            <div className="grid grid-cols-4 gap-1">
                              <button
                                type="button"
                                onClick={() => setPrimaryImage(index)}
                                disabled={index === 0 || uploadingImages}
                                className="inline-flex h-8 items-center justify-center rounded-md border border-ink/15 bg-white text-ink transition hover:bg-ink hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                                title="Usar como principal"
                                aria-label={`Usar imagen ${index + 1} como principal`}
                              >
                                <Star className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveImage(index, -1)}
                                disabled={index === 0 || uploadingImages}
                                className="inline-flex h-8 items-center justify-center rounded-md border border-ink/15 bg-white text-ink transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-40"
                                title="Mover a la izquierda"
                                aria-label={`Mover imagen ${index + 1} a la izquierda`}
                              >
                                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveImage(index, 1)}
                                disabled={index === imageItems.length - 1 || uploadingImages}
                                className="inline-flex h-8 items-center justify-center rounded-md border border-ink/15 bg-white text-ink transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-40"
                                title="Mover a la derecha"
                                aria-label={`Mover imagen ${index + 1} a la derecha`}
                              >
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeImage(index)}
                                disabled={uploadingImages}
                                className="inline-flex h-8 items-center justify-center rounded-md border border-copper/30 bg-white text-copper transition hover:bg-copper hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                                title="Quitar imagen"
                                aria-label={`Eliminar imagen ${index + 1}`}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <input type="hidden" value={form.urlPublica} readOnly />
            <input type="hidden" value={form.fuente} readOnly />
            <input type="hidden" value={form.fechaActualizacionPortal} readOnly />
            <input type="hidden" value={form.multimediaFotosCount} readOnly />
            <input type="hidden" value={form.imagenesUrls} readOnly />
            <input type="hidden" value={form.wordpressMediaIds} readOnly />

            {form.needsReview ? (
              <TextInput label="Motivo de revision">
                <textarea value={form.reviewReason} onChange={(event) => updateField("reviewReason", event.target.value)} className={textareaClass} placeholder="Datos incompletos, precio pendiente, revisar direccion..." />
              </TextInput>
            ) : null}
          </section>

          <footer className="sticky bottom-0 -mx-5 mt-5 flex flex-col gap-2 border-t border-ink/10 bg-white px-5 py-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setForm(buildInitialForm(property))} className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink transition hover:bg-field">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Restaurar
            </button>
            <button type="submit" disabled={saving || uploadingImages} className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-moss px-3 text-sm font-semibold text-white transition hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60">
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? "Guardando" : uploadingImages ? "Subiendo imagenes" : mode === "edit" ? "Guardar cambios" : "Guardar propiedad"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
