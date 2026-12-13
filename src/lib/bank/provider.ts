import type { AccountKind } from "@/lib/domain";

export type DataSourceKind = "import" | "pluggy" | "fake";

export type ProviderAccount = {
  externalId: string;
  name: string;
  kind: AccountKind;
  balanceCents: number | null;
};

export type ProviderTransaction = {
  externalId: string | null;
  postedAt: string;
  signedCents: number;
  description: string;
  status: "posted" | "pending";
};

/**
 * Fonte de dados da casa. Fase 1 usa só importação de arquivo.
 * `pluggy` existe para a Fase 2 e não chama rede nenhuma.
 */
export interface BankProvider {
  readonly kind: DataSourceKind;
  listAccounts(): Promise<ProviderAccount[]>;
  listTransactions(accountExternalId: string): Promise<ProviderTransaction[]>;
}

export class ImportOnlyProvider implements BankProvider {
  readonly kind = "import" as const;
  async listAccounts(): Promise<ProviderAccount[]> {
    return [];
  }
  async listTransactions(): Promise<ProviderTransaction[]> {
    return [];
  }
}

export class FakeBankProvider implements BankProvider {
  readonly kind = "fake" as const;
  constructor(
    private readonly accounts: ProviderAccount[],
    private readonly transactions: Record<string, ProviderTransaction[]>,
  ) {}
  async listAccounts(): Promise<ProviderAccount[]> {
    return this.accounts;
  }
  async listTransactions(accountExternalId: string): Promise<ProviderTransaction[]> {
    return this.transactions[accountExternalId] ?? [];
  }
}

/** Fase 2. Não há cliente HTTP aqui de propósito. */
export class PluggyProvider implements BankProvider {
  readonly kind = "pluggy" as const;
  async listAccounts(): Promise<ProviderAccount[]> {
    throw new Error("Open Finance entra na Fase 2.");
  }
  async listTransactions(): Promise<ProviderTransaction[]> {
    throw new Error("Open Finance entra na Fase 2.");
  }
}

export function createBankProvider(kind: DataSourceKind): BankProvider {
  if (kind === "import") return new ImportOnlyProvider();
  if (kind === "fake") return new FakeBankProvider([], {});
  return new PluggyProvider();
}
