const SAO_PAULO = "America/Sao_Paulo";

export function todayInSaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function currentMonth(today = todayInSaoPaulo()): string {
  return today.slice(0, 7);
}

export function monthStart(month: string): string {
  return `${month}-01`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function daysInMonthKey(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return daysInMonth(y, m);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  return `${yy}-${mm}`;
}

export function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function formatMonthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const label = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return label;
}

export function dayOfMonth(iso: string): number {
  return Number(iso.slice(8, 10));
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

/** Diferença em dias de calendário (a - b), sem fuso. */
export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  const ua = Date.UTC(ay, am - 1, ad);
  const ub = Date.UTC(by, bm - 1, bd);
  return Math.round((ua - ub) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return validIso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return validIso(Number(m[3]), Number(m[2]), Number(m[1]));
  m = s.match(/^(\d{2})-(\d{2})-(\d{4})/);
  if (m) return validIso(Number(m[3]), Number(m[2]), Number(m[1]));
  m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return validIso(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

function validIso(y: number, m: number, d: number): string | null {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (d > daysInMonth(y, m)) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function daysUntilNextDue(today: string, dueDay: number): number {
  const [y, m, d] = today.split("-").map(Number);
  const dim = daysInMonth(y, m);
  const day = Math.min(Math.max(dueDay, 1), dim);
  if (d <= day) {
    return day - d;
  }
  let ny = y;
  let nm = m + 1;
  if (nm > 12) {
    nm = 1;
    ny += 1;
  }
  const nextDim = daysInMonth(ny, nm);
  const nextDay = Math.min(dueDay, nextDim);
  const target = `${ny}-${String(nm).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}`;
  return diffDays(target, today);
}
