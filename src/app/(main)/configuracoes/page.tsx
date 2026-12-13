import { headers } from "next/headers";
import Link from "next/link";
import { PendingForm } from "@/components/forms";
import { Top } from "@/components/shell";
import { createInvite, renameHouse, savePixNames } from "@/server/actions";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function ConfigPage() {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const { session } = current;
  const headerList = await headers();
  const host = headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  const origin = host ? `${proto}://${host}` : "";
  return (
    <>
      <Top title="Casa" eyebrow={session.householdName} />
      <PendingForm action={renameHouse}>
        <section className="card stack" style={{ marginBottom: 12 }}>
          <label className="field">Nome da casa
            <input name="name" defaultValue={session.householdName} />
          </label>
          <button className="btn" type="submit">Salvar nome</button>
        </section>
      </PendingForm>
      <section className="card stack" style={{ marginBottom: 12 }}>
        <h2>Membros</h2>
        {session.members.map((member) => (
          <div key={member.userId}>
            <strong>{member.displayName}</strong>
            <div className="faint">{member.role === "owner" ? "Quem criou a casa" : "Convidado"} {member.userId === session.userId ? "· você" : ""}</div>
            <PendingForm action={savePixNames}>
              <input type="hidden" name="userId" value={member.userId} />
              <label className="field">Nome como aparece no banco (separados por vírgula)
                <input name="names" defaultValue={member.matchNames.join(", ")} placeholder="Nome completo do extrato" />
              </label>
              <p className="faint">Pix para esse nome, de qualquer pessoa da casa, vira transferência entre contas.</p>
              <label className="field">CPF só com números, se quiser reconhecer
                <input name="docs" defaultValue={member.matchDocuments.join(", ")} inputMode="numeric" />
              </label>
              <button className="btn" type="submit">Salvar reconhecimento</button>
            </PendingForm>
          </div>
        ))}
      </section>
      <PendingForm action={createInvite}>
        <section className="card stack" style={{ marginBottom: 12 }}>
          <h2>Convidar</h2>
          <p className="faint">A pessoa cria a própria senha. O link não gasta o convite só de ser aberto.</p>
          <input type="hidden" name="origin" value={origin} />
          <label className="field">E-mail
            <input name="email" type="email" required placeholder="pessoa@email.com" />
          </label>
          <button className="btn primary" type="submit">Gerar convite</button>
        </section>
      </PendingForm>
      <nav className="card stack">
        <Link href="/configuracoes/categorias">Categorias</Link>
        <Link href="/configuracoes/regras">Regras</Link>
        <Link href="/configuracoes/exportar">Exportar dados</Link>
        <Link href="/configuracoes/excluir">Excluir minha conta</Link>
        <Link href="/privacidade">Política de privacidade</Link>
      </nav>
    </>
  );
}
