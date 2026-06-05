import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const COLORS = ["#43614b", "#b86d45", "#49616f", "#d8bca3", "#8a8f7a"];

export default function CategoryPieChart({ data }) {
  if (!data.length) {
    return <div className="flex min-h-72 w-full min-w-0 items-center justify-center text-sm text-ink/55">Sin datos de categorias</div>;
  }

  return (
    <div className="grid w-full min-w-0 gap-4">
      <div className="h-64 min-h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={96} paddingAngle={2}>
              {data.map((entry, index) => (
                <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => [Number(value).toLocaleString("es-ES"), "Contactos"]}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid rgba(24, 32, 27, 0.12)",
                boxShadow: "0 12px 32px rgba(24, 32, 27, 0.12)"
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {data.map((item, index) => (
          <div key={item.name} className="flex min-w-0 items-center gap-2 text-ink/70">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
            <span className="truncate">{item.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
