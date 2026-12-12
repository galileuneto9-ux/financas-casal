"use client";

import { useState } from "react";
import { FIXED_EXPENSE_PROMPTS } from "@/lib/catalog";
import { parseMoneyToCents } from "@/lib/money";
import { saveOnboarding } from "@/server/actions";

type FixedDraft = { name: string; categoryId: string; amount: string; dueDay: string; skip: boolean };

export function OnboardingWizard({
  members,
  accounts,
  suggestions,
}: {
  members: { userId: string; displayName: string }[];
  accounts: { id: string; name: string }[];
  suggestions: { name: string; categoryId: string; amountCents: number; dueDay: number }[];
}) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [fixed, setFixed] = useState<FixedDraft[]>(
    FIXED_EXPENSE_PROMPTS.map((prompt) => {
      const suggestion = suggestions.find((item) => item.categoryId === prompt.categoryId && item.name.toLowerCase().includes(prompt.label.split(" ")[0].toLowerCase()));
      return {
        name: suggestion?.name || prompt.label,
        categoryId: prompt.categoryId,
        amount: suggestion ? (suggestion.amountCents / 100).toFixed(2).replace(".", ",") : "",
        dueDay: String(suggestion?.dueDay || 10),
        skip: !suggestion,
      };
    }),
  );
  const [card, setCard] = useState(0);
  const [incomes, setIncomes] = useState(members.map((member) => ({ userId: member.userId, amount: "" })));
  const [goals, setGoals] = useState([{ name: "", target: "", monthly: "" }, { name: "", target: "", monthly: "" }, { name: "", target: "", monthly: "" }]);
  const [privateIds, setPrivateIds] = useState<string[]>([]);

  async function finish(skipRest: boolean) {
    setPending(true);
    setError("");
    const result = await saveOnboarding({
      fixed: skipRest ? [] : fixed.filter((item) => !item.skip && item.amount.trim()).map((item) => ({
        name: item.name,
        categoryId: item.categoryId,
        amountCents: parseMoneyToCents(item.amount) ?? 0,
        dueDay: Number(item.dueDay) || 1,
      })),
      incomes: incomes.map((item) => ({ userId: item.userId, cents: item.amount.trim() ? parseMoneyToCents(item.amount) : null })),
      goals: goals.filter((goal) => goal.name.trim()).slice(0, 3).map((goal) => ({
        name: goal.name,
        targetCents: parseMoneyToCents(goal.target) ?? 0,
        monthlyCents: goal.monthly.trim() ? parseMoneyToCents(goal.monthly) : null,
      })),
      privateAccountIds: privateIds,
    });
    if (result?.redirectTo) {
      window.location.assign(result.redirectTo);
      return;
    }
    setPending(false);
    if (result?.error) setError(result.error);
  }

  const current = fixed[card];
  return (
    <div className="stack">
      <p className="faint">Passo {Math.min(step + 1, 4)} de 4. Dá para pular e voltar no plano.</p>
      {step === 0 ? (
        <section className="card stack">
          <h2>Como os dados chegam</h2>
          <p>Nesta fase você importa o extrato (OFX, CSV ou o PDF da conta Itaú). Open Finance fica para a fase seguinte, sem custo agora.</p>
          <button className="btn primary" type="button" onClick={() => setStep(1)}>Continuar</button>
        </section>
      ) : null}
      {step === 1 && current ? (
        <section className="card stack">
          <h2>{FIXED_EXPENSE_PROMPTS[card].label}</h2>
          <p className="faint">{card + 1} de {fixed.length}. Se já apareceu no extrato, o valor veio preenchido.</p>
          <label className="field">Nome
            <input value={current.name} onChange={(event) => updateFixed(card, { name: event.target.value })} />
          </label>
          <label className="field">Valor mensal
            <input inputMode="decimal" placeholder="0,00" value={current.amount} onChange={(event) => updateFixed(card, { amount: event.target.value, skip: false })} />
          </label>
          <label className="field">Dia do vencimento
            <input inputMode="numeric" value={current.dueDay} onChange={(event) => updateFixed(card, { dueDay: event.target.value })} />
          </label>
          <div className="row">
            <button className="btn" type="button" onClick={() => (card === 0 ? setStep(0) : setCard(card - 1))}>Voltar</button>
            <button className="btn" type="button" onClick={() => { updateFixed(card, { skip: true, amount: "" }); advance(); }}>Pular este</button>
            <button className="btn primary" type="button" onClick={advance}>Próximo</button>
          </div>
        </section>
      ) : null}
      {step === 2 ? (
        <section className="card stack">
          <h2>Renda mensal</h2>
          <p className="faint">Opcional. Se ficar em branco, o plano usa as entradas do mês.</p>
          {members.map((member, index) => (
            <label key={member.userId} className="field">{member.displayName}
              <input inputMode="decimal" placeholder="0,00" value={incomes[index]?.amount ?? ""} onChange={(event) => {
                const next = [...incomes];
                next[index] = { userId: member.userId, amount: event.target.value };
                setIncomes(next);
              }} />
            </label>
          ))}
          <div className="row">
            <button className="btn" type="button" onClick={() => setStep(1)}>Voltar</button>
            <button className="btn primary" type="button" onClick={() => setStep(3)}>Próximo</button>
          </div>
        </section>
      ) : null}
      {step === 3 ? (
        <section className="card stack">
          <h2>Metas e contas privadas</h2>
          {goals.map((goal, index) => (
            <div key={index} className="stack">
              <label className="field">Meta {index + 1}
                <input placeholder="Reserva, dívida, viagem…" value={goal.name} onChange={(event) => editGoal(index, { name: event.target.value })} />
              </label>
              <div className="grid-2">
                <label className="field">Alvo
                  <input inputMode="decimal" value={goal.target} onChange={(event) => editGoal(index, { target: event.target.value })} />
                </label>
                <label className="field">Por mês
                  <input inputMode="decimal" value={goal.monthly} onChange={(event) => editGoal(index, { monthly: event.target.value })} />
                </label>
              </div>
            </div>
          ))}
          {accounts.length ? <p>Marque o que só você deve ver.</p> : <p className="faint">Quando importar uma conta, dá para marcá-la como privada.</p>}
          {accounts.map((account) => (
            <label key={account.id} className="row">
              <span>{account.name}</span>
              <input type="checkbox" checked={privateIds.includes(account.id)} onChange={(event) => {
                setPrivateIds((ids) => event.target.checked ? [...ids, account.id] : ids.filter((id) => id !== account.id));
              }} />
            </label>
          ))}
          {error ? <p className="error">{error}</p> : null}
          <button className="btn primary" type="button" disabled={pending} onClick={() => finish(false)}>{pending ? "Salvando…" : "Concluir"}</button>
          <button className="btn ghost" type="button" disabled={pending} onClick={() => finish(true)}>Pular e ir para o início</button>
        </section>
      ) : null}
    </div>
  );

  function updateFixed(index: number, patch: Partial<FixedDraft>) {
    setFixed((items) => items.map((item, i) => i === index ? { ...item, ...patch } : item));
  }
  function advance() {
    if (card < fixed.length - 1) setCard(card + 1);
    else setStep(2);
  }
  function editGoal(index: number, patch: Partial<{ name: string; target: string; monthly: string }>) {
    setGoals((items) => items.map((item, i) => i === index ? { ...item, ...patch } : item));
  }
}
