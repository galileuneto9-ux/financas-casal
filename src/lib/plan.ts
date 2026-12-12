import type { Bucket } from "@/lib/domain";

export type PlanTx = {
  categoryId: string;
  bucket: Bucket | null;
  spendCents: number;
  installment: boolean;
};

export type PlanFixed = {
  categoryId: string;
  amountCents: number;
  bucket: Bucket | null;
};

export type PlanBudget = {
  categoryId: string;
  limitCents: number;
};

export type PlanAlert = {
  type: "budget_80" | "budget_100" | "bucket_over";
  categoryId?: string;
  bucket?: Bucket;
  spentCents: number;
  limitCents: number;
};

export type PlanInput = {
  informedIncomeCents: number | null;
  transactionIncomeCents: number;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
  fixedExpenses: PlanFixed[];
  transactions: PlanTx[];
  budgets: PlanBudget[];
  dayOfMonth: number;
  daysInMonth: number;
};

export type PlanResult = {
  incomeCents: number;
  incomeSource: "plan" | "transactions";
  fixedCents: number;
  installmentCents: number;
  variableCents: number;
  availableCents: number;
  remainingCents: number;
  projectedVariableCents: number;
  projectedRemainingCents: number;
  buckets: Record<Bucket, { pct: number; budgetCents: number; spentCents: number }>;
  alerts: PlanAlert[];
};

export function assertPercents(needs: number, wants: number, savings: number): void {
  for (const n of [needs, wants, savings]) {
    if (!Number.isInteger(n) || n < 0 || n > 100) {
      throw new Error("Cada percentual precisa ser um inteiro entre 0 e 100.");
    }
  }
  if (needs + wants + savings !== 100) {
    throw new Error("Os percentuais precisam somar 100.");
  }
}

/** Reparte a renda em centavos. O resto da divisão inteira fica na poupança, para a soma fechar. */
export function splitIncome(incomeCents: number, needsPct: number, wantsPct: number, savingsPct: number) {
  assertPercents(needsPct, wantsPct, savingsPct);
  const needs = Math.floor((incomeCents * needsPct) / 100);
  const wants = Math.floor((incomeCents * wantsPct) / 100);
  const savings = incomeCents - needs - wants;
  return { needs, wants, savings };
}

export function suggestCategoryBudget(opts: {
  fixedCents: number | null;
  history: number[];
  bucketBudgetCents: number;
  categoriesInBucket: number;
}): number {
  if (opts.fixedCents != null && opts.fixedCents > 0) return opts.fixedCents;
  const history = opts.history.filter((n) => n > 0);
  if (history.length > 0) {
    const sum = history.reduce((acc, n) => acc + n, 0);
    return Math.floor((sum + Math.floor(history.length / 2)) / history.length);
  }
  if (opts.categoriesInBucket <= 0) return 0;
  return Math.floor(opts.bucketBudgetCents / opts.categoriesInBucket);
}

/**
 * Disponível = renda − fixos − parcelas.
 * Sobra = renda − fixos − parcelas − variável já gasto.
 * O variável não inclui o que já foi atribuído aos fixos da mesma categoria, nem parcela.
 * Fixos entram no balde da categoria. Projeção usa a média diária do variável até hoje.
 */
export function computePlan(input: PlanInput): PlanResult {
  assertPercents(input.needsPct, input.wantsPct, input.savingsPct);
  const incomeSource = input.informedIncomeCents != null ? "plan" : "transactions";
  const incomeCents = input.informedIncomeCents ?? input.transactionIncomeCents;
  const shares = splitIncome(incomeCents, input.needsPct, input.wantsPct, input.savingsPct);

  const installmentCents = input.transactions
    .filter((tx) => tx.installment && tx.spendCents > 0)
    .reduce((acc, tx) => acc + tx.spendCents, 0);

  const rest = input.transactions.filter((tx) => !tx.installment);
  const byCat = new Map<string, number>();
  for (const tx of rest) {
    byCat.set(tx.categoryId, (byCat.get(tx.categoryId) ?? 0) + tx.spendCents);
  }
  let allocated = 0;
  for (const fixed of input.fixedExpenses) {
    const avail = byCat.get(fixed.categoryId) ?? 0;
    const take = Math.min(fixed.amountCents, Math.max(0, avail));
    allocated += take;
    byCat.set(fixed.categoryId, avail - take);
  }
  const fixedCents = input.fixedExpenses.reduce((acc, f) => acc + f.amountCents, 0);
  const restSpend = rest.reduce((acc, tx) => acc + tx.spendCents, 0);
  const variableCents = Math.max(0, restSpend - allocated);
  const availableCents = incomeCents - fixedCents - installmentCents;
  const remainingCents = availableCents - variableCents;

  const day = Math.max(0, input.dayOfMonth);
  const projectedVariableCents =
    day <= 0 ? variableCents : Math.floor((variableCents * input.daysInMonth + Math.floor(day / 2)) / day);
  const projectedRemainingCents = availableCents - projectedVariableCents;

  const spent: Record<Bucket, number> = { needs: 0, wants: 0, savings: 0 };
  for (const tx of input.transactions) {
    if (!tx.bucket || tx.spendCents === 0) continue;
    spent[tx.bucket] += tx.spendCents;
  }

  const buckets: PlanResult["buckets"] = {
    needs: { pct: input.needsPct, budgetCents: shares.needs, spentCents: spent.needs },
    wants: { pct: input.wantsPct, budgetCents: shares.wants, spentCents: spent.wants },
    savings: { pct: input.savingsPct, budgetCents: shares.savings, spentCents: spent.savings },
  };

  const spentByCat = new Map<string, number>();
  for (const tx of input.transactions) {
    spentByCat.set(tx.categoryId, (spentByCat.get(tx.categoryId) ?? 0) + tx.spendCents);
  }
  const alerts: PlanAlert[] = [];
  for (const budget of input.budgets) {
    if (budget.limitCents <= 0) continue;
    const spentCents = spentByCat.get(budget.categoryId) ?? 0;
    if (spentCents * 100 >= budget.limitCents * 80) {
      alerts.push({
        type: "budget_80",
        categoryId: budget.categoryId,
        spentCents,
        limitCents: budget.limitCents,
      });
    }
    if (spentCents * 100 >= budget.limitCents * 100) {
      alerts.push({
        type: "budget_100",
        categoryId: budget.categoryId,
        spentCents,
        limitCents: budget.limitCents,
      });
    }
  }
  (Object.keys(buckets) as Bucket[]).forEach((bucket) => {
    const item = buckets[bucket];
    if (item.budgetCents > 0 && item.spentCents > item.budgetCents) {
      alerts.push({
        type: "bucket_over",
        bucket,
        spentCents: item.spentCents,
        limitCents: item.budgetCents,
      });
    }
  });

  return {
    incomeCents,
    incomeSource,
    fixedCents,
    installmentCents,
    variableCents,
    availableCents,
    remainingCents,
    projectedVariableCents,
    projectedRemainingCents,
    buckets,
    alerts,
  };
}
