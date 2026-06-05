import { RotateCcw, Save, X } from "lucide-react";
import { useEffect, useState } from "react";

const INITIAL_FORM = {
  nombreCompleto: "",
  telefono: "",
  email: "",
  categoria: "Desconocido",
  tipoInmueble: "Sin tipo",
  rolDetectado: "Lead",
  fuente: "",
  zona: "",
  notas: ""
};

const CATEGORIES = ["Comprador", "Vendedor", "Alquiler", "Otros", "Desconocido"];
const PROPERTY_TYPES = ["Piso", "Chalet", "Local", "Terreno", "Otro", "Sin tipo"];
const ROLES = ["Lead", "Interesado", "Propietario", "Cliente", "Inmobiliaria", "Otro"];

const inputClass = "h-10 w-full min-w-0 rounded-md border border-ink/15 bg-field px-3 text-sm font-normal outline-none transition focus:border-moss focus:bg-white";
const textareaClass = "min-h-24 w-full min-w-0 rounded-md border border-ink/15 bg-field px-3 py-2 text-sm font-normal outline-none transition focus:border-moss focus:bg-white";

function buildInitialForm(lead) {
  return {
    ...INITIAL_FORM,
    nombreCompleto: lead?.nombreCompleto || "",
    telefono: lead?.telefono || "",
    email: lead?.email || "",
    categoria: lead?.categoria || INITIAL_FORM.categoria,
    tipoInmueble: lead?.tipoInmueble || INITIAL_FORM.tipoInmueble,
    rolDetectado: lead?.rolDetectado || INITIAL_FORM.rolDetectado,
    fuente: lead?.fuente || "",
    zona: lead?.zona || "",
    notas: lead?.notas || ""
  };
}

export default function LeadForm({ open, mode = "create", lead = null, onClose, onSubmit, saving }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const isEdit = mode === "edit";

  useEffect(() => {
    if (open) setForm(buildInitialForm(lead));
  }, [open, lead]);

  if (!open) return null;

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit(form);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-x-hidden bg-ink/45 px-3 py-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="lead-modal-title">
      <div className="max-h-[92vh] w-[min(760px,calc(100vw-24px))] overflow-hidden rounded-lg border border-ink/10 bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-ink/10 px-5 py-4">
          <div>
            <h2 id="lead-modal-title" className="font-display text-2xl font-semibold text-ink">
              {isEdit ? "Editar lead" : "Anadir lead"}
            </h2>
            <p className="mt-1 text-sm text-ink/55">
              {isEdit ? "Actualiza los datos del contacto sin crear duplicados." : "Alta rapida con los datos minimos de contacto."}
            </p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-ink/15 text-ink transition hover:bg-field" aria-label="Cerrar">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <form className="max-h-[calc(92vh-76px)] overflow-y-auto overflow-x-hidden px-5 py-5" onSubmit={handleSubmit}>
          <section className="grid min-w-0 gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold text-ink">
              Nombre
              <input
                required
                value={form.nombreCompleto}
                onChange={(event) => updateField("nombreCompleto", event.target.value)}
                className={inputClass}
                placeholder="Nombre completo"
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold text-ink">
              Telefono
              <input
                value={form.telefono}
                onChange={(event) => updateField("telefono", event.target.value)}
                className={inputClass}
                placeholder="+34..."
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold text-ink">
              Email
              <input
                type="email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                className={inputClass}
                placeholder="correo@dominio.com"
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold text-ink">
              Categoria
              <select value={form.categoria} onChange={(event) => updateField("categoria", event.target.value)} className={inputClass}>
                {CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold text-ink">
              Tipo de inmueble
              <select value={form.tipoInmueble} onChange={(event) => updateField("tipoInmueble", event.target.value)} className={inputClass}>
                {PROPERTY_TYPES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold text-ink">
              Rol
              <select value={form.rolDetectado} onChange={(event) => updateField("rolDetectado", event.target.value)} className={inputClass}>
                {ROLES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold text-ink">
              Fuente
              <input value={form.fuente} onChange={(event) => updateField("fuente", event.target.value)} className={inputClass} placeholder="Fotocasa, Idealista, referido..." />
            </label>
            <label className="grid gap-1 text-sm font-semibold text-ink">
              Zona o referencia
              <input value={form.zona} onChange={(event) => updateField("zona", event.target.value)} className={inputClass} placeholder="Centro, barrio, referencia..." />
            </label>
          </div>

          <label className="grid gap-1 text-sm font-semibold text-ink">
            Notas
            <textarea value={form.notas} onChange={(event) => updateField("notas", event.target.value)} className={textareaClass} placeholder="Necesidad, presupuesto, inmueble o siguiente accion" />
          </label>
          </section>

          <footer className="sticky bottom-0 -mx-5 mt-5 flex flex-col gap-2 border-t border-ink/10 bg-white px-5 py-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setForm(buildInitialForm(isEdit ? lead : null))} className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink transition hover:bg-field">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {isEdit ? "Restaurar" : "Limpiar"}
            </button>
            <button type="submit" disabled={saving} className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-moss px-3 text-sm font-semibold text-white transition hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60">
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? "Guardando" : isEdit ? "Guardar cambios" : "Guardar lead"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
