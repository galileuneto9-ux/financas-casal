import Link from "next/link";
import { PendingForm } from "@/components/forms";
import { Money, Top } from "@/components/shell";
import { INSTITUTIONS } from "@/lib/catalog";
import { createAccount, undoImport, updateAccount } from "@/server/actions";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";
import { currentMonth } from "@/lib/dates";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { checking: "Conta corrente", savings: "Poupança", credit_card: "Cartão" };

function centsToInput(cents: number): string {
  const abs = Math.abs(cents);
  const sign = cents < 0 ? "-" : "";
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

export default async function ContasPage() {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const mine = bundle.accounts.filter((account) => account.ownerUserId === current.session.userId);
  return (
    <>
      <Top title="Contas" eyebrow="Origem: importação" />
      <p className="note" style={{ marginBottom: 12 }}>Open Finance entra na fase 2. A conexão fica atrás da mesma ideia de fonte de dados, sem chamar a rede agora.</p>
      <div className="stack" style={{ marginBottom: 12 }}>
        {mine.length === 0 ? <p className="empty card">Nenhuma conta sua ainda.</p> : null}
        {mine.map((account) => (
          <article key={account.id} className="card stack">
            <div className="row">
              <div>
                <h2>{account.name}</h2>
                <p className="faint">{account.institutionName} · {KIND[account.kind]} · {account.visibility === "private" ? "privada" : "compartilhada"} · {account.source === "pluggy" ? "Open Finance" : "importada"}</p>
              </div>
              {account.balanceCents == null ? <span className="faint">saldo não informado</span> : <Money cents={account.balanceCents} className="sm" />}
            </div>
            <PendingForm action={updateAccount}>
              <input type="hidden" name="id" value={account.id} />
              <label className="field">Nome<input name="name" defaultValue={account.name} /></label>
              <label className="field">Saldo em R$ (vazio se ainda não souber)
                <input name="balance" inputMode="decimal" placeholder="saldo não informado" defaultValue={account.balanceCents == null ? "" : centsToInput(account.balanceCents)} />
              </label>
              <label className="field">Visibilidade
                <select name="visibility" defaultValue={account.visibility}>
                  <option value="shared">Compartilhada</option>
                  <option value="private">Privada — some para a outra pessoa</option>
                </select>
              </label>
              {account.kind === "credit_card" ? (
                <div className="grid-2">
                  <label className="field">Fecha dia<input name="closing" defaultValue={account.closingDay ?? ""} inputMode="numeric" /></label>
                  <label className="field">Vence dia<input name="due" defaultValue={account.dueDay ?? ""} inputMode="numeric" /></label>
                </div>
              ) : null}
              <label className="row"><input type="checkbox" name="archived" value="1" defaultChecked={account.archived} /> Arquivar</label>
              <button className="btn" type="submit">Salvar conta</button>
            </PendingForm>
            <Link className="btn primary" href={`/importar?conta=${account.id}`}>Importar extrato</Link>
          </article>
        ))}
      </div>
      <PendingForm action={createAccount}>
        <section className="card stack">
          <h2>Nova conta</h2>
          <label className="field">Nome<input name="name" required placeholder="Conta corrente" /></label>
          <label className="field">Instituição
            <select name="institution">
              {INSTITUTIONS.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
            </select>
          </label>
          <label className="field">Tipo
            <select name="kind">
              <option value="checking">Conta corrente</option>
              <option value="savings">Poupança</option>
              <option value="credit_card">Cartão</option>
            </select>
          </label>
          <label className="field">Quem vê
            <select name="visibility">
              <option value="shared">A casa</option>
              <option value="private">Só eu</option>
            </select>
          </label>
          <button className="btn primary" type="submit">Criar conta</button>
        </section>
      </PendingForm>
      <section className="card stack" style={{ marginTop: 12 }}>
        <h2>Importações</h2>
        {bundle.imports.length === 0 ? <p className="empty">Nenhuma ainda.</p> : bundle.imports.map((item) => (
          <div key={item.id} className="row">
            <span>{item.fileKind}<div className="faint">{item.rowsNew} novas · {item.rowsDup} duplicadas · {item.status === "undone" ? "desfeita" : "ativa"}</div></span>
            {item.status === "confirmed" ? (
              <PendingForm action={undoImport}>
                <input type="hidden" name="id" value={item.id} />
                <button className="btn" type="submit">Desfazer</button>
              </PendingForm>
            ) : null}
          </div>
        ))}
      </section>
    </>
  );
}
