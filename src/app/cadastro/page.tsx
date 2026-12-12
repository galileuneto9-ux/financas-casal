import Link from "next/link";
import { redirect } from "next/navigation";
import { PendingForm } from "@/components/forms";
import { registerFirst } from "@/server/actions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CadastroPage() {
  const supabase = await createClient();
  if (!supabase) return <main className="app"><h1>Configure o Supabase</h1></main>;
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect("/comecar");
  const opened = await supabase.rpc("registration_open");
  if (!opened.data) redirect("/entrar");
  return (
    <main className="app">
      <h1>Criar a casa</h1>
      <p className="muted">Só a primeira pessoa se cadastra por aqui. A outra entra pelo convite, com senha própria.</p>
      <PendingForm action={registerFirst}>
        <label className="field">Seu nome<input name="name" required minLength={2} /></label>
        <label className="field">Nome da casa<input name="house" required minLength={2} placeholder="Casa do norte" /></label>
        <label className="field">E-mail<input name="email" type="email" autoComplete="username" required /></label>
        <label className="field">Senha<input name="password" type="password" autoComplete="new-password" required minLength={10} /></label>
        <button className="btn primary full" type="submit">Criar conta</button>
      </PendingForm>
      <p><Link href="/entrar">Já tenho conta</Link></p>
    </main>
  );
}
