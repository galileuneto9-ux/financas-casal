import Link from "next/link";

export default function PrivacidadePage() {
  return (
    <main className="app wide-app">
      <h1>Privacidade</h1>
      <p>A Casa Clara guarda as finanças de uma casa para as pessoas que aceitaram participar. A base legal é o consentimento de cada uma, nos termos da Lei 13.709/2018.</p>
      <h2>O que fica salvo</h2>
      <p>E-mail, nome, contas, lançamentos importados, categorias, regras, orçamento e metas. O arquivo do extrato é lido e descartado. Não guardamos senha de banco nem conversa com serviço de inteligência artificial — o app não chama nenhum.</p>
      <h2>Quem vê</h2>
      <p>As duas pessoas da casa veem o que é compartilhado. Conta marcada como privada só aparece para quem é dona dela, inclusive no consolidado. O banco isola isso com regras de linha.</p>
      <h2>Seus direitos</h2>
      <p>Dá para exportar CSV ou JSON e excluir o login com os dados da sua parte. O convite só é consumido quando a pessoa aperta Aceitar.</p>
      <p><Link href="/entrar">Voltar</Link></p>
    </main>
  );
}
