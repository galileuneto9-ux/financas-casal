import type { Bucket, CategoryKind, TxKind } from "@/lib/domain";

export type Session = {
  userId: string;
  email: string;
  householdId: string;
  householdName: string;
  onboarded: boolean;
  role: "owner" | "member";
  displayName: string;
  members: MemberModel[];
};

export type MemberModel = {
  userId: string;
  displayName: string;
  role: string;
  incomeCents: number | null;
  matchNames: string[];
  matchDocuments: string[];
};

export type AccountModel = {
  id: string;
  ownerUserId: string;
  kind: "checking" | "savings" | "credit_card";
  name: string;
  visibility: "shared" | "private";
  balanceCents: number | null;
  balanceAt: string | null;
  closingDay: number | null;
  dueDay: number | null;
  archived: boolean;
  institutionName: string;
  source: string;
};

export type CategoryModel = {
  id: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
  bucket: Bucket | null;
  parentId: string | null;
  system: boolean;
  householdId: string | null;
};

export type TxModel = {
  id: string;
  accountId: string;
  postedAt: string;
  amountCents: number;
  direction: "in" | "out";
  descriptionRaw: string;
  descriptionClean: string;
  categoryId: string | null;
  categorySource: "rule" | "default" | "user" | "none";
  kind: TxKind;
  excluded: boolean;
  installmentNo: number | null;
  installmentTotal: number | null;
  importId: string | null;
};

export type SplitModel = { transactionId: string; categoryId: string; amountCents: number };

export type RuleModel = {
  id: string;
  householdId: string | null;
  pattern: string;
  matchType: "contains" | "starts_with" | "exact" | "regex" | "word";
  categoryId: string;
  priority: number;
  active: boolean;
  hits: number;
  createdFrom: string;
};

export type FixedModel = {
  id: string;
  name: string;
  categoryId: string | null;
  amountCents: number;
  dueDay: number;
  active: boolean;
  ownerUserId: string | null;
};

export type GoalModel = {
  id: string;
  name: string;
  targetCents: number;
  targetDate: string | null;
  monthlyCents: number | null;
};

export type AlertModel = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
};

export type ImportPreview = {
  token: string;
  fileKind: string;
  balanceCents: number | null;
  holderName: string | null;
  branch: string | null;
  accountNumber: string | null;
  counts: { total: number; fresh: number; duplicate: number; suspicious: number };
  rows: {
    postedAt: string;
    description: string;
    signedCents: number;
    status: "new" | "duplicate" | "suspicious";
    category: string;
    kind: string;
  }[];
};
