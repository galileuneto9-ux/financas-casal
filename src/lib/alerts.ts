import { daysUntilNextDue } from "@/lib/dates";
import type { PlanAlert } from "@/lib/plan";
import type { RecurringHit } from "@/lib/recurring";
import { formatBRL } from "@/lib/money";

export type AlertDraft = {
  type: string;
  dedupeKey: string;
  title: string;
  body: string;
  href: string;
};

const BUCKET_LABEL = { needs: "Necessidades", wants: "Desejos", savings: "Poupança e dívidas" };

export function draftAlerts(input: {
  month: string;
  planAlerts: PlanAlert[];
  categoryNames: Map<string, string>;
  recurring: RecurringHit[];
  fixedNames: string[];
  bills: { accountId: string; name: string; dueDay: number; invoiceCents: number }[];
  today: string;
  investments: { id: string; description: string }[];
}): AlertDraft[] {
  const drafts: AlertDraft[] = [];
  for (const alert of input.planAlerts) {
    if (alert.type === "bucket_over" && alert.bucket) {
      const label = BUCKET_LABEL[alert.bucket];
      drafts.push({
        type: alert.type,
        dedupeKey: `${alert.type}:${alert.bucket}:${input.month}`,
        title: `${label} passou do plano`,
        body: `${formatBRL(alert.spentCents)} de ${formatBRL(alert.limitCents)} previstos para o balde.`,
        href: "/plano",
      });
      continue;
    }
    const name = input.categoryNames.get(alert.categoryId ?? "") ?? "Categoria";
    const pct = alert.type === "budget_100" ? "100%" : "80%";
    drafts.push({
      type: alert.type,
      dedupeKey: `${alert.type}:${alert.categoryId}:${input.month}`,
      title: `${name} chegou a ${pct} do orçamento`,
      body: `${formatBRL(alert.spentCents)} de ${formatBRL(alert.limitCents)}.`,
      href: "/gastos",
    });
  }

  const fixed = input.fixedNames.map((name) => name.toUpperCase());
  for (const item of input.recurring) {
    if (item.confirm) {
      drafts.push({
        type: "new_subscription",
        dedupeKey: `sub:${item.merchantKey}`,
        title: "Assinatura nova para confirmar",
        body: `${titleCase(item.merchantKey)} · ${formatBRL(item.lastCents)} por mês.`,
        href: "/assinaturas",
      });
    }
    if (item.priceUp) {
      drafts.push({
        type: "price_up",
        dedupeKey: `price:${item.merchantKey}:${input.month}`,
        title: "Recorrente subiu de preço",
        body: `${titleCase(item.merchantKey)} foi para ${formatBRL(item.lastCents)} (média ${formatBRL(item.avgCents)}).`,
        href: "/assinaturas",
      });
    }
    const known = fixed.some((name) => name.includes(item.merchantKey) || item.merchantKey.includes(name));
    if (!known && item.months >= 3) {
      drafts.push({
        type: "fixed_question",
        dedupeKey: `fixedq:${item.merchantKey}`,
        title: "Isto é um gasto fixo?",
        body: `${formatBRL(item.lastCents)} por volta do dia ${item.dayOfMonth} para ${titleCase(item.merchantKey)}.`,
        href: "/plano",
      });
    }
  }

  for (const bill of input.bills) {
    if (bill.invoiceCents <= 0) continue;
    const days = daysUntilNextDue(input.today, bill.dueDay);
    if (days >= 0 && days <= 5) {
      drafts.push({
        type: "bill_due",
        dedupeKey: `bill:${bill.accountId}:${input.month}`,
        title: days === 0 ? "Fatura vence hoje" : `Fatura vence em ${days} dia${days === 1 ? "" : "s"}`,
        body: `${bill.name} · ${formatBRL(bill.invoiceCents)}.`,
        href: "/contas",
      });
    }
  }

  for (const item of input.investments) {
    drafts.push({
      type: "confirm_investment",
      dedupeKey: `invest:${item.id}`,
      title: "Confirme este investimento",
      body: `${item.description} foi classificado como aplicação ou resgate. Vale a pena conferir na primeira vez.`,
      href: "/transacoes",
    });
  }
  return drafts;
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export { titleCase };
