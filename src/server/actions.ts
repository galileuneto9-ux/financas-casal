"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { draftAlerts } from "@/lib/alerts";
import { spendContribution } from "@/lib/aggregate";
import { CATEGORY_IDS } from "@/lib/catalog";
import { categorize, countSimilar, kindFromCategory, ruleMatches, suggestPattern } from "@/lib/categorize";
import { currentMonth, daysInMonthKey, todayInSaoPaulo } from "@/lib/dates";
import { planImport } from "@/lib/dedupe";
import type { RuleRef, TxKind } from "@/lib/domain";
import { signImportToken, verifyImportToken, type ImportTokenPayload } from "@/lib/import-token";
import type { ImportPreview, Session } from "@/lib/models";
import { parseMoneyToCents } from "@/lib/money";
import { prepareDescription } from "@/lib/normalize";
import { parseCsvText } from "@/lib/parsers/csv";
import { decodeBankText, detectFileKind, sha256Hex } from "@/lib/parsers/detect";
import { parseOfx } from "@/lib/parsers/ofx";
import { validateEmail, validatePassword } from "@/lib/password";
import { computePlan } from "@/lib/plan";
import { detectRecurring, mergeRecurringStatus } from "@/lib/recurring";
import { createAdminClient } from "@/lib/supabase/admin";
import { appOrigin } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { loadBundle } from "@/server/load";
import { gate } from "@/server/session";

export type ActionResult = {
  error?: string;
  ok?: boolean;
  link?: string;
  redirectTo?: string;
  preview?: ImportPreview;
  similar?: number;
  pattern?: string;
};

function memberMatches(session: Session) {
  return session.members.map((member) => ({
    matchNames: member.matchNames,
    matchDocuments: member.matchDocuments,
    displayName: member.displayName,
  }));
}

function safeNext(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("://")) return null;
  return value;
}

function originFrom(formData?: FormData): string {
  const hinted = formData?.get("origin");
  return appOrigin(typeof hinted === "string" && hinted ? hinted : "http://localhost:3000");
}

export async function signIn(formData: FormData): Promise<ActionResult> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const supabase = await createClient();
  if (!supabase) return { error: "Configure o Supabase antes de entrar." };
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "E-mail ou senha incorretos." };
  const next = safeNext(formData.get("next"));
  return { ok: true, redirectTo: next ?? "/" };
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/entrar");
}

export async function registerFirst(formData: FormData): Promise<ActionResult> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const displayName = String(formData.get("name") || "").trim();
  const householdName = String(formData.get("house") || "").trim();
  const emailError = validateEmail(email);
  if (emailError) return { error: emailError };
  const passwordError = validatePassword(password, email);
  if (passwordError) return { error: passwordError };
  if (displayName.length < 2 || householdName.length < 2) return { error: "Informe seu nome e o nome da casa." };
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return { error: "Faltam as variáveis do Supabase no servidor." };
  const opened = await supabase.rpc("registration_open");
  if (opened.error) return { error: opened.error.message };
  if (!opened.data) return { error: "A casa já existe. A outra pessoa entra por convite." };
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) return { error: "Não foi possível criar a conta. Se o e-mail já existe, entre com ele." };
  const signed = await supabase.auth.signInWithPassword({ email, password });
  if (signed.error) return { error: "Conta criada, mas o login falhou. Tente entrar." };
  const boot = await supabase.rpc("bootstrap_household", { household_name: householdName, display_name: displayName });
  if (boot.error) return { error: boot.error.message };
  return { ok: true, redirectTo: "/onboarding" };
}

export async function createHouse(formData: FormData): Promise<ActionResult> {
  const displayName = String(formData.get("name") || "").trim();
  const householdName = String(formData.get("house") || "").trim();
  if (displayName.length < 2 || householdName.length < 2) return { error: "Informe seu nome e o nome da casa." };
  const supabase = await createClient();
  if (!supabase) return { error: "Configure o Supabase." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Entre de novo para criar a casa." };
  const boot = await supabase.rpc("bootstrap_household", { household_name: householdName, display_name: displayName });
  if (boot.error) return { error: "Esta conta já tem uma casa." };
  return { ok: true, redirectTo: "/onboarding" };
}

export async function acceptInvite(formData: FormData): Promise<ActionResult> {
  const token = String(formData.get("token") || "");
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const displayName = String(formData.get("name") || "").trim();
  const passwordError = validatePassword(password, email);
  if (passwordError) return { error: passwordError };
  if (displayName.length < 2) return { error: "Informe seu nome." };
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return { error: "Faltam as variáveis do Supabase no servidor." };
  const preview = await supabase.rpc("preview_invite", { raw_token: token });
  const row = Array.isArray(preview.data) ? preview.data[0] : preview.data;
  if (preview.error || !row?.valid) return { error: "Convite inválido ou expirado." };
  if (email !== String(row.email).toLowerCase()) return { error: "Use o e-mail que recebeu o convite." };
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error && !/already|exists|registered/i.test(created.error.message)) {
    return { error: "Não foi possível criar a conta." };
  }
  const signed = await supabase.auth.signInWithPassword({ email, password });
  if (signed.error) return { error: "Este e-mail já tem senha. Entre com ela e abra o convite de novo." };
  const accepted = await supabase.rpc("accept_invite", { raw_token: token, display_name: displayName });
  if (accepted.error) return { error: accepted.error.message };
  return { ok: true, redirectTo: "/onboarding" };
}

