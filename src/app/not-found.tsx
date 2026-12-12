import Link from "next/link";

export default function NotFound() {
  return (
    <main className="app">
      <h1>Não achei essa página</h1>
      <Link className="btn primary" href="/inicio">Voltar ao início</Link>
    </main>
  );
}
