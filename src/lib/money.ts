/** Valores sempre em centavos inteiros. Nada de ponto flutuante. */

export function formatBRL(cents: number, hidden = false): string {
  if (hidden) return "R$ ••••";
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100);
  const frac = abs % 100;
  const grouped = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}R$ ${grouped},${frac.toString().padStart(2, "0")}`;
}

export function formatBRLCompact(cents: number, hidden = false): string {
  if (hidden) return "••••";
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100);
  const frac = abs % 100;
  const grouped = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${grouped},${frac.toString().padStart(2, "0")}`;
}

/**
 * Converte texto pt-BR ou en-US para centavos com sinal.
 * "1.234,56" → 123456; "-32,90" → -3290; "1200.00" → 120000.
 */
export function parseMoneyToCents(raw: string): number | null {
  let s = raw.trim().replace(/\s/g, "").replace(/R\$/gi, "");
  if (!s) return null;
  let neg = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-") || s.startsWith("−")) {
    neg = true;
    s = s.slice(1);
  }
  if (s.endsWith("-")) {
    neg = true;
    s = s.slice(0, -1);
  }
  if (!/^\d{1,3}(?:[.\s]\d{3})*(?:[.,]\d{1,2})?$|^\d+(?:[.,]\d{1,2})?$/.test(s.replace(/\s/g, ""))) {
    return null;
  }
  s = s.replace(/\s/g, "");
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let reais: string;
  let frac = "00";
  if (lastComma >= 0 && lastDot >= 0) {
    const decSep = lastComma > lastDot ? "," : ".";
    const idx = s.lastIndexOf(decSep);
    reais = s.slice(0, idx).replace(/[.,]/g, "");
    frac = s.slice(idx + 1);
  } else if (lastComma >= 0) {
    const after = s.slice(lastComma + 1);
    if (after.length <= 2) {
      reais = s.slice(0, lastComma).replace(/\./g, "");
      frac = after;
    } else {
      reais = s.replace(/,/g, "");
    }
  } else if (lastDot >= 0) {
    const after = s.slice(lastDot + 1);
    if (after.length <= 2) {
      reais = s.slice(0, lastDot).replace(/,/g, "");
      frac = after;
    } else {
      reais = s.replace(/\./g, "");
    }
  } else {
    reais = s;
  }
  if (!/^\d+$/.test(reais) || !/^\d{1,2}$/.test(frac)) return null;
  const cents = Number(reais) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return neg ? -cents : cents;
}

/** OFX usa ponto decimal: "-32.90" ou "1,234.56". */
export function parseDotDecimalToCents(raw: string): number | null {
  let s = raw.trim().replace(/\s/g, "");
  if (!s) return null;
  let neg = false;
  if (s.startsWith("-") || s.startsWith("−")) {
    neg = true;
    s = s.slice(1);
  }
  s = s.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [reais, frac = ""] = s.split(".");
  const cents = Number(reais) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return neg ? -cents : cents;
}

export function absCents(signed: number): number {
  return Math.abs(signed);
}

export function directionOf(signed: number): "in" | "out" {
  return signed < 0 ? "out" : "in";
}

/** Soma só saldos conhecidos. null não vira zero. Sem nenhum saldo, devolve null. */
export function informedBalanceTotal(cents: (number | null)[]): number | null {
  const known = cents.filter((value): value is number => value != null);
  if (known.length === 0) return null;
  return known.reduce((sum, value) => sum + value, 0);
}
