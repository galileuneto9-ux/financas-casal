import { redirect } from "next/navigation";
import { PendingForm } from "@/components/forms";
import { createHouse } from "@/server/actions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ComecarPage() {
  const supabase = await createClient();
  if (!supabase) {
    return (
      <main className="app">
        <h1>Criar sua casa</h1>
        <p>Configure o Supabase antes de criar a casa.</p>
      </main>
    );
  }
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/entrar");
  const member = await supabase.from("household_members").select("household_id").eq("user_id", data.user.id).maybeSingle();
  if (member.data) redirect("/inicio");
  const suggested = String(data.user.user_metadata?.display_name ?? data.user.email?.split("@")[0] ?? "");
  return (
    <main className="app">
      <h1>Criar sua casa</h1>
      <p className="muted">Sua conta já existe. Dê um nome para a casa. Outras casas do app não aparecem aqui.</p>
      <PendingForm action={createHouse}>
        <label className="field">Seu nome<input name="name" required minLength={2} defaultValue={suggested} /></label>
        <label className="field">Nome da casa<input name="house" required minLength={2} placeholder="Casa do norte" /></label>
        <button className="btn primary full" type="submit">Criar a casa</button>
      </PendingForm>
    </main>
  );
}
