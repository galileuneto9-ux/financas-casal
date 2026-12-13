import { redirect } from "next/navigation";
import { Mark } from "@/components/icons";
import { gate } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const current = await gate();
  if (current.kind === "ready") redirect(current.session.onboarded ? "/inicio" : "/onboarding");
  if (current.kind === "nohouse") redirect("/comecar");
  if (current.kind === "guest") redirect("/entrar");
  return (
    <main className="app">
      <div className="brand"><span className="mark"><Mark /></span><strong>Casa Clara</strong></div>
      <h1>Finanças do casal, num lugar só.</h1>
      <p className="muted">Configure o Supabase para abrir a casa. As variáveis estão no README.</p>
    </main>
  );
}
