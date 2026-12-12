import { PendingForm } from "@/components/forms";
import { Top } from "@/components/shell";
import { currentMonth } from "@/lib/dates";
import { deleteRule, saveRule } from "@/server/actions";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function RegrasPage() {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  const house = bundle.rules.filter((rule) => rule.householdId);
  const seed = bundle.rules.filter((rule) => !rule.householdId);
  const name = (id: string) => bundle.categories.find((category) => category.id === id)?.name ?? "Categoria";
  return (
    <>
      <Top title="Regras" eyebrow="A casa vem antes do padrão" />
      <PendingForm action={saveRule}>
        <section className="card stack" style={{ marginBottom: 12 }}>
          <h2>Nova regra</h2>
          <label className="field">Trecho na descrição<input name="pattern" required placeholder="MERCADO LIVRE" /></label>
          <label className="field">Como casa
            <select name="matchType">
              <option value="contains">Contém</option>
              <option value="word">Palavra inteira</option>
              <option value="starts_with">Começa com</option>
              <option value="exact">Igual</option>
            </select>
          </label>
          <label className="field">Categoria
            <select name="categoryId">{bundle.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          </label>
          <label className="field">Prioridade (maior vence)<input name="priority" type="number" defaultValue={220} /></label>
          <button className="btn primary" type="submit">Criar</button>
        </section>
      </PendingForm>
      <h2 style={{ margin: "8px 0" }}>Da casa</h2>
      <div className="stack" style={{ marginBottom: 16 }}>
        {house.length === 0 ? <p className="empty card">Nenhuma ainda. Corrija um lançamento e aceite criar a regra.</p> : null}
        {house.sort((a, b) => b.priority - a.priority).map((rule) => (
          <article key={rule.id} className="card stack">
            <PendingForm action={saveRule}>
              <input type="hidden" name="id" value={rule.id} />
              <label className="field">Padrão<input name="pattern" defaultValue={rule.pattern} /></label>
              <label className="field">Prioridade<input name="priority" type="number" defaultValue={rule.priority} /></label>
              <label className="field">Categoria
                <select name="categoryId" defaultValue={rule.categoryId}>{bundle.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
              </label>
              <input type="hidden" name="matchType" value={rule.matchType} />
              <label className="row"><input type="checkbox" name="active" value="0" defaultChecked={!rule.active} /> Desativar</label>
              <button className="btn" type="submit">Salvar</button>
            </PendingForm>
            <PendingForm action={deleteRule}>
              <input type="hidden" name="id" value={rule.id} />
              <button className="btn danger" type="submit">Apagar</button>
            </PendingForm>
          </article>
        ))}
      </div>
      <h2 style={{ margin: "8px 0" }}>Padrão, só leitura</h2>
      <section className="card">
        {seed.map((rule) => (
          <div key={rule.id} className="row" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <span>{rule.pattern}<div className="faint">{rule.matchType} · prioridade {rule.priority}</div></span>
            <span className="faint">{name(rule.categoryId)}</span>
          </div>
        ))}
      </section>
    </>
  );
}