export async function requestReset(formData: FormData): Promise<ActionResult> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const supabase = await createClient();
  if (!supabase) return { error: "Configure o Supabase." };
  if (validateEmail(email)) return { ok: true };
  const redirectTo = `${passwordLinkOrigin(formData)}/definir-senha`;
  await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  return { ok: true };
}

function passwordLinkOrigin(formData?: FormData): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  return configured || originFrom(formData);
}

const OTP_TYPES = ["invite", "recovery", "signup", "magiclink", "email"] as const;

export async function claimAuthLink(input: {
  code?: string | null;
  tokenHash?: string | null;
  type?: string | null;
}): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) return { error: "Configure o Supabase." };
  if (input.code) {
    const exchanged = await supabase.auth.exchangeCodeForSession(input.code);
    if (exchanged.error) return { error: "Link inválido ou expirado. Peça outro." };
    return { ok: true, redirectTo: "/definir-senha" };
  }
  if (input.tokenHash && input.type && OTP_TYPES.includes(input.type as (typeof OTP_TYPES)[number])) {
    const verified = await supabase.auth.verifyOtp({
      token_hash: input.tokenHash,
      type: input.type as (typeof OTP_TYPES)[number],
    });
    if (verified.error) return { error: "Link inválido ou expirado. Peça outro." };
    return { ok: true, redirectTo: "/definir-senha" };
  }
  return { error: "Link incompleto. Abra de novo o e-mail." };
}

export async function setPasswordFromLink(formData: FormData): Promise<ActionResult> {
  const password = String(formData.get("password") || "");
  const supabase = await createClient();
  if (!supabase) return { error: "Configure o Supabase." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Abra de novo o link do e-mail para definir a senha." };
  const passwordError = validatePassword(password, data.user.email ?? undefined);
  if (passwordError) return { error: passwordError };
  const updated = await supabase.auth.updateUser({ password });
  if (updated.error) return { error: "Não foi possível salvar a senha. Peça outro link." };
  const member = await supabase.from("household_members").select("household_id").eq("user_id", data.user.id).maybeSingle();
  return { ok: true, redirectTo: member.data ? "/inicio" : "/comecar" };
}

export async function updatePassword(formData: FormData): Promise<ActionResult> {
  const password = String(formData.get("password") || "");
  const supabase = await createClient();
  if (!supabase) return { error: "Configure o Supabase." };
  const { data } = await supabase.auth.getUser();
  const passwordError = validatePassword(password, data.user?.email);
  if (passwordError) return { error: passwordError };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "Não foi possível trocar a senha. Abra de novo o link do e-mail." };
  return { ok: true, redirectTo: "/inicio" };
}

export async function createInvite(formData: FormData): Promise<ActionResult> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const emailError = validateEmail(email);
  if (emailError) return { error: emailError };
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error } = await current.supabase.from("invites").insert({
    household_id: current.session.householdId,
    email,
    token_hash: tokenHash,
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  });
  if (error) return { error: error.message };
  await audit(current, "invite", "invites");
  revalidatePath("/configuracoes");
  return { ok: true, link: `${originFrom(formData)}/convite/${token}` };
}

export async function saveOnboarding(input: {
  fixed: { name: string; categoryId: string; amountCents: number; dueDay: number }[];
  incomes: { userId: string; cents: number | null }[];
  goals: { name: string; targetCents: number; monthlyCents: number | null }[];
  privateAccountIds: string[];
}): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const { supabase, session } = current;
  if (input.goals.length > 3) return { error: "Até 3 metas." };
  await supabase.from("fixed_expenses").delete().eq("household_id", session.householdId).eq("source", "onboarding");
  const fixedRows = input.fixed
    .filter((item) => item.name.trim() && item.amountCents > 0)
    .map((item) => ({
      household_id: session.householdId,
      owner_user_id: session.userId,
      name: item.name.trim(),
      category_id: item.categoryId,
      amount_cents: item.amountCents,
      due_day: Math.min(31, Math.max(1, item.dueDay || 1)),
      source: "onboarding",
      active: true,
    }));
  if (fixedRows.length) {
    const inserted = await supabase.from("fixed_expenses").insert(fixedRows);
    if (inserted.error) return { error: inserted.error.message };
  }
  for (const income of input.incomes) {
    if (income.userId !== session.userId && session.role !== "owner") continue;
    await supabase.from("household_members").update({ income_cents: income.cents }).eq("household_id", session.householdId).eq("user_id", income.userId);
  }
  const incomeSum = input.incomes.reduce((sum, item) => sum + (item.cents ?? 0), 0);
  const month = `${currentMonth()}-01`;
  await supabase.from("plan_settings").upsert({
    household_id: session.householdId,
    month,
    income_cents: incomeSum > 0 ? incomeSum : null,
    needs_pct: 50,
    wants_pct: 30,
    savings_pct: 20,
  }, { onConflict: "household_id,month" });
  if (input.goals.length) {
    await supabase.from("goals").insert(input.goals.filter((goal) => goal.name.trim()).map((goal) => ({
      household_id: session.householdId,
      name: goal.name.trim(),
      target_cents: goal.targetCents,
      monthly_cents: goal.monthlyCents,
    })));
  }
  if (input.privateAccountIds.length) {
    await supabase.from("accounts").update({ visibility: "private" }).in("id", input.privateAccountIds).eq("owner_user_id", session.userId);
  }
  const done = await supabase.from("households").update({ onboarding_completed_at: new Date().toISOString() }).eq("id", session.householdId);
  if (done.error) return { error: done.error.message };
  revalidatePath("/inicio");
  return { ok: true, redirectTo: "/inicio" };
}

