import { Search, X } from "lucide-react";

export const EMPTY_PROPERTY_FILTERS = {
  search: "",
  operacion: "",
  tipoInmueble: "",
  ciudad: "",
  precioMax: "",
  mustHave: "",
  limit: "50"
};

const OPERATIONS = ["Venta", "Alquiler"];
const PROPERTY_TYPES = ["Piso", "Chalet", "Local", "Terreno", "Garaje", "Otro"];
const MUST_HAVE = [
  { value: "ascensor", label: "Ascensor" },
  { value: "garaje", label: "Garaje" },
  { value: "trastero", label: "Trastero" },
  { value: "terraza", label: "Terraza" },
  { value: "balcon", label: "Balcon" },
  { value: "patio", label: "Patio" },
  { value: "amueblado", label: "Amueblado" }
];

const inputClass = "h-10 w-full min-w-0 rounded-md border border-ink/15 bg-field px-3 text-sm font-normal outline-none transition focus:border-moss focus:bg-white";

export default function PropertyFilters({ filters, onChange, onSearch, onClear, loading }) {
  function updateField(field, value) {
    onChange({ ...filters, [field]: value });
  }

  return (
    <section className="w-full min-w-0 rounded-lg border border-ink/10 bg-white p-5 shadow-panel">
      <div className="mb-4">
        <h2 className="font-display text-xl font-semibold">Buscar propiedades</h2>
        <p className="mt-1 text-sm text-ink/55">Filtra por texto, operacion, tipo, ciudad, precio o caracteristica clave.</p>
      </div>

      <form className="grid gap-3" onSubmit={onSearch}>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
          Busqueda
          <input
            value={filters.search}
            onChange={(event) => updateField("search", event.target.value)}
            className={inputClass}
            placeholder="Referencia, direccion, ciudad, zona, caracteristicas..."
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Operacion
            <select value={filters.operacion} onChange={(event) => updateField("operacion", event.target.value)} className={inputClass}>
              <option value="">Todas</option>
              {OPERATIONS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Tipo
            <select value={filters.tipoInmueble} onChange={(event) => updateField("tipoInmueble", event.target.value)} className={inputClass}>
              <option value="">Todos</option>
              {PROPERTY_TYPES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Ciudad
            <input value={filters.ciudad} onChange={(event) => updateField("ciudad", event.target.value)} className={inputClass} placeholder="Salamanca" />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Precio max.
            <input type="number" min="0" value={filters.precioMax} onChange={(event) => updateField("precioMax", event.target.value)} className={inputClass} placeholder="250000" />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Imprescindible
            <select value={filters.mustHave} onChange={(event) => updateField("mustHave", event.target.value)} className={inputClass}>
              <option value="">Ninguno</option>
              {MUST_HAVE.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Resultados
            <select value={filters.limit} onChange={(event) => updateField("limit", event.target.value)} className={inputClass}>
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClear} className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink transition hover:bg-field">
            <X className="h-4 w-4" aria-hidden="true" />
            Limpiar
          </button>
          <button type="submit" disabled={loading} className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-ink px-3 text-sm font-semibold text-white transition hover:bg-moss disabled:cursor-not-allowed disabled:opacity-60">
            <Search className="h-4 w-4" aria-hidden="true" />
            {loading ? "Buscando" : "Buscar"}
          </button>
        </div>
      </form>
    </section>
  );
}
