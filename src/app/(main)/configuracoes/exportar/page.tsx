import { Top } from "@/components/shell";

export const dynamic = "force-dynamic";

export default function ExportarPage() {
  return (
    <>
      <Top title="Exportar" eyebrow="Sua cópia" />
      <section className="card stack">
        <p>O plano gratuito do banco não faz backup automático. Baixe os dados visíveis para você. Conta privada da outra pessoa não entra.</p>
        <a className="btn primary" href="/api/export?format=csv">Baixar CSV do mês visível</a>
        <a className="btn" href="/api/export?format=json">Baixar JSON completo</a>
      </section>
    </>
  );
}
