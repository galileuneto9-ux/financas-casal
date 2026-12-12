import Link from "next/link";

export const dynamic = "force-dynamic";

export default function ComecarPage() {
  return (
    <main className="app">
      <h1>Falta a casa</h1>
      <p>Seu login existe, mas ainda não está numa casa. Se você é a primeira pessoa, crie a casa. Se recebeu um convite, abra o link de novo.</p>
      <p><Link className="btn primary" href="/cadastro">Criar a casa</Link></p>
      <p><Link href="/entrar">Voltar</Link></p>
    </main>
  );
}
