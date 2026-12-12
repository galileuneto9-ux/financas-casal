import { createHash } from "node:crypto";
import type { FileKind } from "@/lib/domain";
import { normalizeForMatch } from "@/lib/normalize";
import { detectCsvKind, parseTable, sniffDelimiter } from "@/lib/parsers/csv";

export function detectFileKind(bytes: Uint8Array, filename = ""): FileKind | null {
  const head = Buffer.from(bytes.subarray(0, 5)).toString("latin1");
  if (head === "%PDF-") return "itau_conta_pdf";
  const text = decodeBankText(bytes).slice(0, 8000);
  const upper = text.toUpperCase();
  if (upper.includes("<OFX>") || upper.startsWith("OFXHEADER")) return "ofx";
  const delimiter = sniffDelimiter(text);
  const table = parseTable(text, delimiter);
  const header = (table[0] ?? []).map((cell) => normalizeForMatch(cell));
  if (header.length >= 2 && header.some((h) => h === "DATA" || h === "DATE")) {
    return detectCsvKind(header);
  }
  if (/\.ofx$/i.test(filename)) return "ofx";
  if (/\.pdf$/i.test(filename)) return "itau_conta_pdf";
  return null;
}

export function decodeBankText(bytes: Uint8Array): string {
  const utf8 = Buffer.from(bytes).toString("utf8");
  if (utf8.includes("\uFFFD")) return Buffer.from(bytes).toString("latin1");
  return utf8;
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