export async function createAccount(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const name = String(formData.get("name") || "").trim();
  const kind = String(formData.get("kind") || "checking");
  const institutionId = String(formData.get("institution") || "") || null;
  const visibility = formData.get("visibility") === "private" ? "private" : "shared";
  if (name.length < 2) return { error: "Dê um nome à conta." };
  if (!["checking", "savings", "credit_card"].includes(kind)) return { error: "Tipo de conta inválido." };
  const closing = numOrNull(formData.get("closing"));
  const due = numOrNull(formData.get("due"));
  const { error } = await current.supabase.from("accounts").insert({
    household_id: current.session.householdId,
    owner_user_id: current.session.userId,
    institution_id: institutionId,
    kind,
    name,
    visibility,
    source: "import",
    closing_day: closing,
    due_day: due,
  });
  if (error) return { error: error.message };
  revalidatePath("/contas");
  return { ok: true };
}

export async function updateAccount(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const id = String(formData.get("id") || "");
  const visibility = formData.get("visibility") === "private" ? "private" : "shared";
  const archived = formData.get("archived") === "1";
  const balanceRaw = String(formData.get("balance") ?? "").trim();
  let balanceCents: number | null = null;
  let balanceAt: string | null = null;
  if (balanceRaw) {
    const parsed = parseMoneyToCents(balanceRaw);
    if (parsed == null) return { error: "Saldo inválido." };
    balanceCents = parsed;
    balanceAt = todayInSaoPaulo();
  }
  const { error } = await current.supabase.from("accounts").update({
    visibility,
    archived,
    name: String(formData.get("name") || "").trim() || undefined,
    closing_day: numOrNull(formData.get("closing")),
    due_day: numOrNull(formData.get("due")),
    balance_cents: balanceCents,
    balance_at: balanceAt,
  }).eq("id", id).eq("owner_user_id", current.session.userId);
  if (error) return { error: error.message };
  revalidatePath("/contas");
  revalidatePath("/inicio");
  return { ok: true };
}

