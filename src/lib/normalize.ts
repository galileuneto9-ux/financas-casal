const PREFIXES = [
  "PAGAMENTO DE PIX QR CODE",
  "PAGAMENTO DE PIX QR",
  "COMPRA NO DEBITO",
  "COMPRA NO CREDITO",
  "COMPRA COM CARTAO",
  "PAGAMENTO DE PIX",
  "PIX ENVIADO",
  "PIX RECEBIDO",
  "TED ENVIADO",
  "TED RECEBIDO",
  "TED",
  "DOC ENVIADO",
  "DOC",
  "TRANSFERENCIA PIX",
  "ENVIO DE PIX",
  "ENVIO PIX",
].sort((a, b) => b.length - a.length);

export function stripDiacritics(input: string): string {
  return input.normalize("NFD").replace(/\p{M}/gu, "");
}

/** Maiúsculas, sem acento, pontuação vira espaço. */
export function normalizeForMatch(input: string): string {
  return stripDiacritics(input)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type PreparedDescription = {
  clean: string;
  installmentNo: number | null;
  installmentTotal: number | null;
};

/**
 * Descrição pronta para casar regra e deduplicar:
 * tira prefixo de meio de pagamento, data, número longo, sufixo de parcela e LTDA/S.A.
 */
export function prepareDescription(raw: string): PreparedDescription {
  let s = stripDiacritics(raw).toUpperCase();
  const inst = pullInstallment(s);
  s = inst.rest;
  s = s.replace(/\bS\/A\b/g, " ").replace(/\bS\.A\.?\b/g, " ");
  s = s.replace(/[^A-Z0-9]+/g, " ").replace(/\s+/g, " ").trim();
  s = stripPrefixes(s);
  s = s.replace(/\b\d{2} \d{2} \d{4}\b/g, " ");
  s = s.replace(/\b\d{2} \d{2} \d{2}\b/g, " ");
  s = s.replace(/\b\d{5,}\b/g, " ");
  s = s.replace(/\b(LTDA|EIRELI|EPP|ME|SA)\b/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  return {
    clean: s,
    installmentNo: inst.no,
    installmentTotal: inst.total,
  };
}

function stripPrefixes(s: string): string {
  let cur = s;
  for (let i = 0; i < 4; i++) {
    let hit = false;
    for (const p of PREFIXES) {
      const np = normalizeForMatch(p);
      if (cur === np) {
        cur = "";
        hit = true;
        break;
      }
      if (cur.startsWith(`${np} `)) {
        cur = cur.slice(np.length).trim();
        hit = true;
        break;
      }
    }
    if (!hit) break;
  }
  return cur;
}

function pullInstallment(s: string): { rest: string; no: number | null; total: number | null } {
  const patterns = [
    /\bPARCELA\s+(\d{1,2})\s+DE\s+(\d{1,2})\b/,
    /\bPARC(?:ELA)?\s+(\d{1,2})\s*\/\s*(\d{1,2})\b/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (!m) continue;
    const no = Number(m[1]);
    const total = Number(m[2]);
    if (total < 2 || total > 48 || no < 1 || no > total) continue;
    return { rest: s.replace(m[0], " "), no, total };
  }
  return { rest: s, no: null, total: null };
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const FORCE_WORD = new Set([
  "MERCADO",
  "BAR",
  "99",
  "DIA",
  "MAX",
  "GOL",
  "TIM",
  "OI",
  "EXTRA",
  "UBER",
]);

export function isAmbiguousPattern(pattern: string): boolean {
  const n = normalizeForMatch(pattern);
  if (!n) return false;
  if (FORCE_WORD.has(n)) return true;
  const tokens = n.split(" ");
  return tokens.length === 1 && tokens[0].length <= 3;
}
