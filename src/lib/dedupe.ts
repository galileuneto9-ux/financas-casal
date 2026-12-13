import { createHash } from "node:crypto";

export type DedupeRow = {
  externalId: string | null;
  postedAt: string;
  /** Centavos com sinal: negativo sai, positivo entra. */
  signedCents: number;
  descriptionClean: string;
};

export type ImportPlanRow = {
  status: "new" | "duplicate";
  occurrence: number;
  dedupeKey: string;
};

export function contentSignature(row: Pick<DedupeRow, "postedAt" | "signedCents" | "descriptionClean">): string {
  return `${row.postedAt}|${row.signedCents}|${row.descriptionClean}`;
}

export function makeDedupeKey(accountId: string, row: DedupeRow, occurrence: number): string {
  if (row.externalId) return `ext:${accountId}:${row.externalId}`;
  const basis = `${accountId}|${contentSignature(row)}|${occurrence}`;
  return createHash("sha256").update(basis).digest("hex");
}

/**
 * Dedup entre OFX, CSV e PDF: identificador externo, senão
 * (data, valor com sinal, descrição normalizada, ocorrência no dia).
 * A segunda importação do mesmo lançamento não cria outra linha,
 * mesmo quando só um dos lados tem FITID.
 */
export function planImport(accountId: string, existing: DedupeRow[], incoming: DedupeRow[]): ImportPlanRow[] {
  const externalIds = new Set(existing.map((e) => e.externalId).filter((id): id is string => Boolean(id)));
  const contentCounts = new Map<string, number>();
  for (const row of existing) {
    const sig = contentSignature(row);
    contentCounts.set(sig, (contentCounts.get(sig) ?? 0) + 1);
  }
  const seenInBatch = new Map<string, number>();
  const usedExternal = new Set<string>();

  return incoming.map((row) => {
    if (row.externalId && (externalIds.has(row.externalId) || usedExternal.has(row.externalId))) {
      return {
        status: "duplicate",
        occurrence: 0,
        dedupeKey: makeDedupeKey(accountId, row, 0),
      };
    }
    const sig = contentSignature(row);
    const already = contentCounts.get(sig) ?? 0;
    const seen = seenInBatch.get(sig) ?? 0;
    seenInBatch.set(sig, seen + 1);
    if (seen < already) {
      return {
        status: "duplicate",
        occurrence: seen,
        dedupeKey: makeDedupeKey(accountId, row, seen),
      };
    }
    if (row.externalId) usedExternal.add(row.externalId);
    return {
      status: "new",
      occurrence: seen,
      dedupeKey: makeDedupeKey(accountId, row, seen),
    };
  });
}
