import Link from "next/link";
import { Mark } from "@/components/icons";
import { PendingForm } from "@/components/forms";
import { signIn } from "@/server/actions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const params = await searchParams;
  const next = params.next?.startsWith("/") && !params.next.startsWith("//") ? params.next : "";
  const supabase = await createClient();
  return (
    <main className="app">
      <div className="brand" style={{ marginBottom: 18 }}><span className="mark"><Mark /></span><strong>Casa Clara</strong></div>
      <h1>Entrar</h1>
      <p className="muted">Cada pessoa usa o próprio e-mail e uma senha de pelo menos 10 caracteres.</p>
      {!supabase ? <p className="error">Faltam as variáveis do Supabase.</p> : (
        <PendingForm action={signIn}>
          <input type="hidden" name="next" value={next} />
          <label className="field">E-mail<input name="email" type="email" autoComplete="username" required /></label>
          <label className="field">Senha<input name="password" type="password" autoComplete="current-password" required minLength={10} /></label>
          <button className="btn primary full" type="submit">Entrar</button>
        </PendingForm>
      )}
      <p><Link href="/recuperar">Esqueci a senha</Link></p>
      <p className="faint">O primeiro acesso chega por e-mail. Depois de definir a senha, você cria a sua casa.</p>
    </main>
  );
}
