import { headers } from "next/headers";
import { PendingForm } from "@/components/forms";
import { requestReset } from "@/server/actions";

export const dynamic = "force-dynamic";

export default async function RecuperarPage() {
  const headerList = await headers();
  const host = headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  return (
    <main className="app">
      <h1>Recuperar senha</h1>
      <p className="muted">Enviamos um link de uso único. A senha nova também precisa ter 10 caracteres ou mais.</p>
      <PendingForm action={requestReset}>
        <input type="hidden" name="origin" value={host ? `${proto}://${host}` : ""} />
        <label className="field">E-mail<input name="email" type="email" required /></label>
        <button className="btn primary" type="submit">Enviar link</button>
      </PendingForm>
    </main>
  );
}
