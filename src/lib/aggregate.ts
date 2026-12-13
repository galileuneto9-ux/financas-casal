import type { TxKind } from "@/lib/domain";

export type AggTx = {
  id: string;
  postedAt: string;
  amountCents: number;
  direction: "in" | "out";
  kind: TxKind;
  categoryId: string;
  excluded: boolean;
  installmentTotal: number | null;
};

export type AggSplit = {
  transactionId: string;
  categoryId: string;
  amountCents: number;
};

/** Positivo = gasto. Estorno abate. Transferência, fatura e investimento ficam de fora. */
export function spendContribution(tx: AggTx): number {
  if (tx.excluded) return 0;
  if (tx.kind === "spend" || tx.kind === "fee") {
    return tx.direction === "out" ? tx.amountCents : -tx.amountCents;
  }
  if (tx.kind === "refund") {
    return tx.direction === "in" ? -tx.amountCents : tx.amountCents;
  }
  return 0;
}

export function incomeContribution(tx: AggTx): number {
  if (tx.excluded) return 0;
  if (tx.kind === "income" && tx.direction === "in") return tx.amountCents;
  return 0;
}

export function categorySpend(txs: AggTx[], splits: AggSplit[] = []): Map<string, number> {
  const byTx = new Map<string, AggSplit[]>();
  for (const split of splits) {
    const list = byTx.get(split.transactionId) ?? [];
    list.push(split);
    byTx.set(split.transactionId, list);
  }
  const totals = new Map<string, number>();
  const add = (id: string, cents: number) => totals.set(id, (totals.get(id) ?? 0) + cents);

  for (const tx of txs) {
    const contrib = spendContribution(tx);
    if (contrib === 0) continue;
    const parts = byTx.get(tx.id);
    if (parts && parts.length >= 2 && tx.kind === "spend" && tx.direction === "out") {
      const sum = parts.reduce((acc, p) => acc + p.amountCents, 0);
      if (sum === tx.amountCents) {
        let assigned = 0;
        parts.forEach((p, index) => {
          const share = index === parts.length - 1 ? contrib - assigned : Math.round((contrib * p.amountCents) / sum);
          assigned += share;
          add(p.categoryId, share);
        });
        continue;
      }
    }
    add(tx.categoryId, contrib);
  }
  return totals;
}

export function cashFlow(txs: AggTx[]): { inflowCents: number; outflowCents: number; netCents: number } {
  let inflowCents = 0;
  let netSpend = 0;
  for (const tx of txs) {
    inflowCents += incomeContribution(tx);
    netSpend += spendContribution(tx);
  }
  const outflowCents = Math.max(0, netSpend);
  return { inflowCents, outflowCents, netCents: inflowCents - outflowCents };
}

/** Percentuais inteiros que somam 100. Método do maior resto, só inteiros. */
export function percentShares(values: number[]): number[] {
  const total = values.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (total <= 0) return values.map(() => 0);
  const floors = values.map((v) => (v <= 0 ? 0 : Math.floor((v * 100) / total)));
  let rest = 100 - floors.reduce((acc, v) => acc + v, 0);
  const order = values
    .map((v, i) => ({ i, rem: v <= 0 ? -1 : (v * 100) % total }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  const out = [...floors];
  for (const item of order) {
    if (rest <= 0) break;
    if (values[item.i] <= 0) continue;
    out[item.i] += 1;
    rest -= 1;
  }
  return out;
}

export function cumulativeSpend(txs: AggTx[], month: string): number[] {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const perDay = new Array<number>(days).fill(0);
  for (const tx of txs) {
    if (!tx.postedAt.startsWith(month)) continue;
    const day = Number(tx.postedAt.slice(8, 10));
    if (day < 1 || day > days) continue;
    perDay[day - 1] += spendContribution(tx);
  }
  const curve: number[] = [];
  let run = 0;
  for (const value of perDay) {
    run += value;
    curve.push(run);
  }
  return curve;
}
