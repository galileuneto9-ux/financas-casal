import { OnboardingWizard } from "@/components/onboarding-wizard";
import { Top } from "@/components/shell";
import { CATEGORY_IDS } from "@/lib/catalog";
import { currentMonth } from "@/lib/dates";
import { detectRecurring } from "@/lib/recurring";
import { loadBundle } from "@/server/load";
import { requireReady } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const current = await requireReady();
  if (current.kind !== "ready") return null;
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const suggestions = detectRecurring(bundle.transactions.filter((tx) => tx.direction === "out").map((tx) => ({
    merchantKey: tx.descriptionClean,
    postedAt: tx.postedAt,
    amountCents: tx.amountCents,
    subscriptionRule: tx.categoryId === CATEGORY_IDS.assinaturas,
    categoryId: tx.categoryId,
    installmentTotal: tx.installmentTotal,
  }))).slice(0, 8).map((item) => ({
    name: item.merchantKey,
    categoryId: item.categoryId ?? CATEGORY_IDS.outros,
    amountCents: item.avgCents,
    dueDay: item.dayOfMonth,
  }));
  return (
    <>
      <Top title="Começar a casa" eyebrow={current.session.householdName} />
      <OnboardingWizard
        members={current.session.members.map((member) => ({ userId: member.userId, displayName: member.displayName }))}
        accounts={bundle.accounts.filter((account) => account.ownerUserId === current.session.userId).map((account) => ({ id: account.id, name: account.name }))}
        suggestions={suggestions}
      />
    </>
  );
}
