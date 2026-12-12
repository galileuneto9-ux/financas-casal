import type { AccountModel, CategoryModel, TxModel } from "@/lib/models";
import type { TxCard } from "@/components/tx-editor";

export function toCard(tx: TxModel, accounts: AccountModel[], categories: CategoryModel[]): TxCard {
  const account = accounts.find((item) => item.id === tx.accountId);
  const category = categories.find((item) => item.id === tx.categoryId);
  const title = pretty(tx.descriptionClean || tx.descriptionRaw);
  return {
    id: tx.id,
    postedAt: tx.postedAt,
    title,
    subtitle: `${category?.name ?? "Sem categoria"} · ${account?.name ?? "Conta"}`,
    amountCents: tx.amountCents,
    direction: tx.direction,
    categoryId: tx.categoryId,
    categoryName: category?.name ?? "Sem categoria",
    icon: category?.icon ?? "help",
    color: category?.color ?? "#8A8178",
    clean: tx.descriptionClean,
    kind: tx.kind,
  };
}

export function pretty(value: string): string {
  const small = new Set(["de", "da", "do", "e", "em"]);
  return value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((part, index) => (index > 0 && small.has(part) ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(" ");
}
