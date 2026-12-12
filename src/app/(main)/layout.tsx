import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { requireReady } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const current = await requireReady();
  if (current.kind === "setup") {
    return (
      <main className="app">
        <h1>Casa Clara</h1>
        <p>Faltam as variáveis do Supabase. O README lista o que configurar. Nada de segredo vai no navegador além da URL e da chave anônima.</p>
      </main>
    );
  }
  const path = (await headers()).get("x-casa-path") ?? "";
  if (!current.session.onboarded && path !== "/onboarding") redirect("/onboarding");
  return <Shell name={current.session.displayName}>{children}</Shell>;
}
