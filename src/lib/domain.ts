export type Bucket = "needs" | "wants" | "savings";
export type CategoryKind = "spend" | "income" | "neutral";
export type MatchType = "contains" | "starts_with" | "exact" | "regex" | "word";
export type TxKind =
  | "spend"
  | "income"
  | "transfer"
  | "card_payment"
  | "refund"
  | "fee"
  | "investment";
export type CategorySource = "rule" | "default" | "user" | "none";
export type Direction = "in" | "out";
export type AccountKind = "checking" | "savings" | "credit_card";
export type Visibility = "shared" | "private";
export type FileKind =
  | "ofx"
  | "nubank_conta_csv"
  | "nubank_card_csv"
  | "itau_card_csv"
  | "itau_conta_pdf";

export type CategoryRef = {
  id: string;
  name: string;
  kind: CategoryKind;
  bucket: Bucket | null;
  icon?: string;
  color?: string;
  householdId?: string | null;
};

export type RuleRef = {
  id: string;
  householdId: string | null;
  matchType: MatchType;
  pattern: string;
  matchField: "description" | "merchant";
  categoryId: string;
  setKind: TxKind | null;
  priority: number;
  active: boolean;
};

export type MemberMatch = {
  matchNames: string[];
  matchDocuments: string[];
  /** Nome do perfil, quando for o que o banco imprime no Pix. */
  displayName?: string;
};
