import { Pencil, Trash2 } from "lucide-react";

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

export default function RecentContactsTable({ contacts, deletingContactId, onDelete, onEdit }) {
  if (!contacts.length) {
    return <div className="rounded-lg border border-dashed border-ink/20 p-8 text-center text-sm text-ink/55">No hay contactos recientes.</div>;
  }

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-lg border border-ink/10 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] table-fixed divide-y divide-ink/10 text-left text-sm">
          <thead className="bg-field">
            <tr className="text-xs font-semibold uppercase tracking-wide text-ink/55">
              <th className="w-[21%] px-4 py-3">Contacto</th>
              <th className="w-[14%] px-4 py-3">Telefono / email</th>
              <th className="w-[10%] px-4 py-3">Categoria</th>
              <th className="w-[9%] px-4 py-3">Tipo</th>
              <th className="w-[24%] px-4 py-3">Fuente / zona</th>
              <th className="w-[7%] px-4 py-3">Origen</th>
              <th className="w-[7%] px-4 py-3">Fecha</th>
              <th className="w-[8%] px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {contacts.map((contact) => {
              const isDeleting = deletingContactId === contact.id;

              return (
                <tr key={contact.id} className="text-ink">
                  <td className="px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 truncate font-medium">{contact.nombreCompleto}</span>
                      {contact.needsReview ? (
                        <span className="shrink-0 rounded bg-copper/10 px-2 py-0.5 text-xs font-semibold text-copper">Revisar</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="truncate px-4 py-3 text-ink/70">{contact.telefono || contact.email || "-"}</td>
                  <td className="truncate px-4 py-3">{contact.categoria}</td>
                  <td className="truncate px-4 py-3 text-ink/70">{contact.tipoInmueble || "-"}</td>
                  <td className="truncate px-4 py-3 text-ink/70">{contact.fuente || contact.zona || "-"}</td>
                  <td className="truncate px-4 py-3 text-ink/70">{contact.origenImportacion || "-"}</td>
                  <td className="truncate px-4 py-3 text-ink/70">{formatDate(contact.fechaImportacion)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit?.(contact)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-ink/15 bg-white text-ink transition hover:bg-field"
                        title="Editar contacto"
                        aria-label={`Editar ${contact.nombreCompleto || "contacto"}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete?.(contact)}
                        disabled={isDeleting}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-copper/30 bg-white text-copper transition hover:bg-copper hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                        title="Eliminar contacto"
                        aria-label={`Eliminar ${contact.nombreCompleto || "contacto"}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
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
