import Link from "next/link";
import { Donut } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Money, Top } from "@/components/shell";
import { categorySpend, percentShares, spendContribution } from "@/lib/aggregate";
import { pretty } from "@/lib/cards";
import { currentMonth, formatMonthLabel, shiftMonth } from "@/lib/dates";
import type { AggTx } from "@/lib/aggregate";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function GastosPage({ searchParams }: { searchParams: Promise<{ mes?: string; v?: string; c?: string }> }) {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const params = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(params.mes ?? "") ? params.mes! : currentMonth();
  const scope = params.v === "eu" || params.v === "parceiro" ? params.v : "casa";
  const bundle = await loadBundle(current.supabase, current.session, month);
  const me = current.session.userId;
  const partner = current.session.members.find((member) => member.userId !== me);
  const accounts = bundle.accounts.filter((account) => {
    if (scope === "eu") return account.ownerUserId === me;
    if (scope === "parceiro") return partner ? account.ownerUserId === partner.userId : false;
    return true;
  });
  const ids = new Set(accounts.map((account) => account.id));
  const monthTx = bundle.transactions.filter((tx) => ids.has(tx.accountId) && tx.postedAt.startsWith(month));
  const agg: AggTx[] = monthTx.map((tx) => ({
    id: tx.id, postedAt: tx.postedAt, amountCents: tx.amountCents, direction: tx.direction, kind: tx.kind, categoryId: tx.categoryId ?? "", excluded: tx.excluded, installmentTotal: tx.installmentTotal,
  }));
  const totals = categorySpend(agg, bundle.splits);
  const slices = bundle.categories
    .map((category) => ({ id: category.id, name: category.name, color: category.color, icon: category.icon, cents: Math.max(0, totals.get(category.id) ?? 0) }))
    .filter((slice) => slice.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  const pcts = percentShares(slices.map((slice) => slice.cents));
  const rows = slices.map((slice, index) => ({ ...slice, pct: pcts[index] ?? 0 }));
  const total = rows.reduce((sum, row) => sum + row.cents, 0);
  const open = rows.find((row) => row.id === params.c) ?? null;
  const detail = open ? monthTx.filter((tx) => tx.categoryId === open.id && spendContribution({
    id: tx.id, postedAt: tx.postedAt, amountCents: tx.amountCents, direction: tx.direction, kind: tx.kind, categoryId: tx.categoryId ?? "", excluded: tx.excluded, installmentTotal: tx.installmentTotal,
  }) !== 0) : [];

  return (
    <>
      <Top title="Gastos" eyebrow={formatMonthLabel(month)} />
      <div className="row" style={{ marginBottom: 12 }}>
        <Link className="icon-btn" href={`/gastos?mes=${shiftMonth(month, -1)}&v=${scope}`} aria-label="Mês anterior">‹</Link>
        <div className="chips">
          <Link className={`chip ${scope === "casa" ? "active" : ""}`} href={`/gastos?mes=${month}&v=casa`}>Casa</Link>
          <Link className={`chip ${scope === "eu" ? "active" : ""}`} href={`/gastos?mes=${month}&v=eu`}>Eu</Link>
          {partner ? <Link className={`chip ${scope === "parceiro" ? "active" : ""}`} href={`/gastos?mes=${month}&v=parceiro`}>{partner.displayName.split(" ")[0]}</Link> : null}
        </div>
        <Link className="icon-btn" href={`/gastos?mes=${shiftMonth(month, 1)}&v=${scope}`} aria-label="Próximo mês">›</Link>
      </div>
      <section className="card stack" style={{ alignItems: "center", marginBottom: 12 }}>
        {total === 0 ? <p className="empty">Sem gastos neste recorte. Pagamento de fatura e transferência não entram aqui.</p> : <Donut slices={rows} />}
        <div style={{ textAlign: "center" }}>
          <div className="faint">Total</div>
          <Money cents={total} />
        </div>
        <p className="faint">A soma dos percentuais fecha em 100.</p>
      </section>
      <section className="card">
        {rows.map((row) => (
          <div key={row.id}>
            <Link className="tx" href={`/gastos?mes=${month}&v=${scope}&c=${row.id}`}>
              <span className="bubble" style={{ color: row.color }}><Icon name={row.icon} /></span>
              <span><strong>{row.name}</strong><div className="faint">{row.pct}%</div></span>
              <Money cents={row.cents} className="sm" />
            </Link>
            {open?.id === row.id ? detail.map((tx) => (
              <div key={tx.id} className="row" style={{ padding: "4px 0 8px 50px" }}>
                <span className="faint">{pretty(tx.descriptionClean || tx.descriptionRaw)}</span>
                <Money cents={tx.direction === "out" ? tx.amountCents : -tx.amountCents} className="sm" />
              </div>
            )) : null}
          </div>
        ))}
      </section>
    </>
  );
}
