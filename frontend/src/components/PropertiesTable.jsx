import { CheckCircle2, ExternalLink, Pencil, Trash2 } from "lucide-react";

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  });
}

function buildFeatureList(property) {
  return [
    property.ascensor ? "Ascensor" : "",
    property.garaje ? "Garaje" : "",
    property.trastero ? "Trastero" : "",
    property.terraza ? "Terraza" : "",
    property.balcon ? "Balcon" : "",
    property.patio ? "Patio" : "",
    property.amueblado ? "Amueblado" : ""
  ].filter(Boolean);
}

function getPrimaryImageUrl(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)[0] || "";
}

function isPublishedInWeb(property) {
  return Boolean(property.wordpressUrl || property.wordpressPostId || property.wordpressSyncStatus === "Sincronizada");
}

export default function PropertiesTable({ properties, onEdit, onDelete, deletingPropertyId }) {
  if (!properties.length) {
    return <div className="rounded-lg border border-dashed border-ink/20 p-8 text-center text-sm text-ink/55">No hay propiedades con esos filtros.</div>;
  }

  return (
    <div className="overflow-hidden rounded-lg border border-ink/10 bg-white">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-ink/10 text-left text-sm">
          <thead className="bg-field">
            <tr className="text-xs font-semibold uppercase tracking-wide text-ink/55">
              <th className="px-4 py-3">Propiedad</th>
              <th className="px-4 py-3">Precio</th>
              <th className="px-4 py-3">Superficie</th>
              <th className="px-4 py-3">Ubicacion</th>
              <th className="px-4 py-3">Caracteristicas</th>
              <th className="px-4 py-3">Web</th>
              <th className="px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {properties.map((property) => {
              const features = buildFeatureList(property);
              const primaryImageUrl = getPrimaryImageUrl(property.imagenesUrls);

              return (
                <tr key={property.id} className="text-ink">
                  <td className="max-w-[28rem] px-4 py-3">
                    <div className="flex items-start gap-3">
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md border border-ink/10 bg-field">
                        {primaryImageUrl ? (
                          <img src={primaryImageUrl} alt={`Imagen de ${property.titulo}`} className="h-full w-full object-cover" />
                        ) : (
                          <div className="grid h-full w-full place-items-center px-2 text-center text-[11px] font-semibold text-ink/40">Sin imagen</div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium">{property.titulo}</div>
                        <div className="mt-1 text-xs text-ink/55">{[property.referencia, property.operacion, property.tipoInmueble].filter(Boolean).join(" - ")}</div>
                        {property.needsReview ? <span className="mt-2 inline-flex rounded bg-copper/10 px-2 py-0.5 text-xs font-semibold text-copper">Revisar</span> : null}
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{formatCurrency(property.precio)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink/70">
                    {property.superficieConstruidaM2 ? `${property.superficieConstruidaM2} m2` : "-"}
                    {property.precioM2 ? <div className="text-xs text-ink/45">{formatCurrency(property.precioM2)}/m2</div> : null}
                  </td>
                  <td className="min-w-56 px-4 py-3 text-ink/70">
                    <div>{property.direccion || "-"}</div>
                    <div className="text-xs text-ink/45">{[property.barrio, property.ciudad].filter(Boolean).join(", ")}</div>
                  </td>
                  <td className="min-w-60 px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {features.length ? features.map((item) => <span key={item} className="rounded bg-moss/10 px-2 py-0.5 text-xs font-semibold text-moss">{item}</span>) : <span className="text-ink/45">-</span>}
                    </div>
                  </td>
                  <td className="min-w-44 px-4 py-3">
                    {isPublishedInWeb(property) ? (
                      <span className="inline-flex items-center gap-1.5 rounded bg-moss/10 px-2 py-0.5 text-xs font-semibold text-moss">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Publicado en web
                      </span>
                    ) : (
                      <span className="text-sm text-ink/45">-</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex gap-2">
                      <button type="button" onClick={() => onEdit(property)} className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-ink/15 px-3 text-sm font-semibold text-ink transition hover:bg-field" title="Editar propiedad">
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(property)}
                        disabled={deletingPropertyId === property.id}
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-copper/30 px-3 text-sm font-semibold text-copper transition hover:bg-copper hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                        title="Eliminar propiedad"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        {deletingPropertyId === property.id ? "Eliminando" : "Eliminar"}
                      </button>
                      {property.wordpressUrl || property.urlPublica ? (
                        <a className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-ink/15 px-3 text-sm font-semibold text-ink transition hover:bg-ink hover:text-white" href={property.wordpressUrl || property.urlPublica} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          Abrir
                        </a>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