export async function parseStatement(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return { error: "O servidor precisa de SUPABASE_SERVICE_ROLE_KEY para assinar a prévia." };
  const accountId = String(formData.get("accountId") || "");
  const file = formData.get("file");
  if (!(file instanceof File)) return { error: "Escolha um arquivo." };
  if (file.size > 5_000_000) return { error: "O arquivo passa de 5 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectFileKind(bytes, file.name);
  if (!kind) return { error: "Não reconheci o arquivo. Use OFX, CSV do Nubank ou do Itaú, ou PDF da conta Itaú." };
  const account = await current.supabase.from("accounts").select("id, owner_user_id, kind").eq("id", accountId).maybeSingle();
  const accountRow = account.data;
  if (account.error || !accountRow) return { error: "Conta não encontrada." };
  if (accountRow.owner_user_id !== current.session.userId) return { error: "Só quem é dono da conta importa o extrato." };

  let parsed;
  if (kind === "ofx") parsed = parseOfx(decodeBankText(bytes));
  else if (kind === "itau_conta_pdf") {
    const { parseItauCheckingPdf } = await import("@/lib/parsers/pdf-itau");
    parsed = await parseItauCheckingPdf(bytes);
  } else parsed = parseCsvText(decodeBankText(bytes), kind);

  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const rules = toRules(bundle.rules);
  const existingRes = await current.supabase.from("transactions").select("external_id, posted_at, amount_cents, direction, description_clean").eq("account_id", accountId).limit(5000);
  if (existingRes.error) return { error: existingRes.error.message };
  const existing = (existingRes.data ?? []).map((row) => ({
    externalId: (row.external_id as string | null) ?? null,
    postedAt: String(row.posted_at).slice(0, 10),
    signedCents: row.direction === "out" ? -Number(row.amount_cents) : Number(row.amount_cents),
    descriptionClean: String(row.description_clean ?? ""),
  }));
  const prepared = parsed.rows.map((row) => ({ row, prep: prepareDescription(row.descriptionRaw) }));
  const planned = planImport(accountId, existing, prepared.map(({ row, prep }) => ({
    externalId: row.externalId,
    postedAt: row.postedAt,
    signedCents: row.signedCents,
    descriptionClean: prep.clean,
  })));
  const members = memberMatches(current.session);
  const previewRows = prepared.map(({ row, prep }, index) => {
    const status = row.suspicious ? "suspicious" : planned[index].status === "duplicate" ? "duplicate" : "new";
    const cat = categorize({
      descriptionRaw: row.descriptionRaw,
      direction: row.signedCents < 0 ? "out" : "in",
      accountKind: accountRow.kind,
    }, { categories: bundle.categories, rules, members });
    return {
      postedAt: row.postedAt,
      description: row.descriptionRaw,
      signedCents: row.signedCents,
      status: status as ImportPreview["rows"][number]["status"],
      category: bundle.categories.find((item) => item.id === cat.categoryId)?.name ?? "Sem categoria",
      kind: cat.kind,
    };
  });
  const payload: ImportTokenPayload = {
    exp: Date.now() + 30 * 60_000,
    accountId,
    householdId: current.session.householdId,
    userId: current.session.userId,
    fileSha256: sha256Hex(bytes),
    fileKind: parsed.fileKind,
    balanceCents: parsed.balanceCents,
    balanceAt: parsed.balanceAt,
    rows: parsed.rows.filter((row) => !row.suspicious).map((row) => ({
      postedAt: row.postedAt,
      signedCents: row.signedCents,
      descriptionRaw: row.descriptionRaw,
      externalId: row.externalId,
    })),
  };
  const counts = {
    total: previewRows.length,
    fresh: previewRows.filter((row) => row.status === "new").length,
    duplicate: previewRows.filter((row) => row.status === "duplicate").length,
    suspicious: previewRows.filter((row) => row.status === "suspicious").length,
  };
  return {
    ok: true,
    preview: {
      token: signImportToken(payload, secret),
      fileKind: parsed.fileKind,
      balanceCents: parsed.balanceCents,
      holderName: parsed.holderName,
      branch: parsed.branch,
      accountNumber: parsed.accountNumber,
      counts,
      rows: previewRows.slice(0, 80),
    },
  };
}

export async function confirmStatement(token: string): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return { error: "Servidor sem chave de serviço." };
  let payload: ImportTokenPayload;
  try {
    payload = verifyImportToken(token, secret);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Prévia inválida." };
  }
  if (payload.userId !== current.session.userId || payload.householdId !== current.session.householdId) {
    return { error: "Esta prévia é de outra sessão." };
  }
  const account = await current.supabase.from("accounts").select("id, kind, owner_user_id").eq("id", payload.accountId).maybeSingle();
  const owned = account.data;
  if (account.error || !owned || owned.owner_user_id !== current.session.userId) {
    return { error: "Conta não encontrada." };
  }
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const rules = toRules(bundle.rules);
  const members = memberMatches(current.session);
  const existingRes = await current.supabase.from("transactions").select("external_id, posted_at, amount_cents, direction, description_clean").eq("account_id", payload.accountId).limit(5000);
  if (existingRes.error) return { error: existingRes.error.message };
  const existing = (existingRes.data ?? []).map((row) => ({
    externalId: (row.external_id as string | null) ?? null,
    postedAt: String(row.posted_at).slice(0, 10),
    signedCents: row.direction === "out" ? -Number(row.amount_cents) : Number(row.amount_cents),
    descriptionClean: String(row.description_clean ?? ""),
  }));
  const incoming = payload.rows.map((row) => {
    const prep = prepareDescription(row.descriptionRaw);
    return { row, prep };
  });
  const planned = planImport(payload.accountId, existing, incoming.map(({ row, prep }) => ({
    externalId: row.externalId,
    postedAt: row.postedAt,
    signedCents: row.signedCents,
    descriptionClean: prep.clean,
  })));
  const fresh = incoming.filter((_, index) => planned[index].status === "new");
  const insertedImport = await current.supabase.from("imports").insert({
    household_id: current.session.householdId,
    account_id: payload.accountId,
    uploaded_by: current.session.userId,
    file_sha256: payload.fileSha256,
    file_kind: payload.fileKind,
    rows_total: payload.rows.length,
    rows_new: fresh.length,
    rows_dup: payload.rows.length - fresh.length,
    status: "confirmed",
  }).select("id").single();
  if (insertedImport.error || !insertedImport.data) return { error: insertedImport.error?.message ?? "Falha ao registrar a importação." };
  const importId = insertedImport.data.id as string;
  const records = fresh.map(({ row, prep }, index) => {
    const planRow = planned.filter((item) => item.status === "new")[index];
    const cat = categorize({
      descriptionRaw: row.descriptionRaw,
      direction: row.signedCents < 0 ? "out" : "in",
      accountKind: owned.kind,
    }, { categories: bundle.categories, rules, members });
    return {
      household_id: current.session.householdId,
      account_id: payload.accountId,
      posted_at: row.postedAt,
      amount_cents: Math.abs(row.signedCents),
      direction: row.signedCents < 0 ? "out" : "in",
      description_raw: row.descriptionRaw,
      description_clean: cat.descriptionClean || prep.clean,
      category_id: cat.categoryId,
      category_source: cat.source,
      rule_id: cat.ruleId,
      external_id: row.externalId,
      dedupe_key: planRow.dedupeKey,
      installment_no: cat.installmentNo,
      installment_total: cat.installmentTotal,
      kind: cat.kind,
      excluded: false,
      import_id: importId,
      status: "posted",
    };
  });
  for (let i = 0; i < records.length; i += 200) {
    const chunk = await current.supabase.from("transactions").insert(records.slice(i, i + 200));
    if (chunk.error) return { error: chunk.error.message };
  }
  if (payload.balanceCents != null) {
    await current.supabase.from("accounts").update({
      balance_cents: payload.balanceCents,
      balance_at: payload.balanceAt,
    }).eq("id", payload.accountId);
  }
  await audit(current, "import", "imports", importId);
  await syncHousehold(current.supabase, current.session);
  revalidatePath("/inicio");
  revalidatePath("/transacoes");
  return { ok: true, redirectTo: "/inicio" };
}

