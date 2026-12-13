"use client";

import { useState } from "react";
import { Money } from "@/components/shell";
import { formatDay } from "@/lib/dates";
import type { ImportPreview } from "@/lib/models";
import { confirmStatement, parseStatement } from "@/server/actions";

const KINDS: Record<string, string> = {
  ofx: "OFX",
  nubank_conta_csv: "CSV Nubank conta",
  nubank_card_csv: "CSV Nubank cartão",
  itau_card_csv: "CSV Itaú cartão",
  itau_conta_pdf: "PDF Itaú conta corrente",
};

export function ImportForm({ accounts }: { accounts: { id: string; name: string }[] }) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);

  async function onSubmit(formData: FormData) {
    setPending(true);
    setError("");
    formData.set("accountId", accountId);
    const result = await parseStatement(formData);
    setPending(false);
    if (result.error || !result.preview) {
      setError(result.error ?? "Não li o arquivo.");
      setPreview(null);
      return;
    }
    setPreview(result.preview);
  }

  async function confirm() {
    if (!preview) return;
    setPending(true);
    const result = await confirmStatement(preview.token);
    if (result?.redirectTo) {
      window.location.assign(result.redirectTo);
      return;
    }
    setPending(false);
    if (result?.error) setError(result.error);
  }

  return (
    <div className="stack">
      <form className="card stack" action={onSubmit}>
        <label className="field">Conta
          <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
          </select>
        </label>
        <label className="field">Extrato (OFX, CSV ou PDF da conta Itaú)
          <input name="file" type="file" accept=".ofx,.csv,.pdf,text/csv,application/pdf,application/x-ofx" required />
        </label>
        <button className="btn primary" type="submit" disabled={pending || !accountId}>{pending ? "Lendo…" : "Ver prévia"}</button>
        {error ? <p className="error">{error}</p> : null}
      </form>
      {preview ? (
        <section className="card stack">
          <h2>Prévia · {KINDS[preview.fileKind] ?? preview.fileKind}</h2>
          {preview.holderName ? <p className="faint">Titular no arquivo: {preview.holderName}{preview.branch ? ` · ag ${preview.branch} cc ${preview.accountNumber}` : ""}</p> : null}
          {preview.balanceCents != null ? <p>Saldo em conta no arquivo: <Money cents={preview.balanceCents} className="sm" /></p> : null}
          <p>{preview.counts.fresh} novas · {preview.counts.duplicate} duplicadas · {preview.counts.suspicious} ignoradas</p>
          <div>
            {preview.rows.map((row, index) => (
              <article key={`${row.postedAt}-${index}`} className="tx">
                <span className="faint">{row.status === "new" ? "nova" : row.status === "duplicate" ? "dup" : "fora"}</span>
                <div>
                  <strong>{row.description}</strong>
                  <div className="faint">{formatDay(row.postedAt)} · {row.category}</div>
                </div>
                <Money cents={row.signedCents} className="sm" />
              </article>
            ))}
          </div>
          <button className="btn primary" type="button" disabled={pending || preview.counts.fresh === 0} onClick={confirm}>
            Importar {preview.counts.fresh} lançamentos
          </button>
          <p className="faint">O arquivo não fica guardado. Só entram os lançamentos novos.</p>
        </section>
      ) : null}
    </div>
  );
}
