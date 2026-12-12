import { redirect } from "next/navigation";
import type { Session } from "@/lib/models";
import { createClient } from "@/lib/supabase/server";

type MemberRow = {
  household_id: string;
  user_id: string;
  role: "owner" | "member";
  display_name: string;
  match_names: string[] | null;
  match_documents: string[] | null;
  income_cents: number | null;
};

export type Gate =
  | { kind: "setup" }
  | { kind: "guest" }
  | { kind: "nohouse"; userId: string; email: string }
  | { kind: "ready"; session: Session; supabase: NonNullable<Awaited<ReturnType<typeof createClient>>> };

export async function gate(): Promise<Gate> {
  const supabase = await createClient();
  if (!supabase) return { kind: "setup" };
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return { kind: "guest" };
  const { data: mine, error } = await supabase
    .from("household_members")
    .select("household_id, user_id, role, display_name, match_names, match_documents, income_cents")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!mine) return { kind: "nohouse", userId: user.id, email: user.email ?? "" };
  const member = mine as MemberRow;
  const [{ data: house, error: houseError }, { data: members, error: membersError }] = await Promise.all([
    supabase.from("households").select("id, name, onboarding_completed_at").eq("id", member.household_id).single(),
    supabase
      .from("household_members")
      .select("household_id, user_id, role, display_name, match_names, match_documents, income_cents")
      .eq("household_id", member.household_id),
  ]);
  if (houseError) throw new Error(houseError.message);
  if (membersError) throw new Error(membersError.message);
  const household = house as { id: string; name: string; onboarding_completed_at: string | null };
  const session: Session = {
    userId: user.id,
    email: user.email ?? "",
    householdId: household.id,
    householdName: household.name,
    onboarded: Boolean(household.onboarding_completed_at),
    role: member.role,
    displayName: member.display_name,
    members: ((members ?? []) as MemberRow[]).map((row) => ({
      userId: row.user_id,
      displayName: row.display_name,
      role: row.role,
      incomeCents: row.income_cents,
      matchNames: row.match_names ?? [],
      matchDocuments: row.match_documents ?? [],
    })),
  };
  return { kind: "ready", session, supabase };
}

export async function requireReady() {
  const current = await gate();
  if (current.kind === "setup") return current;
  if (current.kind === "guest") redirect("/entrar");
  if (current.kind === "nohouse") redirect("/comecar");
  return current;
}

export async function requireOnboarded() {
  const current = await requireReady();
  if (current.kind === "ready" && !current.session.onboarded) redirect("/onboarding");
  return current;
}