export async function undoImport(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const id = String(formData.get("id") || "");
  const removed = await current.supabase.from("transactions").delete().eq("import_id", id);
  if (removed.error) return { error: removed.error.message };
  const marked = await current.supabase.from("imports").update({ status: "undone" }).eq("id", id);
  if (marked.error) return { error: marked.error.message };
  await audit(current, "undo_import", "imports", id);
  await syncHousehold(current.supabase, current.session);
  revalidatePath("/contas");
  revalidatePath("/inicio");
  return { ok: true };
}

export async function saveTransaction(input: {
  id: string;
  categoryId: string;
  descriptionClean?: string;
  excluded?: boolean;
  splits?: { categoryId: string; amountCents: number }[];
}): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const tx = bundle.transactions.find((item) => item.id === input.id);
  if (!tx) return { error: "Lançamento não encontrado." };
  const category = bundle.categories.find((item) => item.id === input.categoryId);
  if (!category) return { error: "Categoria inválida." };
  const kind: TxKind = tx.kind === "refund" ? "refund" : kindFromCategory(category);
  const clean = (input.descriptionClean ?? tx.descriptionClean).trim();
  const { error } = await current.supabase.from("transactions").update({
    category_id: category.id,
    category_source: "user",
    kind,
    description_clean: clean,
    excluded: Boolean(input.excluded),
    rule_id: null,
  }).eq("id", tx.id);
  if (error) return { error: error.message };
  if (input.splits && input.splits.length >= 2) {
    const sum = input.splits.reduce((acc, split) => acc + split.amountCents, 0);
    if (sum !== tx.amountCents) return { error: "A divisão precisa somar o valor do lançamento." };
    await current.supabase.from("transaction_splits").delete().eq("transaction_id", tx.id);
    const splitInsert = await current.supabase.from("transaction_splits").insert(input.splits.map((split) => ({
      transaction_id: tx.id,
      household_id: current.session.householdId,
      category_id: split.categoryId,
      amount_cents: split.amountCents,
    })));
    if (splitInsert.error) return { error: splitInsert.error.message };
  }
  const pattern = suggestPattern(clean);
  const similar = countSimilar(pattern, "contains", bundle.transactions.map((item) => ({
    id: item.id,
    descriptionClean: item.descriptionClean,
    categorySource: item.categorySource,
  })), tx.id);
  revalidatePath("/transacoes");
  revalidatePath("/inicio");
  return { ok: true, pattern, similar };
}

export async function applyLearnedRule(input: { transactionId: string; pattern: string; categoryId: string; applySimilar: boolean }): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const pattern = input.pattern.trim();
  if (pattern.length < 2 || pattern.length > 80) return { error: "O trecho da regra precisa ter entre 2 e 80 caracteres." };
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const category = bundle.categories.find((item) => item.id === input.categoryId);
  if (!category) return { error: "Categoria inválida." };
  const existing = bundle.rules.find((rule) => rule.householdId === current.session.householdId && rule.pattern.toUpperCase() === pattern.toUpperCase());
  let ruleId = existing?.id;
  if (existing) {
    const updated = await current.supabase.from("category_rules").update({
      category_id: category.id,
      active: true,
      priority: Math.max(existing.priority, 200),
    }).eq("id", existing.id);
    if (updated.error) return { error: updated.error.message };
  } else {
    const inserted = await current.supabase.from("category_rules").insert({
      household_id: current.session.householdId,
      match_type: "contains",
      pattern,
      match_field: "description",
      category_id: category.id,
      priority: 220,
      created_from: "user_correction",
      created_by: current.session.userId,
      active: true,
    }).select("id").single();
    if (inserted.error || !inserted.data) return { error: inserted.error?.message ?? "Não criei a regra." };
    ruleId = inserted.data.id as string;
  }
  await current.supabase.from("transactions").update({ rule_id: ruleId }).eq("id", input.transactionId);
  if (input.applySimilar && ruleId) {
    const probe: RuleRef = {
      id: ruleId,
      householdId: current.session.householdId,
      matchType: "contains",
      pattern,
      matchField: "description",
      categoryId: category.id,
      setKind: null,
      priority: 220,
      active: true,
    };
    const ids = bundle.transactions
      .filter((tx) => tx.id !== input.transactionId && tx.categorySource !== "user" && tx.kind !== "card_payment" && ruleMatches(tx.descriptionClean, probe))
      .map((tx) => tx.id);
    if (ids.length) {
      const kind = kindFromCategory(category);
      const updated = await current.supabase.from("transactions").update({
        category_id: category.id,
        category_source: "rule",
        rule_id: ruleId,
        kind,
      }).in("id", ids);
      if (updated.error) return { error: updated.error.message };
      await current.supabase.from("category_rules").update({ hits: ids.length }).eq("id", ruleId);
    }
  }
  await audit(current, "rule", "category_rules", ruleId);
  revalidatePath("/transacoes");
  revalidatePath("/inicio");
  revalidatePath("/configuracoes/regras");
  return { ok: true };
}

