"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Money } from "@/components/shell";
import { formatDay } from "@/lib/dates";
import { applyLearnedRule, saveTransaction } from "@/server/actions";

export type TxCard = {
  id: string;
  postedAt: string;
  title: string;
  subtitle: string;
  amountCents: number;
  direction: "in" | "out";
  categoryId: string | null;
  categoryName: string;
  icon: string;
  color: string;
  clean: string;
  kind: string;
};

export function TxEditor({
  items,
  categories,
  title,
}: {
  items: TxCard[];
  categories: { id: string; name: string }[];
  title?: string;
}) {
  const [open, setOpen] = useState<TxCard | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [clean, setClean] = useState("");
  const [excluded, setExcluded] = useState(false);
  const [split, setSplit] = useState(false);
  const [secondCategory, setSecondCategory] = useState("");
  const [secondAmount, setSecondAmount] = useState("");
  const [error, setError] = useState("");
  const [ask, setAsk] = useState<{ pattern: string; similar: number; categoryId: string } | null>(null);
  const [pending, setPending] = useState(false);

  function start(item: TxCard) {
    setOpen(item);
    setCategoryId(item.categoryId ?? categories[0]?.id ?? "");
    setClean(item.clean);
    setExcluded(false);
    setSplit(false);
    setError("");
    setAsk(null);
  }

  async function save() {
    if (!open) return;
    setPending(true);
    setError("");
    const splits = split
      ? [
          { categoryId, amountCents: open.amountCents - Math.round(Number(secondAmount.replace(",", ".")) * 100) },
          { categoryId: secondCategory, amountCents: Math.round(Number(secondAmount.replace(",", ".")) * 100) },
        ]
      : undefined;
    const result = await saveTransaction({
      id: open.id,
      categoryId,
      descriptionClean: clean,
      excluded,
      splits,
    });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.pattern && (result.similar ?? 0) >= 0 && categoryId !== open.categoryId) {
      setAsk({ pattern: result.pattern, similar: result.similar ?? 0, categoryId });
      return;
    }
    setOpen(null);
  }

  async function learn(applySimilar: boolean) {
    if (!open || !ask) return;
    setPending(true);
    const result = await applyLearnedRule({
      transactionId: open.id,
      pattern: ask.pattern,
      categoryId: ask.categoryId,
      applySimilar,
    });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setOpen(null);
  }

  return (
    <section className="card">
      {title ? <h2>{title}</h2> : null}
      {items.length === 0 ? <p className="empty">Nada por aqui neste mês.</p> : null}
      {items.map((item) => (
        <article key={item.id} className="tx">
          <span className="bubble" style={{ color: item.color }}><Icon name={item.icon} /></span>
          <button type="button" onClick={() => start(item)} style={{ background: "transparent", border: 0, textAlign: "left", padding: 0 }}>
            <strong>{item.title}</strong>
            <div className="faint">{formatDay(item.postedAt)} · {item.subtitle}</div>
          </button>
          <Money cents={item.direction === "out" ? -item.amountCents : item.amountCents} className={`sm ${item.direction === "out" ? "out" : "in"}`} />
        </article>
      ))}
      {open ? (
        <div className="menu" role="presentation" onClick={() => setOpen(null)}>
          <div className="sheet" role="dialog" aria-label="Editar lançamento" onClick={(event) => event.stopPropagation()}>
            <h2>{open.title}</h2>
            <p className="faint">{open.kind === "card_payment" ? "Pagamento de fatura fica fora dos gastos." : open.kind === "transfer" ? "Transferência fica fora dos gastos e da renda." : null}</p>
            {ask ? (
              <div className="stack">
                <p>Criar regra para “{ask.pattern}”? Aplicar também aos parecidos ({ask.similar})?</p>
                <button className="btn primary" type="button" disabled={pending} onClick={() => learn(true)}>Criar regra e aplicar</button>
                <button className="btn" type="button" disabled={pending} onClick={() => learn(false)}>Só este lançamento</button>
              </div>
            ) : (
              <div className="stack">
                <label className="field">Categoria
                  <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                    {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                </label>
                <label className="field">Estabelecimento
                  <input value={clean} onChange={(event) => setClean(event.target.value)} />
                </label>
                <label className="row"><input type="checkbox" checked={excluded} onChange={(event) => setExcluded(event.target.checked)} /> Ignorar nos gastos</label>
                <label className="row"><input type="checkbox" checked={split} onChange={(event) => setSplit(event.target.checked)} /> Dividir em duas categorias</label>
                {split ? (
                  <>
                    <label className="field">Segunda categoria
                      <select value={secondCategory} onChange={(event) => setSecondCategory(event.target.value)}>
                        <option value="">Escolha</option>
                        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                    </label>
                    <label className="field">Valor da segunda parte (R$)
                      <input inputMode="decimal" value={secondAmount} onChange={(event) => setSecondAmount(event.target.value)} />
                    </label>
                  </>
                ) : null}
                {error ? <p className="error">{error}</p> : null}
                <button className="btn primary" type="button" disabled={pending} onClick={save}>{pending ? "Salvando…" : "Salvar"}</button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
