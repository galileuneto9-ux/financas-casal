import { parseFlexibleDate } from "@/lib/dates";
import type { FileKind } from "@/lib/domain";
import { parseMoneyToCents } from "@/lib/money";
import { normalizeForMatch } from "@/lib/normalize";
import type { ParsedRow, ParsedStatement } from "@/lib/parsers/types";

export function parseCsvText(text: string, forcedKind?: FileKind): ParsedStatement {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const delimiter = sniffDelimiter(clean);
  const table = parseTable(clean, delimiter).filter((row) => row.some((cell) => cell.trim()));
  if (table.length < 2) {
    return empty(forcedKind ?? "itau_card_csv");
  }
  const header = table[0].map((cell) => normalizeForMatch(cell));
  const kind = forcedKind ?? detectCsvKind(header);
  const rows = table.slice(1);

  if (kind === "nubank_conta_csv") {
    return finish(kind, rows.map((row) => fromIndexes(row, header, {
      date: ["DATA"],
      amount: ["VALOR"],
      id: ["IDENTIFICADOR"],
      description: ["DESCRICAO"],
    })));
  }
  if (kind === "nubank_card_csv") {
    return finish(kind, rows.map((row) => invertNubankCardSign(fromIndexes(row, header, {
      date: ["DATE", "DATA"],
      amount: ["AMOUNT", "VALOR"],
      id: [],
      description: ["TITLE", "DESCRICAO"],
    }))), "credit_card");
  }
  return finish(kind, rows.map((row) => fromIndexes(row, header, {
    date: ["DATA", "DATE"],
    amount: ["VALOR", "AMOUNT"],
    id: ["IDENTIFICADOR", "ID"],
    description: ["LANCAMENTO", "DESCRICAO", "ESTABELECIMENTO", "TITLE", "HISTORICO"],
  })), "credit_card");
}

export function detectCsvKind(header: string[]): FileKind {
  const joined = header.join(" | ");
  if (header.includes("IDENTIFICADOR") && header.includes("DATA") && header.includes("VALOR")) {
    return "nubank_conta_csv";
  }
  if (header.includes("DATE") && header.includes("TITLE") && header.includes("AMOUNT")) {
    return "nubank_card_csv";
  }
  if (joined.includes("DATA") && (joined.includes("VALOR") || joined.includes("AMOUNT"))) {
    return "itau_card_csv";
  }
  return "itau_card_csv";
}

/** No CSV do cartão Nubank a compra vem positiva e o pagamento/estorno, negativo. */
function invertNubankCardSign(row: ParsedRow): ParsedRow {
  return { ...row, signedCents: -row.signedCents };
}

function fromIndexes(
  row: string[],
  header: string[],
  wanted: { date: string[]; amount: string[]; id: string[]; description: string[] },
): ParsedRow {
  const date = cell(row, header, wanted.date);
  const amount = cell(row, header, wanted.amount);
  const description = cell(row, header, wanted.description);
  const externalId = cell(row, header, wanted.id);
  const postedAt = date ? parseFlexibleDate(date) : null;
  const signed = amount ? parseMoneyToCents(amount) : null;
  const reasons: string[] = [];
  if (!postedAt) reasons.push("data ausente");
  if (signed == null) reasons.push("valor ausente");
  if (!description?.trim()) reasons.push("descrição ausente");
  return {
    postedAt: postedAt ?? "1970-01-01",
    signedCents: signed ?? 0,
    descriptionRaw: description?.trim() || "(sem descrição)",
    externalId: externalId?.trim() || null,
    suspicious: reasons.length > 0,
    suspiciousReason: reasons.length ? reasons.join(", ") : null,
  };
}

function cell(row: string[], header: string[], names: string[]): string | null {
  for (const name of names) {
    const index = header.findIndex((h) => h === name || h.startsWith(`${name} `));
    if (index >= 0 && row[index] != null) return row[index];
  }
  return null;
}

function finish(
  fileKind: FileKind,
  rows: ParsedRow[],
  accountKindHint: ParsedStatement["accountKindHint"] = "checking",
): ParsedStatement {
  return {
    fileKind,
    rows,
    balanceCents: null,
    balanceAt: null,
    periodFrom: null,
    periodTo: null,
    holderName: null,
    branch: null,
    accountNumber: null,
    accountKindHint,
  };
}

function empty(fileKind: FileKind): ParsedStatement {
  return finish(fileKind, []);
}

export function sniffDelimiter(text: string): "," | ";" {
  const line = text.split("\n").find((l) => l.trim()) ?? "";
  const commas = countSep(line, ",");
  const semis = countSep(line, ";");
  return semis > commas ? ";" : ",";
}

function countSep(line: string, sep: string): number {
  let n = 0;
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === sep) n += 1;
  }
  return n;
}

export function parseTable(text: string, delimiter: "," | ";"): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (ch === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows;
}