export async function savePlan(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const needs = Number(formData.get("needs"));
  const wants = Number(formData.get("wants"));
  const savings = Number(formData.get("savings"));
  if (![needs, wants, savings].every((n) => Number.isInteger(n) && n >= 0) || needs + wants + savings !== 100) {
    return { error: "Os percentuais precisam ser inteiros e somar 100." };
  }
  const incomeRaw = String(formData.get("income") || "").trim();
  const income = incomeRaw ? parseMoneyToCents(incomeRaw) : null;
  if (incomeRaw && (income == null || income < 0)) return { error: "Renda inválida." };
  const month = String(formData.get("month") || currentMonth());
  const { error } = await current.supabase.from("plan_settings").upsert({
    household_id: current.session.householdId,
    month: `${month}-01`,
    income_cents: income,
    needs_pct: needs,
    wants_pct: wants,
    savings_pct: savings,
  }, { onConflict: "household_id,month" });
  if (error) return { error: error.message };
  await syncHousehold(current.supabase, current.session, month);
  revalidatePath("/plano");
  revalidatePath("/alertas");
  return { ok: true };
}

export async function saveBudget(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const limit = parseMoneyToCents(String(formData.get("limit") || ""));
  if (limit == null || limit < 0) return { error: "Limite inválido." };
  const month = String(formData.get("month") || currentMonth());
  const { error } = await current.supabase.from("budgets").upsert({
    household_id: current.session.householdId,
    month: `${month}-01`,
    category_id: String(formData.get("categoryId") || ""),
    limit_cents: limit,
  }, { onConflict: "household_id,month,category_id" });
  if (error) return { error: error.message };
  await syncHousehold(current.supabase, current.session, month);
  revalidatePath("/plano");
  return { ok: true };
}

export async function saveFixed(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const amount = parseMoneyToCents(String(formData.get("amount") || ""));
  if (amount == null || amount < 0) return { error: "Valor inválido." };
  const payload = {
    household_id: current.session.householdId,
    name: String(formData.get("name") || "").trim(),
    category_id: String(formData.get("categoryId") || "") || null,
    amount_cents: amount,
    due_day: Math.min(31, Math.max(1, Number(formData.get("due") || 1))),
    active: formData.get("active") !== "0",
    source: "onboarding",
    owner_user_id: current.session.userId,
  };
  if (payload.name.length < 2) return { error: "Dê um nome ao gasto fixo." };
  const id = String(formData.get("id") || "");
  const result = id
    ? await current.supabase.from("fixed_expenses").update(payload).eq("id", id)
    : await current.supabase.from("fixed_expenses").insert(payload);
  if (result.error) return { error: result.error.message };
  revalidatePath("/plano");
  return { ok: true };
}

export async function saveRecurringChoice(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const status = String(formData.get("status") || "");
  if (!["active", "ignored", "cancelled"].includes(status)) return { error: "Status inválido." };
  const { error } = await current.supabase.from("recurring_items").upsert({
    household_id: current.session.householdId,
    merchant_key: String(formData.get("merchant") || ""),
    avg_cents: Number(formData.get("avg") || 0),
    last_seen: String(formData.get("seen") || "") || null,
    day_of_month: Number(formData.get("day") || 1),
    confirm: formData.get("confirm") === "1",
    price_up: formData.get("up") === "1",
    status,
    period: "monthly",
    category_id: String(formData.get("category") || "") || null,
  }, { onConflict: "household_id,merchant_key" });
  if (error) return { error: error.message };
  revalidatePath("/assinaturas");
  return { ok: true };
}

export async function setRecurringStatus(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const status = String(formData.get("status") || "");
  if (!["active", "ignored", "cancelled"].includes(status)) return { error: "Status inválido." };
  const { error } = await current.supabase.from("recurring_items").update({ status }).eq("id", String(formData.get("id") || "")).eq("household_id", current.session.householdId);
  if (error) return { error: error.message };
  revalidatePath("/assinaturas");
  return { ok: true };
}

export async function refreshAlerts() {
  const current = await gate();
  if (current.kind !== "ready") return;
  await syncHousehold(current.supabase, current.session);
}

export async function markAlertRead(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const id = String(formData.get("id") || "");
  const query = current.supabase.from("alerts").update({ read_at: new Date().toISOString() }).eq("household_id", current.session.householdId);
  const { error } = id === "all" ? await query.is("read_at", null) : await query.eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/alertas");
  return { ok: true };
}

export async function saveCategory(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const name = String(formData.get("name") || "").trim();
  const bucket = String(formData.get("bucket") || "");
  const id = String(formData.get("id") || "");
  const system = formData.get("system") === "1";
  if (name.length < 2) return { error: "Dê um nome à categoria." };
  const bucketValue = bucket === "needs" || bucket === "wants" || bucket === "savings" ? bucket : null;
  if (system && id) {
    const { error } = await current.supabase.from("category_settings").upsert({
      household_id: current.session.householdId,
      category_id: id,
      name,
      bucket: bucketValue,
    }, { onConflict: "household_id,category_id" });
    if (error) return { error: error.message };
  } else if (id) {
    const { error } = await current.supabase.from("categories").update({
      name,
      bucket: bucketValue,
      parent_id: String(formData.get("parent") || "") || null,
    }).eq("id", id).eq("household_id", current.session.householdId);
    if (error) return { error: error.message };
  } else {
    const { error } = await current.supabase.from("categories").insert({
      household_id: current.session.householdId,
      name,
      icon: "circle",
      color: "#C4785A",
      kind: "spend",
      bucket: bucketValue,
      parent_id: String(formData.get("parent") || "") || null,
      is_system: false,
    });
    if (error) return { error: error.message };
  }
  revalidatePath("/configuracoes/categorias");
  return { ok: true };
}

