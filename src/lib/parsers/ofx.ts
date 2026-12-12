import { parseFlexibleDate } from "@/lib/dates";
import { parseDotDecimalToCents } from "@/lib/money";
import type { ParsedRow, ParsedStatement } from "@/lib/parsers/types";

export function parseOfx(text: string): ParsedStatement {
  const source = text.replace(/^\uFEFF/, "");
  const upper = source.toUpperCase();
  const card = upper.includes("<CREDITCARDMSGSRSV1>") || upper.includes("<CCSTMTRS>");
  const blocks = splitTransactions(source);
  const rows: ParsedRow[] = blocks.map((block) => {
    const amountRaw = field(block, "TRNAMT");
    const dateRaw = field(block, "DTPOSTED") ?? field(block, "DTUSER");
    const fitid = field(block, "FITID");
    const name = field(block, "NAME");
    const memo = field(block, "MEMO");
    const description = [name, memo].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    const signed = amountRaw == null ? null : parseDotDecimalToCents(amountRaw);
    const postedAt = dateRaw ? parseFlexibleDate(dateRaw.slice(0, 8)) : null;
    const reasons: string[] = [];
    if (!postedAt) reasons.push("data ausente");
    if (signed == null) reasons.push("valor ausente");
    if (!description) reasons.push("descrição ausente");
    return {
      postedAt: postedAt ?? "1970-01-01",
      signedCents: signed ?? 0,
      descriptionRaw: description || "(sem descrição)",
      externalId: fitid || null,
      suspicious: reasons.length > 0,
      suspiciousReason: reasons.length ? reasons.join(", ") : null,
    };
  });

  const bal = field(source, "BALAMT");
  const balDate = field(source, "DTASOF");
  return {
    fileKind: "ofx",
    rows,
    balanceCents: bal != null ? parseDotDecimalToCents(bal) : null,
    balanceAt: balDate ? parseFlexibleDate(balDate.slice(0, 8)) : null,
    periodFrom: null,
    periodTo: null,
    holderName: null,
    branch: field(source, "BRANCHID"),
    accountNumber: field(source, "ACCTID"),
    accountKindHint: card ? "credit_card" : "checking",
  };
}

function splitTransactions(source: string): string[] {
  const parts = source.split(/<STMTTRN>/i).slice(1);
  return parts.map((part) => part.split(/<\/STMTTRN>|<LEDGERBAL>|<BANKTRANLIST>|<CCSTMTRS>/i)[0] ?? part);
}

function field(block: string, tag: string): string | null {
  const match = block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, "i"));
  const value = match?.[1]?.trim();
  return value ? value : null;
}
