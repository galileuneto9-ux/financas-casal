import Link from "next/link";
import { PendingForm } from "@/components/forms";
import { acceptInvite } from "@/server/actions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ConvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  if (!supabase) return <main className="app"><h1>Configure o Supabase</h1></main>;
  const preview = await supabase.rpc("preview_invite", { raw_token: token });
  const row = Array.isArray(preview.data) ? preview.data[0] : preview.data;
  if (!row?.valid) {
    return (
      <main className="app">
        <h1>Convite indisponível</h1>
        <p>Ele pode ter vencido ou já ter sido aceito. Abrir o link não gasta o convite; só o botão Aceitar consome.</p>
        <Link href="/entrar">Entrar</Link>
      </main>
    );
  }
  return (
    <main className="app">
      <h1>Entrar na {row.household_name}</h1>
      <p className="muted">Convite para {row.email}. Crie sua senha — ela não é a da outra pessoa.</p>
      <PendingForm action={acceptInvite}>
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="email" value={row.email} />
        <label className="field">Seu nome<input name="name" required minLength={2} /></label>
        <label className="field">Senha<input name="password" type="password" autoComplete="new-password" required minLength={10} /></label>
        <button className="btn primary full" type="submit">Aceitar</button>
      </PendingForm>
    </main>
  );
}
