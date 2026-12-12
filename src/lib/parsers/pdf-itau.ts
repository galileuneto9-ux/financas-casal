import * as nodeModule from "node:module";
import { pathToFileURL } from "node:url";
import { parseFlexibleDate } from "@/lib/dates";
import { parseMoneyToCents } from "@/lib/money";
import { normalizeForMatch, stripDiacritics } from "@/lib/normalize";
import type { ParsedRow, ParsedStatement } from "@/lib/parsers/types";

function pdfWorkerHref(): string {
  const namespace = nodeModule as { createRequire?: (from: string) => NodeRequire; default?: { createRequire?: (from: string) => NodeRequire } };
  const create = namespace.createRequire ?? namespace.default?.createRequire;
  if (typeof create !== "function") {
    throw new Error("createRequire indisponível no bundle do servidor.");
  }
  const fromPackage = create(`${process.cwd()}/package.json`);
  const id = "pdfjs-dist/" + "legacy/build/pdf.worker.mjs";
  const resolved = fromPackage["resolve"](id);
  return pathToFileURL(resolved).href;
}

export type PdfTextItem = { str: string; x: number; y: number };

type ColName = "date" | "type" | "desc" | "amount" | "balance";
type Cells = Record<ColName, string>;

const EMPTY: Cells = { date: "", type: "", desc: "", amount: "", balance: "" };

export function parseItauCheckingItems(pages: PdfTextItem[][]): ParsedStatement {
  const cellLines: Cells[] = [];
  const textLines: string[] = [];
  for (const page of pages) {
    const lines = clusterLines(page);
    let cols: { name: ColName; x: number }[] | null = null;
    for (const line of lines) {
      const joined = line.map((item) => item.str).join(" ");
      textLines.push(joined);
      if (isFooter(joined)) {
        cols = null;
        break;
      }
      if (isHeader(joined)) {
        cols = headerColumns(line);
        continue;
      }
      if (!cols) continue;
      cellLines.push(assignItems(line, cols));
    }
  }
  return statementFromCells(cellLines, textLines.join("\n"));
}

/**
 * Texto no estilo `pdftotext -layout`.
 * O cabeçalho (relido a cada página, porque a largura muda) marca onde começa a descrição.
 * Valor e saldo são os números à direita: o valor costuma estar alinhado à direita da coluna.
 */
export function parseItauLayoutText(text: string): ParsedStatement {
  const pages = text.replace(/\f/g, "\n\f\n").split("\f");
  const cellLines: Cells[] = [];
  for (const page of pages) {
    const lines = page.split(/\r?\n/);
    let descAt: number | null = null;
    for (const line of lines) {
      if (isFooter(line)) break;
      if (isHeader(line)) {
        descAt = descriptionColumn(line);
        continue;
      }
      if (descAt == null || !line.trim()) continue;
      cellLines.push(cellsFromLayoutLine(line, descAt));
    }
  }
  return statementFromCells(cellLines, text);
}

export async function parseItauCheckingPdf(data: Uint8Array): Promise<ParsedStatement> {
  const pages = await extractPdfPages(data);
  return parseItauCheckingItems(pages);
}

export async function extractPdfPages(data: Uint8Array): Promise<PdfTextItem[][]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerHref();
  const doc = await pdfjs
    .getDocument({ data, useSystemFonts: true, disableFontFace: true } as Parameters<typeof pdfjs.getDocument>[0])
    .promise;
  const pages: PdfTextItem[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const items: PdfTextItem[] = [];
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      items.push({ str: item.str, x: item.transform[4], y: item.transform[5] });
    }
    pages.push(items);
  }
  return pages;
}

function statementFromCells(cellLines: Cells[], metaText: string): ParsedStatement {
  const rows: ParsedRow[] = [];
  let current: { date: string; type: string; desc: string; amount: string | null } | null = null;

  const commit = () => {
    if (!current) return;
    const signed = current.amount ? parseMoneyToCents(current.amount) : null;
    const descriptionRaw = joinDesc(current.type, current.desc) || "(sem descrição)";
    const reasons: string[] = [];
    if (!current.date || current.date === "1970-01-01") reasons.push("data ausente");
    if (signed == null || signed === 0) reasons.push("valor ausente");
    if (descriptionRaw === "(sem descrição)") reasons.push("descrição ausente");
    rows.push({
      postedAt: current.date,
      signedCents: signed ?? 0,
      descriptionRaw,
      externalId: null,
      suspicious: reasons.length > 0,
      suspiciousReason: reasons.length ? reasons.join(", ") : null,
    });
    current = null;
  };

  for (const cells of cellLines) {
    const date = cells.date.match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? "";
    const amount = findMoney(cells.amount);
    const balanceOnly = Boolean(date) && !amount && Boolean(findMoney(cells.balance)) && !cells.type && !cells.desc;
    if (balanceOnly) continue;
    if (date) {
      commit();
      current = {
        date: parseFlexibleDate(date) ?? "1970-01-01",
        type: cells.type,
        desc: cells.desc,
        amount,
      };
      continue;
    }
    if (current && (cells.type || cells.desc || amount)) {
      current = {
        ...current,
        type: joinDesc(current.type, cells.type),
        desc: joinDesc(current.desc, cells.desc),
        amount: current.amount ?? amount,
      };
    }
  }
  commit();

  const meta = readMeta(metaText);
  return {
    fileKind: "itau_conta_pdf",
    rows,
    balanceCents: meta.balanceCents,
    balanceAt: meta.periodTo,
    periodFrom: meta.periodFrom,
    periodTo: meta.periodTo,
    holderName: meta.holderName,
    branch: meta.branch,
    accountNumber: meta.accountNumber,
    accountKindHint: "checking",
  };
}

