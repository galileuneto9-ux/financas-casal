import type { AccountKind, FileKind } from "@/lib/domain";

export type ParsedRow = {
  postedAt: string;
  /** Centavos com sinal. Negativo sai da conta. */
  signedCents: number;
  descriptionRaw: string;
  externalId: string | null;
  suspicious: boolean;
  suspiciousReason: string | null;
};

export type ParsedStatement = {
  fileKind: FileKind;
  rows: ParsedRow[];
  balanceCents: number | null;
  balanceAt: string | null;
  periodFrom: string | null;
  periodTo: string | null;
  holderName: string | null;
  branch: string | null;
  accountNumber: string | null;
  accountKindHint: AccountKind | null;
};
