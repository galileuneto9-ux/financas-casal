export function AreaChart({ current, previous }: { current: number[]; previous: number[] }) {
  const width = 320;
  const height = 112;
  const max = Math.max(1, ...current, ...previous);
  const line = (values: number[]) => {
    if (values.length === 0) return "";
    const step = width / Math.max(1, values.length - 1);
    return values
      .map((value, index) => {
        const x = index * step;
        const y = height - 8 - (value / max) * (height - 16);
        return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  };
  const currentLine = line(current);
  const area = currentLine ? `${currentLine} L${width} ${height} L0 ${height} Z` : "";
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Gastos acumulados no mês" width="100%" height="112">
      <path d={area} fill="rgba(227,155,106,0.25)" />
      <path d={line(previous)} fill="none" stroke="#8c7f73" strokeDasharray="4 4" strokeWidth="2" />
      <path d={currentLine} fill="none" stroke="#e39b6a" strokeWidth="2.5" />
    </svg>
  );
}

export function Donut({ slices }: { slices: { id: string; color: string; pct: number; cents: number }[] }) {
  const r = 68;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const positive = slices.filter((slice) => slice.cents > 0);
  return (
    <svg viewBox="0 0 180 180" width="180" height="180" role="img" aria-label="Gastos por categoria">
      <circle cx="90" cy="90" r={r} fill="none" stroke="rgba(243,230,214,0.12)" strokeWidth="16" />
      {positive.map((slice) => {
        const length = (slice.pct / 100) * c;
        const dash = `${length} ${c - length}`;
        const node = (
          <circle
            key={slice.id}
            cx="90"
            cy="90"
            r={r}
            fill="none"
            stroke={slice.color}
            strokeWidth="16"
            strokeDasharray={dash}
            strokeDashoffset={-offset}
            transform="rotate(-90 90 90)"
          />
        );
        offset += length;
        return node;
      })}
    </svg>
  );
}

export function SegmentBar({ slices }: { slices: { id: string; color: string; cents: number }[] }) {
  const total = slices.reduce((sum, slice) => sum + Math.max(0, slice.cents), 0);
  return (
    <div className="bar thick" aria-hidden>
      {slices.filter((slice) => slice.cents > 0).map((slice) => (
        <span key={slice.id} style={{ width: `${total ? (slice.cents / total) * 100 : 0}%`, background: slice.color }} />
      ))}
    </div>
  );
}
