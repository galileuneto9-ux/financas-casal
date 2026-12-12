import { notFound } from "next/navigation";
import { AreaChart, Donut, SegmentBar } from "@/components/charts";
import { Icon } from "@/components/icons";
import { EyeButton, MenuButton, Money, Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

const slices = [
  { id: "1", name: "Supermercado", color: "#7D9A6A", cents: 186430, pct: 46, icon: "cart" },
  { id: "2", name: "Moradia", color: "#C4785A", cents: 120000, pct: 30, icon: "home" },
  { id: "3", name: "Restaurantes e delivery", color: "#D4785A", cents: 54200, pct: 13, icon: "utensils" },
  { id: "4", name: "Transporte", color: "#C4963A", cents: 28750, pct: 7, icon: "bus" },
  { id: "5", name: "Assinaturas e serviços digitais", color: "#A0846A", cents: 15990, pct: 4, icon: "play" },
];

export default function AmostraPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const total = slices.reduce((sum, slice) => sum + slice.cents, 0);
  return (
    <Shell name="Nuno">
      <header className="row" style={{ marginBottom: 14 }}>
        <div className="row" style={{ gap: 10 }}>
          <span className="mark">N</span>
          <div><strong>Nuno</strong><div className="faint">Casa do Norte</div></div>
        </div>
        <div className="row" style={{ gap: 8 }}><EyeButton /><MenuButton /></div>
      </header>
      <div className="chips" style={{ marginBottom: 14 }}>
        <span className="chip active">Casa</span>
        <span className="chip">Eu</span>
        <span className="chip">Lia</span>
      </div>
      <section className="card" style={{ marginBottom: 12 }}>
        <div className="label">Saldo em contas</div>
        <div className="row"><div><strong>Itaú</strong><div className="faint">Conta corrente</div></div><Money cents={245000} className="sm" /></div>
        <div className="row"><div><strong>Nubank</strong><div className="faint">Conta · privada</div></div><Money cents={88000} className="sm" /></div>
      </section>
      <section className="card" style={{ marginBottom: 12 }}>
        <div className="label">Fluxo de caixa · dezembro de 2026</div>
        <div className="row"><span>Entrada</span><Money cents={850000} className="sm in" /></div>
        <div className="bar" style={{ margin: "6px 0 10px" }}><span style={{ width: "100%", background: "var(--sage)" }} /></div>
        <div className="row"><span>Saída</span><Money cents={total} className="sm out" /></div>
        <div className="bar" style={{ margin: "6px 0 10px" }}><span style={{ width: "48%", background: "var(--out)" }} /></div>
        <div className="row"><span>Fluxo de caixa</span><Money cents={850000 - total} className="sm" /></div>
        <p className="faint">Transferências e pagamento de fatura ficam de fora.</p>
      </section>
      <section className="card" style={{ marginBottom: 12 }}>
        <div className="label">Gastos do mês</div>
        <Money cents={total} />
        <AreaChart current={[0, 20000, 80000, 140000, 210000, total]} previous={[0, 40000, 90000, 150000, 190000, 260000]} />
      </section>
      <section className="card" style={{ marginBottom: 12 }}>
        <div className="label">Gastos por categoria</div>
        <SegmentBar slices={slices} />
        <div style={{ display: "grid", placeItems: "center", marginTop: 12 }}><Donut slices={slices} /></div>
      </section>
      <section className="card">
        <h2>Últimos lançamentos</h2>
        {slices.slice(0, 3).map((slice) => (
          <article key={slice.id} className="tx">
            <span className="bubble" style={{ color: slice.color }}><Icon name={slice.icon} /></span>
            <div><strong>{slice.name}</strong><div className="faint">{slice.pct}%</div></div>
            <Money cents={-slice.cents} className="sm out" />
          </article>
        ))}
      </section>
    </Shell>
  );
}
