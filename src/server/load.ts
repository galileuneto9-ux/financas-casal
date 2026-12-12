import { CATEGORIES } from "@/lib/catalog";
import type { CategoryKind, Bucket, TxKind } from "@/lib/domain";
import type {
  AccountModel,
  AlertModel,
  CategoryModel,
  FixedModel,
  GoalModel,
  RuleModel,
  Session,
  SplitModel,
  TxModel,
} from "@/lib/models";
import type { createClient } from "@/lib/supabase/server";
import { shiftMonth } from "@/lib/dates";

type SB = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export type Bundle = {
  accounts: AccountModel[];
  categories: CategoryModel[];
  transactions: TxModel[];
  splits: SplitModel[];
  fixed: FixedModel[];
  budgets: { categoryId: string; limitCents: number; month: string }[];
  plan: { incomeCents: number | null; needsPct: number; wantsPct: number; savingsPct: number } | null;
  goals: GoalModel[];
  rules: RuleModel[];
  alerts: AlertModel[];
  imports: { id: string; accountId: string; fileKind: string; rowsNew: number; rowsDup: number; status: string; createdAt: string }[];
};

export async function loadBundle(supabase: SB, session: Session, month: string): Promise<Bundle> {
  const from = `${shiftMonth(month, -4)}-01`;
  const to = `${shiftMonth(month, 1)}-01`;
  const [accountsRes, categoriesRes, settingsRes, txRes, fixedRes, budgetRes, planRes, goalRes, ruleRes, alertRes, importRes] =
    await Promise.all([
      supabase.from("accounts").select("id, owner_user_id, kind, name, visibility, balance_cents, balance_at, closing_day, due_day, archived, source, institutions(name)").eq("household_id", session.householdId),
      supabase.from("categories").select("id, household_id, name, icon, color, parent_id, kind, bucket, is_system"),
      supabase.from("category_settings").select("category_id, name, bucket, color, icon").eq("household_id", session.householdId),
      supabase.from("transactions").select("id, account_id, posted_at, amount_cents, direction, description_raw, description_clean, category_id, category_source, kind, excluded, installment_no, installment_total, import_id").eq("household_id", session.householdId).gte("posted_at", from).lt("posted_at", to).order("posted_at", { ascending: false }).limit(2000),
      supabase.from("fixed_expenses").select("id, name, category_id, amount_cents, due_day, active, owner_user_id").eq("household_id", session.householdId),
      supabase.from("budgets").select("category_id, limit_cents, month").eq("household_id", session.householdId).gte("month", from).lt("month", to),
      supabase.from("plan_settings").select("income_cents, needs_pct, wants_pct, savings_pct").eq("household_id", session.householdId).eq("month", `${month}-01`).maybeSingle(),
      supabase.from("goals").select("id, name, target_cents, target_date, monthly_cents").eq("household_id", session.householdId),
      supabase.from("category_rules").select("id, household_id, pattern, match_type, category_id, priority, active, hits, created_from"),
      supabase.from("alerts").select("id, type, payload, read_at").eq("household_id", session.householdId).order("created_at", { ascending: false }).limit(50),
      supabase.from("imports").select("id, account_id, file_kind, rows_new, rows_dup, status, created_at").eq("household_id", session.householdId).order("created_at", { ascending: false }).limit(20),
    ]);
  for (const result of [accountsRes, categoriesRes, settingsRes, txRes, fixedRes, budgetRes, planRes, goalRes, ruleRes, alertRes, importRes]) {
    if (result.error) throw new Error(result.error.message);
  }

  const settings = new Map(
    ((settingsRes.data ?? []) as { category_id: string; name: string | null; bucket: Bucket | null; color: string | null; icon: string | null }[]).map((row) => [row.category_id, row]),
  );
  const categories = ((categoriesRes.data ?? []) as {
    id: string; household_id: string | null; name: string; icon: string; color: string; parent_id: string | null; kind: CategoryKind; bucket: Bucket | null; is_system: boolean;
  }[]).map((row) => {
    const overlay = settings.get(row.id);
    return {
      id: row.id,
      name: overlay?.name || row.name,
      icon: overlay?.icon || row.icon,
      color: overlay?.color || row.color,
      kind: row.kind,
      bucket: overlay?.bucket ?? row.bucket,
      parentId: row.parent_id,
      system: row.is_system,
      householdId: row.household_id,
    } satisfies CategoryModel;
  });
  if (categories.length === 0) {
    categories.push(...CATEGORIES.map((cat) => ({
      id: cat.id, name: cat.name, icon: cat.icon, color: cat.color, kind: cat.kind, bucket: cat.bucket, parentId: null, system: true, householdId: null,
    })));
  }

  const accounts = ((accountsRes.data ?? []) as Record<string, unknown>[]).map((row) => {
    const inst = row.institutions as { name?: string } | { name?: string }[] | null;
    const institutionName = Array.isArray(inst) ? inst[0]?.name : inst?.name;
    return {
      id: String(row.id),
      ownerUserId: String(row.owner_user_id),
      kind: row.kind as AccountModel["kind"],
      name: String(row.name),
      visibility: row.visibility as AccountModel["visibility"],
      balanceCents: (row.balance_cents as number | null) ?? null,
      balanceAt: row.balance_at ? String(row.balance_at).slice(0, 10) : null,
      closingDay: (row.closing_day as number | null) ?? null,
      dueDay: (row.due_day as number | null) ?? null,
      archived: Boolean(row.archived),
      institutionName: institutionName || "Conta",
      source: String(row.source),
    } satisfies AccountModel;
  });

  const transactions = ((txRes.data ?? []) as Record<string, unknown>[]).map(toTx);
  const ids = transactions.map((tx) => tx.id);
  let splits: SplitModel[] = [];
  if (ids.length) {
    const splitRes = await supabase.from("transaction_splits").select("transaction_id, category_id, amount_cents").in("transaction_id", ids);
    if (splitRes.error) throw new Error(splitRes.error.message);
    splits = ((splitRes.data ?? []) as { transaction_id: string; category_id: string; amount_cents: number }[]).map((row) => ({
      transactionId: row.transaction_id,
      categoryId: row.category_id,
      amountCents: row.amount_cents,
    }));
  }

  const planRow = planRes.data as { income_cents: number | null; needs_pct: number; wants_pct: number; savings_pct: number } | null;
  return {
    accounts,
    categories,
    transactions,
    splits,
    fixed: ((fixedRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      categoryId: (row.category_id as string | null) ?? null,
      amountCents: Number(row.amount_cents),
      dueDay: Number(row.due_day),
      active: Boolean(row.active),
      ownerUserId: (row.owner_user_id as string | null) ?? null,
    })),
    budgets: ((budgetRes.data ?? []) as { category_id: string; limit_cents: number; month: string }[]).map((row) => ({
      categoryId: row.category_id,
      limitCents: row.limit_cents,
      month: String(row.month).slice(0, 7),
    })),
    plan: planRow ? { incomeCents: planRow.income_cents, needsPct: planRow.needs_pct, wantsPct: planRow.wants_pct, savingsPct: planRow.savings_pct } : null,
    goals: ((goalRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      targetCents: Number(row.target_cents),
      targetDate: row.target_date ? String(row.target_date).slice(0, 10) : null,
      monthlyCents: (row.monthly_cents as number | null) ?? null,
    })),
    rules: ((ruleRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      householdId: (row.household_id as string | null) ?? null,
      pattern: String(row.pattern),
      matchType: row.match_type as RuleModel["matchType"],
      categoryId: String(row.category_id),
      priority: Number(row.priority),
      active: Boolean(row.active),
      hits: Number(row.hits ?? 0),
      createdFrom: String(row.created_from),
    })),
    alerts: ((alertRes.data ?? []) as { id: string; type: string; payload: { title?: string; body?: string; href?: string }; read_at: string | null }[]).map((row) => ({
      id: row.id,
      type: row.type,
      title: row.payload?.title ?? row.type,
      body: row.payload?.body ?? "",
      href: row.payload?.href ?? "/alertas",
      read: Boolean(row.read_at),
    })),
    imports: ((importRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      accountId: String(row.account_id),
      fileKind: String(row.file_kind),
      rowsNew: Number(row.rows_new),
      rowsDup: Number(row.rows_dup),
      status: String(row.status),
      createdAt: String(row.created_at),
    })),
  };
}

function toTx(row: Record<string, unknown>): TxModel {
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    postedAt: String(row.posted_at).slice(0, 10),
    amountCents: Number(row.amount_cents),
    direction: row.direction as "in" | "out",
    descriptionRaw: String(row.description_raw),
    descriptionClean: String(row.description_clean ?? ""),
    categoryId: (row.category_id as string | null) ?? null,
    categorySource: (row.category_source as TxModel["categorySource"]) ?? "none",
    kind: row.kind as TxKind,
    excluded: Boolean(row.excluded),
    installmentNo: (row.installment_no as number | null) ?? null,
    installmentTotal: (row.installment_total as number | null) ?? null,
    importId: (row.import_id as string | null) ?? null,
  };
}
