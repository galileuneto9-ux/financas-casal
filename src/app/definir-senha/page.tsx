import Link from "next/link";
import { PendingForm } from "@/components/forms";
import { ClaimLink } from "@/app/definir-senha/claim-link";
import { setPasswordFromLink } from "@/server/actions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DefinirSenhaPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; token_hash?: string; type?: string; error_description?: string }>;
}) {
  const params = await searchParams;
  if (params.error_description) {
    return (
      <main className="app">
        <h1>Link inválido</h1>
        <p className="error">{params.error_description}</p>
        <p><Link href="/recuperar">Pedir outro link</Link></p>
      </main>
    );
  }
  if (params.code || params.token_hash) {
    return <ClaimLink code={params.code} tokenHash={params.token_hash} type={params.type} />;
  }
  const supabase = await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) {
    return (
      <main className="app">
        <h1>Definir senha</h1>
        <p>Abra o link do e-mail para criar a senha. Ele vale uma vez.</p>
        <p><Link href="/recuperar">Pedir outro link</Link></p>
      </main>
    );
  }
  return (
    <main className="app">
      <h1>Definir senha</h1>
      <p className="muted">Escolha uma senha de pelo menos 10 caracteres. Depois você entra na sua casa.</p>
      <PendingForm action={setPasswordFromLink}>
        <label className="field">Nova senha
          <input name="password" type="password" autoComplete="new-password" required minLength={10} />
        </label>
        <button className="btn primary full" type="submit">Salvar senha</button>
      </PendingForm>
    </main>
  );
}
