import { PendingForm } from "@/components/forms";
import { Top } from "@/components/shell";
import { currentMonth } from "@/lib/dates";
import { mergeCategory, saveCategory } from "@/server/actions";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function CategoriasPage() {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  return (
    <>
      <Top title="Categorias" eyebrow="Balde 50/30/20" />
      <div className="stack" style={{ marginBottom: 12 }}>
        {bundle.categories.map((category) => (
          <PendingForm key={category.id} action={saveCategory}>
            <article className="card stack">
              <input type="hidden" name="id" value={category.id} />
              <input type="hidden" name="system" value={category.system ? "1" : "0"} />
              <label className="field">Nome
                <input name="name" defaultValue={category.name} />
              </label>
              {category.kind === "spend" ? (
                <label className="field">Balde
                  <select name="bucket" defaultValue={category.bucket ?? ""}>
                    <option value="">Sem balde</option>
                    <option value="needs">Necessidades</option>
                    <option value="wants">Desejos</option>
                    <option value="savings">Poupança e dívidas</option>
                  </select>
                </label>
              ) : <p className="faint">{category.kind === "income" ? "Entrada" : "Fora dos gastos"}</p>}
              {!category.system ? (
                <label className="field">Subcategoria de
                  <select name="parent" defaultValue={category.parentId ?? ""}>
                    <option value="">Nenhuma</option>
                    {bundle.categories.filter((item) => item.id !== category.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
              ) : null}
              <button className="btn" type="submit">Salvar</button>
            </article>
          </PendingForm>
        ))}
      </div>
      <PendingForm action={saveCategory}>
        <section className="card stack" style={{ marginBottom: 12 }}>
          <h2>Nova categoria</h2>
          <label className="field">Nome<input name="name" required /></label>
          <label className="field">Balde
            <select name="bucket">
              <option value="needs">Necessidades</option>
              <option value="wants">Desejos</option>
              <option value="savings">Poupança e dívidas</option>
            </select>
          </label>
          <button className="btn primary" type="submit">Criar</button>
        </section>
      </PendingForm>
      <PendingForm action={mergeCategory}>
        <section className="card stack">
          <h2>Mesclar</h2>
          <p className="faint">Os lançamentos da primeira passam para a segunda. Correção manual, para a regra padrão não desfazer.</p>
          <label className="field">De
            <select name="from">{bundle.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          </label>
          <label className="field">Para
            <select name="to">{bundle.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          </label>
          <button className="btn" type="submit">Mesclar</button>
        </section>
      </PendingForm>
    </>
  );
}