export async function mergeCategory(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const from = String(formData.get("from") || "");
  const to = String(formData.get("to") || "");
  if (!from || !to || from === to) return { error: "Escolha duas categorias diferentes." };
  const moved = await current.supabase.from("transactions").update({ category_id: to, category_source: "user" }).eq("household_id", current.session.householdId).eq("category_id", from);
  if (moved.error) return { error: moved.error.message };
  await current.supabase.from("category_rules").update({ category_id: to }).eq("household_id", current.session.householdId).eq("category_id", from);
  await current.supabase.from("categories").delete().eq("id", from).eq("household_id", current.session.householdId).eq("is_system", false);
  revalidatePath("/configuracoes/categorias");
  revalidatePath("/inicio");
  return { ok: true };
}

export async function saveRule(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const pattern = String(formData.get("pattern") || "").trim();
  const priority = Number(formData.get("priority") || 200);
  const id = String(formData.get("id") || "");
  if (pattern.length < 2 || pattern.length > 80) return { error: "O padrão precisa ter entre 2 e 80 caracteres." };
  const payload = {
    pattern,
    priority: Number.isInteger(priority) ? priority : 200,
    active: formData.get("active") !== "0",
    match_type: String(formData.get("matchType") || "contains"),
    category_id: String(formData.get("categoryId") || ""),
  };
  const result = id
    ? await current.supabase.from("category_rules").update(payload).eq("id", id).eq("household_id", current.session.householdId)
    : await current.supabase.from("category_rules").insert({
      ...payload,
      household_id: current.session.householdId,
      match_field: "description",
      created_from: "manual",
      created_by: current.session.userId,
    });
  if (result.error) return { error: result.error.message };
  revalidatePath("/configuracoes/regras");
  return { ok: true };
}

export async function deleteRule(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const { error } = await current.supabase.from("category_rules").delete().eq("id", String(formData.get("id") || "")).eq("household_id", current.session.householdId);
  if (error) return { error: error.message };
  revalidatePath("/configuracoes/regras");
  return { ok: true };
}

export async function savePixNames(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const userId = String(formData.get("userId") || current.session.userId);
  const names = String(formData.get("names") || "").split(",").map((part) => part.trim()).filter(Boolean);
  const docs = String(formData.get("docs") || "").split(",").map((part) => part.replace(/\D/g, "")).filter((part) => part.length >= 11);
  const { error } = await current.supabase.from("household_members").update({
    match_names: names,
    match_documents: docs,
  }).eq("household_id", current.session.householdId).eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/configuracoes");
  return { ok: true };
}

export async function renameHouse(formData: FormData): Promise<ActionResult> {
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const name = String(formData.get("name") || "").trim();
  if (name.length < 2) return { error: "Nome curto demais." };
  const { error } = await current.supabase.from("households").update({ name }).eq("id", current.session.householdId);
  if (error) return { error: error.message };
  revalidatePath("/configuracoes");
  return { ok: true };
}

export async function deleteMyAccount(formData: FormData): Promise<ActionResult> {
  const confirm = String(formData.get("confirm") || "");
  if (confirm !== "EXCLUIR") return { error: "Digite EXCLUIR para confirmar." };
  const current = await gate();
  if (current.kind !== "ready") return { error: "Entre de novo." };
  const admin = createAdminClient();
  if (!admin) return { error: "Servidor sem chave de serviço." };
  const alone = await current.supabase.rpc("delete_my_household_if_alone");
  if (alone.error) return { error: alone.error.message };
  const removed = await admin.auth.admin.deleteUser(current.session.userId);
  if (removed.error) return { error: "Não consegui apagar o login. Tente de novo em instantes." };
  await current.supabase.auth.signOut();
  return { ok: true, redirectTo: "/entrar" };
}

