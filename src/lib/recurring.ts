import { stripDiacritics } from "@/lib/normalize";

export type RecurringTx = {
  merchantKey: string;
  postedAt: string;
  amountCents: number;
  subscriptionRule: boolean;
  categoryId: string | null;
  installmentTotal?: number | null;
};

export type RecurringHit = {
  merchantKey: string;
  categoryId: string | null;
  avgCents: number;
  lastCents: number;
  lastSeen: string;
  months: number;
  dayOfMonth: number;
  confirm: boolean;
  priceUp: boolean;
};

type MonthPoint = {
  month: string;
  postedAt: string;
  day: number;
  amount: number;
  categoryId: string | null;
  subscription: boolean;
};

/** Junta a mesma cobrança quando o banco muda sufixo: asterisco, IOF, data ou código. */
export function recurringMerchantKey(raw: string): string {
  let s = stripDiacritics(raw).toUpperCase();
  s = s.replace(/\bPARCELA\s+\d{1,2}\s+DE\s+\d{1,2}\b/g, " ");
  s = s.replace(/\bPARC(?:ELA)?\s+\d{1,2}\s*\/\s*\d{1,2}\b/g, " ");
  s = s.replace(/[-–]\s*\d{1,2}\s*\/\s*\d{1,2}\b/g, " ");
  s = s.replace(/\b\d{1,2}\s*\/\s*\d{1,2}(?:\s*\/\s*\d{2,4})?\b/g, " ");
  s = s.replace(/[^A-Z0-9]+/g, " ");
  s = s.replace(/\b\d{2}\s+\d{2}\s+\d{2,4}\b/g, " ");
  s = s.replace(/\b\d{4,}\b/g, " ");
  s = s.replace(/\bIOF\b/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

export function detectRecurring(rows: RecurringTx[]): RecurringHit[] {
  const groups = new Map<string, RecurringTx[]>();
  for (const row of rows) {
    const key = recurringMerchantKey(row.merchantKey);
    if (!key || row.amountCents <= 0) continue;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  const found: RecurringHit[] = [];
  for (const [merchantKey, list] of groups) {
    const byMonth = new Map<string, MonthPoint>();
    for (const row of list) {
      const month = row.postedAt.slice(0, 7);
      const day = Number(row.postedAt.slice(8, 10));
      const prev = byMonth.get(month);
      if (!prev || row.postedAt >= prev.postedAt) {
        byMonth.set(month, {
          month,
          postedAt: row.postedAt,
          day,
          amount: row.amountCents,
          categoryId: row.categoryId,
          subscription: row.subscriptionRule || prev?.subscription || false,
        });
      } else if (row.subscriptionRule) {
        prev.subscription = true;
      }
    }
    const points = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
    if (points.length === 0) continue;
    const streak = trailingStreak(points);
    const subscription = points.some((p) => p.subscription);
    const installment = list.some((row) => (row.installmentTotal ?? 0) >= 3);
    if (streak.length < 3 && !subscription && !installment) continue;
    const window = streak.length >= 3 ? streak : points;
    const avg = average(window.map((p) => p.amount));
    const last = window[window.length - 1];
    const prev = window.slice(0, -1);
    const prevAvg = prev.length ? average(prev.map((p) => p.amount)) : avg;
    const priceUp = prev.length > 0 && last.amount * 100 > prevAvg * 115;
    found.push({
      merchantKey,
      categoryId: last.categoryId,
      avgCents: avg,
      lastCents: last.amount,
      lastSeen: lastDate(list),
      months: window.length,
      dayOfMonth: median(window.map((p) => p.day)),
      confirm: streak.length < 3,
      priceUp,
    });
  }
  return found.sort((a, b) => b.lastCents - a.lastCents);
}

export function mergeRecurringStatus(
  existing: "active" | "cancelled" | "ignored" | null,
): "active" | "cancelled" | "ignored" {
  if (existing === "cancelled" || existing === "ignored") return existing;
  return "active";
}

function trailingStreak(points: MonthPoint[]): MonthPoint[] {
  const streak: MonthPoint[] = [points[points.length - 1]];
  for (let i = points.length - 2; i >= 0; i--) {
    if (monthIndex(points[i + 1].month) - monthIndex(points[i].month) !== 1) break;
    const candidate = [points[i], ...streak];
    if (!tolerant(candidate)) break;
    streak.unshift(points[i]);
  }
  return tolerant(streak) ? streak : [points[points.length - 1]];
}

function tolerant(points: MonthPoint[]): boolean {
  const days = points.map((p) => p.day);
  const amounts = points.map((p) => p.amount);
  const minA = Math.min(...amounts);
  const maxA = Math.max(...amounts);
  if (Math.max(...days) - Math.min(...days) > 4) return false;
  if (minA <= 0) return false;
  return maxA * 100 <= minA * 115;
}

function monthIndex(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return y * 12 + (m - 1);
}

function average(values: number[]): number {
  const sum = values.reduce((acc, n) => acc + n, 0);
  return Math.floor((sum + Math.floor(values.length / 2)) / values.length);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function lastDate(list: RecurringTx[]): string {
  return list.map((r) => r.postedAt).sort().at(-1) ?? "";
}
