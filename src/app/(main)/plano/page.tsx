import { Money, Top } from "@/components/shell";
import { PendingForm } from "@/components/forms";
import { spendContribution } from "@/lib/aggregate";
import { currentMonth, daysInMonthKey, formatMonthLabel, todayInSaoPaulo } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { computePlan, suggestCategoryBudget } from "@/lib/plan";
import { saveBudget, saveFixed, savePlan } from "@/server/actions";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

const BUCKET = { needs: "Necessidades", wants: "Desejos", savings: "Poupança e dívidas" };

export default async function PlanoPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const params = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(params.mes ?? "") ? params.mes! : currentMonth();
  const bundle = await loadBundle(current.supabase, current.session, month);
  const monthTx = bundle.transactions.filter((tx) => tx.postedAt.startsWith(month));
  const buckets = new Map(bundle.categories.map((category) => [category.id, category.bucket]));
  const incomeTx = monthTx.reduce((sum, tx) => sum + (tx.kind === "income" && tx.direction === "in" && !tx.excluded ? tx.amountCents : 0), 0);
  const plan = computePlan({
    informedIncomeCents: bundle.plan?.incomeCents ?? null,
    transactionIncomeCents: incomeTx,
    needsPct: bundle.plan?.needsPct ?? 50,
    wantsPct: bundle.plan?.wantsPct ?? 30,
    savingsPct: bundle.plan?.savingsPct ?? 20,
    fixedExpenses: bundle.fixed.filter((item) => item.active).map((item) => ({
      categoryId: item.categoryId ?? "",
      amountCents: item.amountCents,
      bucket: item.categoryId ? buckets.get(item.categoryId) ?? null : null,
    })),
    transactions: monthTx.map((tx) => ({
      categoryId: tx.categoryId ?? "",
      bucket: tx.categoryId ? buckets.get(tx.categoryId) ?? null : null,
      spendCents: spendContribution({
        id: tx.id, postedAt: tx.postedAt, amountCents: tx.amountCents, direction: tx.direction, kind: tx.kind, categoryId: tx.categoryId ?? "", excluded: tx.excluded, installmentTotal: tx.installmentTotal,
      }),
      installment: (tx.installmentTotal ?? 0) > 1,
    })),
    budgets: bundle.budgets.filter((item) => item.month === month),
    dayOfMonth: Number(todayInSaoPaulo().slice(8, 10)),
    daysInMonth: daysInMonthKey(month),
  });
  const spendCats = bundle.categories.filter((category) => category.kind === "spend");
  const byBucket = (bucket: "needs" | "wants" | "savings") => spendCats.filter((category) => category.bucket === bucket);

  return (
    <>
      <Top title="Plano do mês" eyebrow={formatMonthLabel(month)} />
      <section className="card stack" style={{ marginBottom: 12 }}>
        <div className="row"><span>Renda</span><Money cents={plan.incomeCents} className="sm" /></div>
        <div className="faint">{plan.incomeSource === "plan" ? "Valor informado no plano." : "Soma das entradas do mês, porque a renda não foi informada."}</div>
        <div className="row"><span>Gastos fixos</span><Money cents={plan.fixedCents} className="sm" /></div>
        <div className="row"><span>Parcelas</span><Money cents={plan.installmentCents} className="sm" /></div>
        <div className="row"><span>Disponível</span><Money cents={plan.availableCents} className="sm" /></div>
        <div className="row"><span>Sobra agora</span><Money cents={plan.remainingCents} className="sm" /></div>
        <div className="row"><span>Projeção no fim do mês</span><Money cents={plan.projectedRemainingCents} className="sm" /></div>
      </section>
      <PendingForm action={savePlan}>
        <section className="card stack" style={{ marginBottom: 12 }}>
          <h2>Divisão 50/30/20</h2>
          <input type="hidden" name="month" value={month} />
          <label className="field">Renda do mês (R$)
            <input name="income" defaultValue={bundle.plan?.incomeCents != null ? (bundle.plan.incomeCents / 100).toFixed(2).replace(".", ",") : ""} placeholder="deixe vazio para usar as entradas" />
          </label>
          <div className="grid-2">
            <label className="field">Necessidades %<input name="needs" type="number" min={0} max={100} defaultValue={plan.buckets.needs.pct} /></label>
            <label className="field">Desejos %<input name="wants" type="number" min={0} max={100} defaultValue={plan.buckets.wants.pct} /></label>
          </div>
          <label className="field">Poupança e dívidas %<input name="savings" type="number" min={0} max={100} defaultValue={plan.buckets.savings.pct} /></label>
          <button className="btn primary" type="submit">Salvar divisão</button>
        </section>
      </PendingForm>
      {(["needs", "wants", "savings"] as const).map((bucket) => {
        const item = plan.buckets[bucket];
        const width = item.budgetCents > 0 ? Math.min(100, Math.round((item.spentCents * 100) / item.budgetCents)) : 0;
        return (
          <section key={bucket} className="card" style={{ marginBottom: 12 }}>
            <div className="row"><h2>{BUCKET[bucket]} · {item.pct}%</h2><Money cents={item.budgetCents} className="sm" /></div>
            <div className="track"><span style={{ width: `${width}%` }} /></div>
            <p className="faint">Gasto {formatBRL(item.spentCents)} de {formatBRL(item.budgetCents)}</p>
            {byBucket(bucket).map((category) => {
              const spent = plan.alerts.find((alert) => alert.categoryId === category.id)?.spentCents
                ?? monthTx.filter((tx) => tx.categoryId === category.id).reduce((sum, tx) => sum + spendContribution({
                  id: tx.id, postedAt: tx.postedAt, amountCents: tx.amountCents, direction: tx.direction, kind: tx.kind, categoryId: category.id, excluded: tx.excluded, installmentTotal: tx.installmentTotal,
                }), 0);
              const limit = bundle.budgets.find((item) => item.month === month && item.categoryId === category.id)?.limitCents ?? 0;
              const suggested = suggestCategoryBudget({
                fixedCents: bundle.fixed.find((item) => item.active && item.categoryId === category.id)?.amountCents ?? null,
                history: [],
                bucketBudgetCents: item.budgetCents,
                categoriesInBucket: byBucket(bucket).length,
              });
              const progress = limit > 0 ? Math.min(100, Math.round((Math.max(0, spent) * 100) / limit)) : 0;
              return (
                <PendingForm key={category.id} action={saveBudget}>
                  <input type="hidden" name="month" value={month} />
                  <input type="hidden" name="categoryId" value={category.id} />
                  <div className="row" style={{ marginTop: 10 }}>
                    <strong>{category.name}</strong>
                    <span className="faint">gasto {formatBRL(Math.max(0, spent))}</span>
                  </div>
                  <div className="track"><span style={{ width: `${progress}%`, background: progress >= 100 ? "var(--out)" : "var(--clay)" }} /></div>
                  <div className="row">
                    <input name="limit" aria-label={`Orçamento de ${category.name}`} defaultValue={(limit || suggested) ? ((limit || suggested) / 100).toFixed(2).replace(".", ",") : ""} placeholder="limite" />
                    <button className="btn" type="submit">Ok</button>
                  </div>
                </PendingForm>
              );
            })}
          </section>
        );
      })}
      <section className="card stack" style={{ marginBottom: 12 }}>
        <h2>Gastos fixos</h2>
        {bundle.fixed.filter((item) => item.active).map((item) => (
          <div key={item.id} className="row">
            <span>{item.name}<div className="faint">dia {item.dueDay}</div></span>
            <Money cents={item.amountCents} className="sm" />
          </div>
        ))}
        <PendingForm action={saveFixed}>
          <label className="field">Novo fixo<input name="name" required /></label>
          <label className="field">Categoria
            <select name="categoryId">{bundle.categories.filter((category) => category.kind === "spend").map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          </label>
          <div className="grid-2">
            <label className="field">Valor<input name="amount" inputMode="decimal" required /></label>
            <label className="field">Dia<input name="due" inputMode="numeric" defaultValue="10" /></label>
          </div>
          <button className="btn" type="submit">Adicionar</button>
        </PendingForm>
      </section>
      <section className="card stack">
        <h2>Metas</h2>
        {bundle.goals.length === 0 ? <p className="empty">Nenhuma meta ainda.</p> : bundle.goals.map((goal) => (
          <div key={goal.id} className="row">
            <span>{goal.name}</span>
            <Money cents={goal.targetCents} className="sm" />
          </div>
        ))}
        <p className="faint">O app não recomenda investimento. A sobra é só a conta do mês.</p>
      </section>
    </>
  );
}
