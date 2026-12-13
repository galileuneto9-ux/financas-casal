import { PendingForm } from "@/components/forms";
import { Money, Top } from "@/components/shell";
import { pretty } from "@/lib/cards";
import { CATEGORY_IDS } from "@/lib/catalog";
import { currentMonth } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { detectRecurring } from "@/lib/recurring";
import { saveRecurringChoice } from "@/server/actions";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function AssinaturasPage() {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const detected = detectRecurring(bundle.transactions.filter((tx) => tx.direction === "out" && !tx.excluded).map((tx) => ({
    merchantKey: tx.descriptionClean,
    postedAt: tx.postedAt,
    amountCents: tx.amountCents,
    subscriptionRule: tx.categoryId === CATEGORY_IDS.assinaturas,
    categoryId: tx.categoryId,
    installmentTotal: tx.installmentTotal,
  })));
  const annual = detected.reduce((sum, item) => sum + item.avgCents * 12, 0);
  return (
    <>
      <Top title="Assinaturas" eyebrow="Recorrentes" />
      <section className="card" style={{ marginBottom: 12 }}>
        <div className="label">Estimativa no ano</div>
        <Money cents={annual} />
        <p className="faint">Com menos de 3 meses, entra a assinatura reconhecida e o parcelamento de 3 ou mais, marcado como a confirmar.</p>
      </section>
      <div className="stack">
        {detected.length === 0 ? <p className="empty card">Ainda não há recorrência. Importe alguns meses de extrato.</p> : null}
        {detected.map((item) => (
          <article key={item.merchantKey} className="card stack">
            <div className="row">
              <h2>{pretty(item.merchantKey)}</h2>
              <Money cents={item.lastCents} className="sm" />
            </div>
            <p className="faint">Média {formatBRL(item.avgCents)} · dia {item.dayOfMonth} · {item.months} {item.months === 1 ? "mês" : "meses"}{item.confirm ? " · a confirmar" : ""}{item.priceUp ? " · subiu de preço" : ""}</p>
            <div className="wrap">
              {(["ignored", "cancelled", "active"] as const).map((status) => (
                <PendingForm key={status} action={saveRecurringChoice}>
                  <input type="hidden" name="status" value={status} />
                  <input type="hidden" name="merchant" value={item.merchantKey} />
                  <input type="hidden" name="avg" value={item.avgCents} />
                  <input type="hidden" name="seen" value={item.lastSeen} />
                  <input type="hidden" name="day" value={item.dayOfMonth} />
                  <input type="hidden" name="confirm" value={item.confirm ? "1" : "0"} />
                  <input type="hidden" name="up" value={item.priceUp ? "1" : "0"} />
                  <input type="hidden" name="category" value={item.categoryId ?? ""} />
                  <button className="btn" type="submit">{status === "ignored" ? "Ignorar" : status === "cancelled" ? "Cancelada" : "Ativa"}</button>
                </PendingForm>
              ))}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
