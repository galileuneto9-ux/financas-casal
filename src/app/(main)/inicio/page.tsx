import Link from "next/link";
import { AreaChart, SegmentBar } from "@/components/charts";
import { Icon } from "@/components/icons";
import { EyeButton, MenuButton, Money } from "@/components/shell";
import { TxEditor } from "@/components/tx-editor";
import { cashFlow, categorySpend, cumulativeSpend, percentShares, spendContribution } from "@/lib/aggregate";
import { informedBalanceTotal } from "@/lib/money";
import { toCard } from "@/lib/cards";
import { currentMonth, daysUntilNextDue, formatMonthLabel, shiftMonth, todayInSaoPaulo } from "@/lib/dates";
import type { AggTx } from "@/lib/aggregate";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function InicioPage({ searchParams }: { searchParams: Promise<{ mes?: string; v?: string }> }) {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const params = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(params.mes ?? "") ? params.mes! : currentMonth();
  const scope = params.v === "eu" || params.v === "parceiro" ? params.v : "casa";
  const bundle = await loadBundle(current.supabase, current.session, month);
  const me = current.session.userId;
  const partner = current.session.members.find((member) => member.userId !== me) ?? null;
  const accounts = bundle.accounts.filter((account) => !account.archived).filter((account) => {
    if (scope === "eu") return account.ownerUserId === me;
    if (scope === "parceiro") return partner ? account.ownerUserId === partner.userId : false;
    return true;
  });
  const accountIds = new Set(accounts.map((account) => account.id));
  const txs = bundle.transactions.filter((tx) => accountIds.has(tx.accountId));
  const monthTx = txs.filter((tx) => tx.postedAt.startsWith(month));
  const prev = shiftMonth(month, -1);
  const asAgg = (list: typeof txs): AggTx[] => list.map((tx) => ({
    id: tx.id,
    postedAt: tx.postedAt,
    amountCents: tx.amountCents,
    direction: tx.direction,
    kind: tx.kind,
    categoryId: tx.categoryId ?? "",
    excluded: tx.excluded,
    installmentTotal: tx.installmentTotal,
  }));
  const flow = cashFlow(asAgg(monthTx));
  const totals = categorySpend(asAgg(monthTx), bundle.splits);
  const slices = bundle.categories
    .map((category) => ({ id: category.id, name: category.name, color: category.color, cents: totals.get(category.id) ?? 0 }))
    .filter((slice) => slice.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  const pcts = percentShares(slices.map((slice) => slice.cents));
  const withPct = slices.map((slice, index) => ({ ...slice, pct: pcts[index] ?? 0 }));
  const totalSpend = withPct.reduce((sum, slice) => sum + slice.cents, 0);
  const curve = cumulativeSpend(asAgg(txs), month);
  const previous = cumulativeSpend(asAgg(txs), prev);
  const today = Number(todayInSaoPaulo().slice(8, 10));
  const curveNow = curve.slice(0, today);
  const invoices = accounts.filter((account) => account.kind === "credit_card").map((account) => {
    const cents = monthTx.filter((tx) => tx.accountId === account.id).reduce((sum, tx) => sum + Math.max(0, spendContribution({
      id: tx.id, postedAt: tx.postedAt, amountCents: tx.amountCents, direction: tx.direction, kind: tx.kind, categoryId: tx.categoryId ?? "", excluded: tx.excluded, installmentTotal: tx.installmentTotal,
    })), 0);
    const due = account.dueDay ? `Vence em ${daysUntilNextDue(todayInSaoPaulo(), account.dueDay)} dias` : "Sem dia de vencimento";
    return { id: account.id, name: account.name, cents, due };
  });
  const installments = monthTx.filter((tx) => (tx.installmentTotal ?? 0) > 1 && tx.kind === "spend").slice(0, 4);
  const review = monthTx.filter((tx) => tx.categorySource === "none" && tx.kind === "spend" && !tx.excluded).slice(0, 5);
  const recent = monthTx.slice(0, 8);
  const categories = bundle.categories.map((category) => ({ id: category.id, name: category.name }));
  const subs = bundle.transactions
    .filter((tx) => tx.categoryId && bundle.categories.find((category) => category.id === tx.categoryId)?.name === "Assinaturas e serviços digitais")
    .slice(0, 3);
  const maxFlow = Math.max(flow.inflowCents, flow.outflowCents, 1);
  const href = (v: string) => `/inicio?mes=${month}&v=${v}`;

  return (
    <>
      <header className="row" style={{ marginBottom: 14 }}>
        <div className="row" style={{ gap: 10 }}>
          <span className="mark" aria-hidden>{current.session.displayName.slice(0, 1)}</span>
          <div>
            <strong>{current.session.displayName}</strong>
            <div className="faint">{current.session.householdName}</div>
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <EyeButton />
          <MenuButton />
        </div>
      </header>
      <div className="chips" style={{ marginBottom: 14 }} role="tablist" aria-label="Quem entra na conta">
        <Link className={`chip ${scope === "casa" ? "active" : ""}`} href={href("casa")}>Casa</Link>
        <Link className={`chip ${scope === "eu" ? "active" : ""}`} href={href("eu")}>Eu</Link>
        {partner ? <Link className={`chip ${scope === "parceiro" ? "active" : ""}`} href={href("parceiro")}>{partner.displayName.split(" ")[0]}</Link> : null}
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <Link className="icon-btn" href={`/inicio?mes=${shiftMonth(month, -1)}&v=${scope}`} aria-label="Mês anterior">‹</Link>
        <strong>{formatMonthLabel(month)}</strong>
        <Link className="icon-btn" href={`/inicio?mes=${shiftMonth(month, 1)}&v=${scope}`} aria-label="Próximo mês">›</Link>
      </div>

      {invoices.length ? (
        <div className="scroll-x" style={{ marginBottom: 12 }}>
          {invoices.map((invoice) => (
            <article key={invoice.id} className="card">
              <div className="label">Fatura</div>
              <h2>{invoice.name}</h2>
              <Money cents={invoice.cents} />
              <p className="faint">{invoice.due}</p>
            </article>
          ))}
        </div>
      ) : null}

      <section className="card" style={{ marginBottom: 12 }}>
        <div className="row">
          <div className="label">Saldo em contas</div>
          <Link href="/contas" aria-label="Ver contas">›</Link>
        </div>
        {accounts.filter((account) => account.kind !== "credit_card").length === 0 ? <p className="empty">Nenhuma conta ainda. Importe um extrato.</p> : null}
        {informedBalanceTotal(accounts.filter((account) => account.kind !== "credit_card").map((account) => account.balanceCents)) != null ? (
          <Money cents={informedBalanceTotal(accounts.filter((account) => account.kind !== "credit_card").map((account) => account.balanceCents)) ?? 0} />
        ) : null}
        {accounts.filter((account) => account.kind !== "credit_card").map((account) => (
          <div key={account.id} className="row" style={{ padding: "8px 0" }}>
            <div>
              <strong>{account.institutionName}</strong>
              <div className="faint">{account.name}{account.visibility === "private" ? " · privada" : ""}</div>
            </div>
            {account.balanceCents == null ? <span className="faint">saldo não informado</span> : <Money cents={account.balanceCents} className="sm" />}
          </div>
        ))}
      </section>

      <section className="card" style={{ marginBottom: 12 }}>
        <div className="label">Fluxo de caixa · {formatMonthLabel(month)}</div>
        <div className="row"><span>Entrada</span><Money cents={flow.inflowCents} className="sm in" /></div>
        <div className="bar" style={{ margin: "6px 0 10px" }}><span style={{ width: `${(flow.inflowCents / maxFlow) * 100}%`, background: "var(--sage)" }} /></div>
        <div className="row"><span>Saída</span><Money cents={flow.outflowCents} className="sm out" /></div>
        <div className="bar" style={{ margin: "6px 0 10px" }}><span style={{ width: `${(flow.outflowCents / maxFlow) * 100}%`, background: "var(--out)" }} /></div>
        <div className="row"><span>Fluxo de caixa</span><Money cents={flow.netCents} className="sm" /></div>
        <p className="faint">Transferências, pagamento de fatura e investimentos ficam de fora, para o gasto não contar duas vezes.</p>
      </section>

      <section className="card" style={{ marginBottom: 12 }}>
        <div className="row">
          <div>
            <div className="label">Gastos do mês</div>
            <Money cents={totalSpend} />
          </div>
          <Link href={`/gastos?mes=${month}&v=${scope}`}>Abrir</Link>
        </div>
        <AreaChart current={curveNow.length ? curveNow : curve} previous={previous} />
        <p className="faint">Linha cheia: este mês até hoje. Tracejado: mês anterior.</p>
      </section>

      <section className="card" style={{ marginBottom: 12 }}>
        <div className="row">
          <div>
            <div className="label">Gastos por categoria</div>
            <Money cents={totalSpend} />
          </div>
          <span className="faint">{withPct.length} categorias</span>
        </div>
        <Link href={`/gastos?mes=${month}&v=${scope}`}><SegmentBar slices={withPct} /></Link>
      </section>

      <div className="grid-2" style={{ marginBottom: 12 }}>
        <article className="card">
          <div className="label">Fatura atual</div>
          <Money cents={invoices.reduce((sum, invoice) => sum + invoice.cents, 0)} className="sm" />
        </article>
        <article className="card">
          <div className="label">Parcelamentos</div>
          <strong>{installments.length}</strong>
          <div className="faint">{installments[0] ? `${installments[0].installmentNo}/${installments[0].installmentTotal}` : "Nenhum neste mês"}</div>
        </article>
      </div>

      {review.length ? (
        <div style={{ marginBottom: 12 }}>
          <TxEditor title="Sem categoria" items={review.map((tx) => toCard(tx, accounts, bundle.categories))} categories={categories} />
        </div>
      ) : null}

      <div style={{ marginBottom: 12 }}>
        <TxEditor title="Últimos lançamentos" items={recent.map((tx) => toCard(tx, accounts, bundle.categories))} categories={categories} />
        <p style={{ textAlign: "right" }}><Link href={`/transacoes?mes=${month}&v=${scope}`}>Ver todas</Link></p>
      </div>

      <section className="card">
        <div className="row">
          <h2>Assinaturas</h2>
          <Link href="/assinaturas">Ver</Link>
        </div>
        {subs.length === 0 ? <p className="empty">Nenhuma assinatura reconhecida ainda.</p> : subs.map((tx) => (
          <div key={tx.id} className="row" style={{ padding: "8px 0" }}>
            <span className="row" style={{ gap: 8 }}><Icon name="play" /><span>{toCard(tx, accounts, bundle.categories).title}</span></span>
            <Money cents={tx.amountCents} className="sm" />
          </div>
        ))}
      </section>
    </>
  );
}
