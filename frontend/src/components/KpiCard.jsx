export default function KpiCard({ label, value, accent = "moss" }) {
  const accentClasses = {
    moss: "border-moss/30 bg-moss/10 text-moss",
    copper: "border-copper/30 bg-copper/10 text-copper",
    steel: "border-steel/30 bg-steel/10 text-steel",
    clay: "border-clay/60 bg-clay/20 text-ink"
  };

  return (
    <section className="w-full min-w-0 rounded-lg border border-ink/10 bg-white p-4 shadow-panel">
      <div className={`mb-4 h-1.5 w-12 rounded-full ${accentClasses[accent] || accentClasses.moss}`} />
      <p className="text-xs font-semibold uppercase tracking-wide text-ink/55">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold text-ink tabular-nums">{value.toLocaleString("es-ES")}</p>
    </section>
  );
}
