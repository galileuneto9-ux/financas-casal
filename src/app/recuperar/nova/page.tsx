import { PendingForm } from "@/components/forms";
import { updatePassword } from "@/server/actions";

export const dynamic = "force-dynamic";

export default function NovaSenhaPage() {
  return (
    <main className="app">
      <h1>Nova senha</h1>
      <PendingForm action={updatePassword}>
        <label className="field">Senha nova<input name="password" type="password" minLength={10} required autoComplete="new-password" /></label>
        <button className="btn primary" type="submit">Salvar senha</button>
      </PendingForm>
    </main>
  );
}