function joinDesc(a: string, b: string): string {
  return [a, b].map((s) => s.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function findMoney(value: string): string | null {
  const match = value.match(/-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+,\d{2}/);
  return match ? match[0] : null;
}

function clusterLines(items: PdfTextItem[]): PdfTextItem[][] {
  const sorted = [...items].filter((item) => item.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PdfTextItem[][] = [];
  for (const item of sorted) {
    const last = lines[lines.length - 1];
    if (!last || Math.abs(last[0].y - item.y) > 2.5) lines.push([item]);
    else last.push(item);
  }
  for (const line of lines) line.sort((a, b) => a.x - b.x);
  return lines;
}

function isHeader(text: string): boolean {
  const n = normalizeForMatch(text);
  return n.includes("DATA") && n.includes("LANCAMENTO") && n.includes("VALOR") && n.includes("SALDO");
}

function isFooter(text: string): boolean {
  const n = normalizeForMatch(text);
  return (
    n.startsWith("POSICAO CONSOLIDADA") ||
    n.startsWith("INFORMACOES ADICIONAIS") ||
    n === "AVISO" ||
    n.startsWith("OS SALDOS ACIMA")
  );
}

function headerColumns(line: PdfTextItem[]): { name: ColName; x: number }[] {
  const cols: { name: ColName; x: number }[] = [];
  for (const item of line) {
    const n = normalizeForMatch(item.str);
    if (n === "DATA" || n.startsWith("DATA ")) cols.push({ name: "date", x: item.x });
    else if (n.includes("LANCAMENTO")) cols.push({ name: "type", x: item.x });
    else if (n.startsWith("DESCRI")) cols.push({ name: "desc", x: item.x });
    else if (n.startsWith("VALOR")) cols.push({ name: "amount", x: item.x });
    else if (n.startsWith("SALDO")) cols.push({ name: "balance", x: item.x });
  }
  return cols;
}

function assignItems(line: PdfTextItem[], cols: { name: ColName; x: number }[]): Cells {
  const sorted = [...cols].sort((a, b) => a.x - b.x);
  const buckets: Record<ColName, PdfTextItem[]> = {
    date: [],
    type: [],
    desc: [],
    amount: [],
    balance: [],
  };
  for (const item of line) {
    let chosen = sorted[0];
    for (const col of sorted) {
      if (col.x <= item.x + 8) chosen = col;
    }
    if (!chosen) continue;
    buckets[chosen.name].push(item);
  }
  const cells: Cells = { ...EMPTY };
  for (const name of Object.keys(buckets) as ColName[]) {
    const ordered = buckets[name].sort((a, b) => b.y - a.y || a.x - b.x);
    cells[name] = ordered.map((item) => item.str.trim()).filter(Boolean).join(" ");
  }
  return cells;
}

function descriptionColumn(line: string): number {
  const match = /Descri[cç][aã]o/i.exec(line);
  return match?.index ?? 40;
}

function cellsFromLayoutLine(line: string, descAt: number): Cells {
  const dateMatch = /^\s*(\d{2}\/\d{2}\/\d{4})/.exec(line);
  const moneys = [...line.matchAll(/-?\d{1,3}(?:\.\d{3})*,\d{2}/g)];
  let amount = "";
  let balance = "";
  if (moneys.length >= 2) {
    amount = moneys[moneys.length - 2][0];
    balance = moneys[moneys.length - 1][0];
  } else if (moneys.length === 1) {
    const betweenStart = dateMatch ? dateMatch[0].length : 0;
    const between = line.slice(betweenStart, moneys[0].index).trim();
    if (!between && dateMatch) balance = moneys[0][0];
    else amount = moneys[0][0];
  }

  let middle = line;
  for (const money of [...moneys].reverse()) {
    const index = money.index ?? 0;
    middle = middle.slice(0, index) + " ".repeat(money[0].length) + middle.slice(index + money[0].length);
  }
  if (dateMatch) {
    middle = " ".repeat(dateMatch[0].length) + middle.slice(dateMatch[0].length);
  }
  const splitAt = Math.min(Math.max(descAt, 0), middle.length);
  return {
    date: dateMatch?.[1] ?? "",
    type: middle.slice(0, splitAt).trim(),
    desc: middle.slice(splitAt).trim(),
    amount,
    balance,
  };
}

function readMeta(metaText: string) {
  const lines = metaText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const blob = stripDiacritics(lines.join("\n")).toUpperCase();
  let balanceCents: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    if (/saldo em conta/i.test(stripDiacritics(lines[i]))) {
      const same = lines[i].match(/R\$\s*(-?\d{1,3}(?:\.\d{3})*,\d{2})/);
      const next = lines[i + 1]?.match(/R\$\s*(-?\d{1,3}(?:\.\d{3})*,\d{2})/);
      const raw = same?.[1] ?? next?.[1];
      if (raw) balanceCents = parseMoneyToCents(raw);
      break;
    }
  }
  const period = blob.match(/PERIODO DE VISUALIZACAO:\s*(\d{2}\/\d{2}\/\d{4})\s+ATE\s+(\d{2}\/\d{2}\/\d{4})/);
  const account = blob.match(/AGENCIA:\s*(\d+)\s+CONTA:\s*([0-9.\-]+)/);
  let holderName: string | null = null;
  const cpfIndex = lines.findIndex((line) => /CPF:/i.test(line));
  if (cpfIndex > 0) holderName = lines[cpfIndex - 1].replace(/\s+/g, " ").trim() || null;
  return {
    balanceCents,
    periodFrom: period ? parseFlexibleDate(period[1]) : null,
    periodTo: period ? parseFlexibleDate(period[2]) : null,
    branch: account?.[1] ?? null,
    accountNumber: account?.[2] ?? null,
    holderName,
  };
}
