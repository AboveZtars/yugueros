import { Building2, UsersRound } from "lucide-react";

const NAV_ITEMS = [
  { id: "leads", label: "Leads", icon: UsersRound },
  { id: "propiedades", label: "Propiedades", icon: Building2 }
];

export default function AppNav({ activeView, onChange }) {
  return (
    <nav className="mb-6 rounded-lg border border-ink/10 bg-white p-1 shadow-panel" aria-label="Navegacion principal">
      <div className="grid grid-cols-2 gap-1 sm:inline-grid sm:min-w-80">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition ${
                isActive ? "bg-ink text-white shadow-sm" : "text-ink/65 hover:bg-field hover:text-ink"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
