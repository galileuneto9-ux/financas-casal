import { PendingForm } from "@/components/forms";
import { Top } from "@/components/shell";
import { deleteMyAccount } from "@/server/actions";

export const dynamic = "force-dynamic";

export default function ExcluirPage() {
  return (
    <>
      <Top title="Excluir conta" eyebrow="Sem volta" />
      <PendingForm action={deleteMyAccount}>
        <section className="card stack">
          <p>Apaga seu login, suas contas e os lançamentos delas. Se você for a única pessoa da casa, a casa inteira sai junto. Exporte antes se quiser uma cópia.</p>
          <label className="field">Digite EXCLUIR
            <input name="confirm" autoComplete="off" />
          </label>
          <button className="btn danger" type="submit">Excluir meus dados e minha conta</button>
        </section>
      </PendingForm>
    </>
  );
}
