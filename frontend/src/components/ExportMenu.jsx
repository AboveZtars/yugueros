import { Download } from "lucide-react";

export default function ExportMenu({ disabled = false, busyFormat = "", onOpen }) {

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      data-testid="export-menu"
      className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink shadow-sm transition hover:bg-ink hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
    >
      <Download className="h-4 w-4" aria-hidden="true" />
      {busyFormat ? `Exportando ${busyFormat.toUpperCase()}` : "Exportar"}
    </button>
  );
}
