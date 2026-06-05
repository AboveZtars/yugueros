import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

const FORMATS = [
  { value: "csv", label: "CSV" },
  { value: "excel", label: "Excel" },
  { value: "sqlite", label: "SQLite" }
];

function buildInitialState(hasActiveFilters) {
  return {
    format: "csv",
    scope: hasActiveFilters ? "partial" : "full",
    useCurrentFilters: hasActiveFilters,
    dateFrom: "",
    dateTo: "",
    error: ""
  };
}

export default function ExportModal({
  open,
  title,
  dateLabel,
  hasActiveFilters,
  disabled = false,
  onClose,
  onSubmit
}) {
  const [form, setForm] = useState(buildInitialState(hasActiveFilters));

  useEffect(() => {
    if (open) {
      setForm(buildInitialState(hasActiveFilters));
    }
  }, [open, hasActiveFilters]);

  if (!open) return null;

  const partialHasFilters = form.useCurrentFilters && hasActiveFilters;
  const partialHasDates = Boolean(form.dateFrom || form.dateTo);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value, error: "" }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (form.scope === "partial" && !partialHasFilters && !partialHasDates) {
      setForm((current) => ({
        ...current,
        error: "La exportacion parcial necesita filtros activos o un rango de fechas."
      }));
      return;
    }

    if (form.dateFrom && form.dateTo && form.dateFrom > form.dateTo) {
      setForm((current) => ({
        ...current,
        error: "La fecha inicial no puede ser posterior a la fecha final."
      }));
      return;
    }

    await onSubmit?.({
      format: form.format,
      scope: form.scope,
      useCurrentFilters: partialHasFilters,
      dateFrom: form.dateFrom,
      dateTo: form.dateTo
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-x-hidden bg-ink/45 px-3 py-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="export-modal-title">
      <div className="w-full max-w-2xl rounded-2xl border border-ink/10 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-ink/10 px-5 py-4">
          <div>
            <h2 id="export-modal-title" className="font-display text-2xl font-semibold text-ink">
              {title}
            </h2>
            <p className="mt-1 text-sm text-ink/55">Elige formato y si quieres exportar todos los datos o solo una parte.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 text-ink transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Cerrar exportacion"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form className="grid gap-5 px-5 py-5" onSubmit={handleSubmit}>
          <section className="grid gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">Formato</h3>
              <p className="mt-1 text-sm text-ink/55">Selecciona el archivo que quieres descargar.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {FORMATS.map((option) => (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border px-4 py-3 text-sm font-semibold transition ${
                    form.format === option.value ? "border-moss bg-moss/10 text-moss" : "border-ink/10 bg-white text-ink hover:bg-field"
                  }`}
                >
                  <span>{option.label}</span>
                  <input
                    type="radio"
                    name="export-format"
                    value={option.value}
                    checked={form.format === option.value}
                    onChange={(event) => updateField("format", event.target.value)}
                    className="sr-only"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="grid gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">Alcance</h3>
              <p className="mt-1 text-sm text-ink/55">`Completo` exporta todo. `Parcial` exige filtros o fechas.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className={`rounded-lg border px-4 py-3 text-sm font-semibold transition ${form.scope === "full" ? "border-moss bg-moss/10 text-moss" : "border-ink/10 bg-white text-ink hover:bg-field"}`}>
                <div>Completo</div>
                <p className="mt-1 text-xs font-normal text-current/80">Incluye todos los registros disponibles.</p>
                <input
                  type="radio"
                  name="export-scope"
                  value="full"
                  checked={form.scope === "full"}
                  onChange={(event) => updateField("scope", event.target.value)}
                  className="sr-only"
                />
              </label>
              <label className={`rounded-lg border px-4 py-3 text-sm font-semibold transition ${form.scope === "partial" ? "border-moss bg-moss/10 text-moss" : "border-ink/10 bg-white text-ink hover:bg-field"}`}>
                <div>Parcial</div>
                <p className="mt-1 text-xs font-normal text-current/80">Usa filtros actuales, un rango de fechas o ambos.</p>
                <input
                  type="radio"
                  name="export-scope"
                  value="partial"
                  checked={form.scope === "partial"}
                  onChange={(event) => updateField("scope", event.target.value)}
                  className="sr-only"
                />
              </label>
            </div>
          </section>

          {form.scope === "partial" ? (
            <section className="grid gap-4 rounded-xl border border-ink/10 bg-field/40 p-4">
              <label className="flex items-start gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={form.useCurrentFilters}
                  onChange={(event) => updateField("useCurrentFilters", event.target.checked)}
                  disabled={!hasActiveFilters}
                  className="mt-1 h-4 w-4 rounded border-ink/20 text-moss focus:ring-moss disabled:cursor-not-allowed"
                />
                <span>
                  <span className="block font-semibold">Usar filtros actuales</span>
                  <span className="mt-1 block text-ink/55">
                    {hasActiveFilters ? "Se exportaran solo los registros que cumplan los filtros visibles en esta vista." : "No hay filtros activos ahora mismo."}
                  </span>
                </span>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-semibold text-ink">
                  {dateLabel} desde
                  <input
                    type="date"
                    value={form.dateFrom}
                    onChange={(event) => updateField("dateFrom", event.target.value)}
                    className="h-10 rounded-md border border-ink/15 bg-white px-3 text-sm font-normal outline-none transition focus:border-moss"
                  />
                </label>
                <label className="grid gap-1 text-sm font-semibold text-ink">
                  {dateLabel} hasta
                  <input
                    type="date"
                    value={form.dateTo}
                    onChange={(event) => updateField("dateTo", event.target.value)}
                    className="h-10 rounded-md border border-ink/15 bg-white px-3 text-sm font-normal outline-none transition focus:border-moss"
                  />
                </label>
              </div>
            </section>
          ) : null}

          {form.error ? <p className="rounded-lg border border-copper/25 bg-copper/10 px-4 py-3 text-sm font-semibold text-copper">{form.error}</p> : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={disabled}
              className="inline-flex h-10 items-center justify-center rounded-md border border-ink/15 bg-white px-4 text-sm font-semibold text-ink transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={disabled}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-ink px-4 text-sm font-semibold text-white transition hover:bg-moss disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Exportar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
