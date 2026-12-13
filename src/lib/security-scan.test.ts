import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createBankProvider } from "@/lib/bank/provider";
import { signImportToken, verifyImportToken } from "@/lib/import-token";

const ROOT = path.resolve(import.meta.dirname, "../..");

function files(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".git") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...files(full));
    else if (/\.(ts|tsx|js|mjs|sql|css)$/.test(entry)) out.push(full);
  }
  return out;
}

describe("sem serviço externo de IA", () => {
  it("o código não chama provedor de IA nem guarda segredo de serviço no cliente", () => {
    const forbidden = [
      "api.openai.com",
      "api.anthropic.com",
      "generativelanguage.googleapis.com",
      "OPENAI_API_KEY",
      "GEMINI_API_KEY",
      "ANTHROPIC_API_KEY",
    ];
    const offenders: string[] = [];
    for (const file of files(path.join(ROOT, "src"))) {
      if (file.endsWith("security-scan.test.ts")) continue;
      const text = readFileSync(file, "utf8");
      for (const token of forbidden) {
        if (text.includes(token)) offenders.push(`${file} ${token}`);
      }
      if (text.includes('"use client"') && /SUPABASE_SERVICE_ROLE|createAdminClient/.test(text)) {
        offenders.push(`${file} segredo no cliente`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("o conector pluggy da fase 2 não acessa a rede", async () => {
    const provider = createBankProvider("pluggy");
    await expect(provider.listAccounts()).rejects.toThrow(/Fase 2/);
  });

  it("a prévia do import é assinada e expira", () => {
    const payload = {
      exp: Date.now() + 1000,
      accountId: "a",
      householdId: "h",
      userId: "u",
      fileSha256: "abc",
      fileKind: "ofx",
      balanceCents: null,
      balanceAt: null,
      rows: [],
    };
    const token = signImportToken(payload, "segredo-de-teste");
    expect(verifyImportToken(token, "segredo-de-teste").accountId).toBe("a");
    expect(() => verifyImportToken(token, "outro")).toThrow(/inválida/);
    expect(() => verifyImportToken(token, "segredo-de-teste", payload.exp + 5)).toThrow(/expirou/);
  });
});
