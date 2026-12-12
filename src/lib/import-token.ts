import { createHmac, timingSafeEqual } from "node:crypto";

export type ImportTokenPayload = {
  exp: number;
  accountId: string;
  householdId: string;
  userId: string;
  fileSha256: string;
  fileKind: string;
  balanceCents: number | null;
  balanceAt: string | null;
  rows: {
    postedAt: string;
    signedCents: number;
    descriptionRaw: string;
    externalId: string | null;
  }[];
};

export function signImportToken(payload: ImportTokenPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyImportToken(token: string, secret: string, now = Date.now()): ImportTokenPayload {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) throw new Error("Prévia inválida. Envie o arquivo de novo.");
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new Error("Prévia inválida. Envie o arquivo de novo.");
  }
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as ImportTokenPayload;
  if (!payload.exp || payload.exp < now) throw new Error("A prévia expirou. Envie o arquivo de novo.");
  if (!Array.isArray(payload.rows) || payload.rows.length > 5000) {
    throw new Error("Arquivo grande demais.");
  }
  return payload;
}
