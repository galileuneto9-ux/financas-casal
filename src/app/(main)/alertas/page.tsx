import Link from "next/link";
import { PendingForm } from "@/components/forms";
import { Top } from "@/components/shell";
import { currentMonth } from "@/lib/dates";
import { markAlertRead, refreshAlerts } from "@/server/actions";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function AlertasPage() {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  await refreshAlerts();
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const open = bundle.alerts.filter((alert) => !alert.read);
  return (
    <>
      <Top title="Alertas" eyebrow="Dentro do app" />
      {open.length === 0 ? <p className="empty card">Nenhum aviso agora. Quando uma categoria passar de 80% ou de 100%, aparece aqui.</p> : null}
      <div className="stack">
        {open.map((alert) => (
          <article key={alert.id} className="card stack">
            <h2>{alert.title}</h2>
            <p>{alert.body}</p>
            <div className="row">
              <Link href={alert.href}>Ver</Link>
              <PendingForm action={markAlertRead}>
                <input type="hidden" name="id" value={alert.id} />
                <button className="btn" type="submit">Marcar como lido</button>
              </PendingForm>
            </div>
          </article>
        ))}
      </div>
      {open.length > 1 ? (
        <PendingForm action={markAlertRead}>
          <input type="hidden" name="id" value="all" />
          <button className="btn full" type="submit" style={{ marginTop: 12 }}>Marcar todos como lidos</button>
        </PendingForm>
      ) : null}
    </>
  );
}
