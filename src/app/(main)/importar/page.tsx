import { ImportForm } from "@/components/import-form";
import { Top } from "@/components/shell";
import { currentMonth } from "@/lib/dates";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function ImportarPage({ searchParams }: { searchParams: Promise<{ conta?: string }> }) {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const params = await searchParams;
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const mine = bundle.accounts.filter((account) => account.ownerUserId === current.session.userId && !account.archived);
  const ordered = params.conta ? [...mine.filter((account) => account.id === params.conta), ...mine.filter((account) => account.id !== params.conta)] : mine;
  return (
    <>
      <Top title="Importar extrato" eyebrow="O arquivo não fica salvo" />
      {ordered.length === 0 ? <p className="card">Crie uma conta antes de importar.</p> : <ImportForm accounts={ordered.map((account) => ({ id: account.id, name: account.name }))} />}
    </>
  );
}