async function syncHousehold(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, session: Session, month = currentMonth()) {
  const bundle = await loadBundle(supabase, session, month);
  const outs = bundle.transactions.filter((tx) => tx.direction === "out" && !tx.excluded && (tx.kind === "spend" || tx.kind === "fee"));
  const detected = detectRecurring(outs.map((tx) => ({
    merchantKey: tx.descriptionClean,
    postedAt: tx.postedAt,
    amountCents: tx.amountCents,
    subscriptionRule: tx.categoryId === CATEGORY_IDS.assinaturas,
    categoryId: tx.categoryId,
    installmentTotal: tx.installmentTotal,
  })));
  const { data: existing } = await supabase.from("recurring_items").select("merchant_key, status").eq("household_id", session.householdId);
  const statusOf = new Map(((existing ?? []) as { merchant_key: string; status: "active" | "cancelled" | "ignored" }[]).map((row) => [row.merchant_key, row.status]));
  if (detected.length) {
    await supabase.from("recurring_items").upsert(detected.map((item) => ({
      household_id: session.householdId,
      merchant_key: item.merchantKey,
      category_id: item.categoryId,
      avg_cents: item.avgCents,
      last_seen: item.lastSeen,
      day_of_month: item.dayOfMonth,
      confirm: item.confirm,
      price_up: item.priceUp,
      period: "monthly",
      status: mergeRecurringStatus(statusOf.get(item.merchantKey) ?? null),
    })), { onConflict: "household_id,merchant_key" });
  }
  const monthTx = bundle.transactions.filter((tx) => tx.postedAt.startsWith(month));
  const names = new Map(bundle.categories.map((cat) => [cat.id, cat.name]));
  const buckets = new Map(bundle.categories.map((cat) => [cat.id, cat.bucket]));
  const spentByCat = new Map<string, number>();
  for (const tx of monthTx) {
    const spent = spendContribution({
      id: tx.id, postedAt: tx.postedAt, amountCents: tx.amountCents, direction: tx.direction, kind: tx.kind, categoryId: tx.categoryId ?? "", excluded: tx.excluded, installmentTotal: tx.installmentTotal,
    });
    if (!tx.categoryId || spent === 0) continue;
    spentByCat.set(tx.categoryId, (spentByCat.get(tx.categoryId) ?? 0) + spent);
  }
  const income = monthTx.reduce((sum, tx) => sum + (tx.kind === "income" && tx.direction === "in" && !tx.excluded ? tx.amountCents : 0), 0);
  const plan = computePlan({
    informedIncomeCents: bundle.plan?.incomeCents ?? null,
    transactionIncomeCents: income,
    needsPct: bundle.plan?.needsPct ?? 50,
    wantsPct: bundle.plan?.wantsPct ?? 30,
    savingsPct: bundle.plan?.savingsPct ?? 20,
    fixedExpenses: bundle.fixed.filter((item) => item.active).map((item) => ({
      categoryId: item.categoryId ?? "",
      amountCents: item.amountCents,
      bucket: item.categoryId ? buckets.get(item.categoryId) ?? null : null,
    })),
    transactions: monthTx.map((tx) => ({
      categoryId: tx.categoryId ?? "",
      bucket: tx.categoryId ? buckets.get(tx.categoryId) ?? null : null,
      spendCents: spendContribution({
        id: tx.id, postedAt: tx.postedAt, amountCents: tx.amountCents, direction: tx.direction, kind: tx.kind, categoryId: tx.categoryId ?? "", excluded: tx.excluded, installmentTotal: tx.installmentTotal,
      }),
      installment: (tx.installmentTotal ?? 0) > 1,
    })),
    budgets: bundle.budgets.filter((item) => item.month === month).map((item) => ({ categoryId: item.categoryId, limitCents: item.limitCents })),
    dayOfMonth: Number(todayInSaoPaulo().slice(8, 10)),
    daysInMonth: daysInMonthKey(month),
  });
  const drafts = draftAlerts({
    month,
    planAlerts: plan.alerts,
    categoryNames: names,
    recurring: detected,
    fixedNames: bundle.fixed.filter((item) => item.active).map((item) => item.name),
    bills: bundle.accounts.filter((account) => account.kind === "credit_card" && account.dueDay).map((account) => ({
      accountId: account.id,
      name: account.name,
      dueDay: account.dueDay ?? 1,
      invoiceCents: invoiceOf(bundle.transactions, account.id, month),
    })),
    today: todayInSaoPaulo(),
    investments: monthTx.filter((tx) => tx.kind === "investment").map((tx) => ({ id: tx.id, description: tx.descriptionClean || tx.descriptionRaw })),
  });
  const keys = drafts.map((draft) => draft.dedupeKey);
  if (keys.length === 0) {
    await supabase.from("alerts").delete().eq("household_id", session.householdId).is("read_at", null);
  } else {
    await supabase.from("alerts").delete().eq("household_id", session.householdId).is("read_at", null).not("dedupe_key", "in", `(${keys.join(",")})`);
    await supabase.from("alerts").upsert(drafts.map((draft) => ({
      household_id: session.householdId,
      type: draft.type,
      dedupe_key: draft.dedupeKey,
      payload: { title: draft.title, body: draft.body, href: draft.href },
    })), { onConflict: "household_id,dedupe_key", ignoreDuplicates: true });
  }
}

function invoiceOf(transactions: { accountId: string; postedAt: string; amountCents: number; direction: "in" | "out"; kind: TxKind; excluded: boolean; categoryId: string | null; installmentTotal: number | null; id: string }[], accountId: string, month: string) {
  return transactions.filter((tx) => tx.accountId === accountId && tx.postedAt.startsWith(month)).reduce((sum, tx) => sum + Math.max(0, spendContribution({
    id: tx.id, postedAt: tx.postedAt, amountCents: tx.amountCents, direction: tx.direction, kind: tx.kind, categoryId: tx.categoryId ?? "", excluded: tx.excluded, installmentTotal: tx.installmentTotal,
  })), 0);
}

function toRules(rules: { id: string; householdId: string | null; pattern: string; matchType: RuleRef["matchType"]; categoryId: string; priority: number; active: boolean }[]): RuleRef[] {
  return rules.map((rule) => ({
    id: rule.id,
    householdId: rule.householdId,
    matchType: rule.matchType,
    pattern: rule.pattern,
    matchField: "description",
    categoryId: rule.categoryId,
    setKind: null,
    priority: rule.priority,
    active: rule.active,
  }));
}

async function audit(current: Extract<Awaited<ReturnType<typeof gate>>, { kind: "ready" }>, action: string, entity: string, entityId?: string) {
  await current.supabase.from("audit_log").insert({
    household_id: current.session.householdId,
    user_id: current.session.userId,
    action,
    entity,
    entity_id: entityId ?? null,
  });
}

function numOrNull(value: FormDataEntryValue | null): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
}
