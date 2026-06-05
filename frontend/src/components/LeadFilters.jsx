import { Search, X } from "lucide-react";

const CATEGORIES = ["Comprador", "Vendedor", "Alquiler", "Otros", "Desconocido"];
const PROPERTY_TYPES = ["Piso", "Chalet", "Local", "Terreno", "Otro", "Sin tipo"];
const ROLES = ["Lead", "Interesado", "Propietario", "Cliente", "Inmobiliaria", "Otro"];

export const EMPTY_FILTERS = {
  search: "",
  categoria: "",
  tipoInmueble: "",
  rolDetectado: "",
  needsReview: "",
  limit: "25"
};

const inputClass = "h-10 w-full min-w-0 rounded-md border border-ink/15 bg-field px-3 text-sm font-normal outline-none transition focus:border-moss focus:bg-white";

export default function LeadFilters({ filters, onChange, onSearch, onClear, loading }) {
  function updateField(field, value) {
    onChange({ ...filters, [field]: value });
  }

  return (
    <section className="w-full min-w-0 rounded-lg border border-ink/10 bg-white p-5 shadow-panel">
      <div className="mb-4">
        <h2 className="font-display text-xl font-semibold">Buscar leads</h2>
        <p className="mt-1 text-sm text-ink/55">Filtra por texto, categoria, tipo, rol o estado de revision.</p>
      </div>

      <form className="grid gap-3" onSubmit={onSearch}>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
          Busqueda
          <input
            value={filters.search}
            onChange={(event) => updateField("search", event.target.value)}
            className={inputClass}
            placeholder="Nombre, telefono, email, fuente, zona..."
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Categoria
            <select value={filters.categoria} onChange={(event) => updateField("categoria", event.target.value)} className={inputClass}>
              <option value="">Todas</option>
              {CATEGORIES.map((item) => (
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
            Rol
            <select value={filters.rolDetectado} onChange={(event) => updateField("rolDetectado", event.target.value)} className={inputClass}>
              <option value="">Todos</option>
              {ROLES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Revision
            <select value={filters.needsReview} onChange={(event) => updateField("needsReview", event.target.value)} className={inputClass}>
              <option value="">Todos</option>
              <option value="true">Por revisar</option>
              <option value="false">Sin revision</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-ink">
            Resultados
            <select value={filters.limit} onChange={(event) => updateField("limit", event.target.value)} className={inputClass}>
              <option value="10">10</option>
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
