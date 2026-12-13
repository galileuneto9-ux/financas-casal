import Link from "next/link";
import { Top } from "@/components/shell";
import { TxEditor } from "@/components/tx-editor";
import { toCard } from "@/lib/cards";
import { currentMonth, formatMonthLabel, shiftMonth } from "@/lib/dates";
import { loadBundle } from "@/server/load";
import { requireOnboarded } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function TransacoesPage({ searchParams }: { searchParams: Promise<{ mes?: string; v?: string; conta?: string; categoria?: string; q?: string; sem?: string }> }) {
  const current = await requireOnboarded();
  if (current.kind !== "ready") return null;
  const params = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(params.mes ?? "") ? params.mes! : currentMonth();
  const scope = params.v === "eu" || params.v === "parceiro" ? params.v : "casa";
  const bundle = await loadBundle(current.supabase, current.session, month);
  const me = current.session.userId;
  const partner = current.session.members.find((member) => member.userId !== me);
  let accounts = bundle.accounts.filter((account) => {
    if (scope === "eu") return account.ownerUserId === me;
    if (scope === "parceiro") return partner ? account.ownerUserId === partner.userId : false;
    return true;
  });
  if (params.conta) accounts = accounts.filter((account) => account.id === params.conta);
  const ids = new Set(accounts.map((account) => account.id));
  const q = (params.q ?? "").trim().toLowerCase();
  const items = bundle.transactions.filter((tx) => {
    if (!ids.has(tx.accountId) || !tx.postedAt.startsWith(month)) return false;
    if (params.categoria && tx.categoryId !== params.categoria) return false;
    if (params.sem === "1" && tx.categorySource !== "none") return false;
    if (q && !`${tx.descriptionRaw} ${tx.descriptionClean}`.toLowerCase().includes(q)) return false;
    return true;
  });

  return (
    <>
      <Top title="Lançamentos" eyebrow={formatMonthLabel(month)} />
      <form className="card stack" style={{ marginBottom: 12 }} action="/transacoes">
        <input type="hidden" name="mes" value={month} />
        <input type="hidden" name="v" value={scope} />
        <label className="field">Busca
          <input name="q" defaultValue={params.q ?? ""} placeholder="Mercado, pix, salário…" />
        </label>
        <label className="field">Conta
          <select name="conta" defaultValue={params.conta ?? ""}>
            <option value="">Todas</option>
            {bundle.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
          </select>
        </label>
        <label className="field">Categoria
          <select name="categoria" defaultValue={params.categoria ?? ""}>
            <option value="">Todas</option>
            {bundle.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="row"><input type="checkbox" name="sem" value="1" defaultChecked={params.sem === "1"} /> Só sem categoria</label>
        <button className="btn primary" type="submit">Filtrar</button>
      </form>
      <div className="row" style={{ marginBottom: 8 }}>
        <Link href={`/transacoes?mes=${shiftMonth(month, -1)}&v=${scope}`}>Mês anterior</Link>
        <Link href={`/transacoes?mes=${shiftMonth(month, 1)}&v=${scope}`}>Próximo</Link>
      </div>
      <TxEditor
        items={items.map((tx) => toCard(tx, bundle.accounts, bundle.categories))}
        categories={bundle.categories.map((category) => ({ id: category.id, name: category.name }))}
      />
    </>
  );
}
