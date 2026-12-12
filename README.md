# Casa Clara

Finanças do casal, num lugar só. Fase 1: cada pessoa entra com o próprio login, importa extrato, categoriza por regras que aprendem com a correção e vê o plano do mês. Sem serviço de inteligência artificial e sem chamada paga.

O nome e a paleta são provisórios.

## Paletas

Implementada a **paleta A, argila e sálvia**: fundo marrom-escuro quente, acento terracota, apoio sálvia, títulos em Fraunces. A **paleta B, noite índigo e linho** (fundo `#161821`, acento `#d7c4a3`, apoio `#8aa0c8`) fica de reserva até o Galileu escolher.

A interface segue a estrutura pedida (saldo, fluxo, gastos, donut, lançamentos, assinaturas) com identidade própria.

## Variáveis de ambiente

Copie `.env.example` para `.env.local`.

| Variável | Onde | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | navegador e servidor | URL do projeto |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | navegador e servidor | chave anônima; o RLS é quem protege |
| `SUPABASE_SERVICE_ROLE_KEY` | só servidor | criar convite, apagar login, assinar a prévia da importação |
| `NEXT_PUBLIC_APP_URL` | opcional | links de convite e de senha. Sem ela, usa o host do pedido |
| `SEED_ENABLED` | só fora de produção | liga `npm run seed` com dados fictícios |

Não existe chave de IA. Não coloque a service role em variável `NEXT_PUBLIC_`.

No painel do Supabase: Auth com e-mail, senha mínima de 10, cadastro público desligado (o app cria o primeiro usuário e os convites com a service role), URL do site e `.../auth/callback` nas URLs de redirecionamento.

## Migrations

Rode nesta ordem no SQL editor. Não aplique o seed de pessoas em produção.

1. `supabase/migrations/20261212120000_schema.sql`
2. `supabase/migrations/20261212120100_rls.sql`
3. `supabase/migrations/20261212120200_seed.sql` — instituições, categorias e regras. Sem dado pessoal.

## Rodar

```bash
npm install
npm run dev
```

Testes:

```bash
npm test
npm run test:rls
```

`test:rls` usa um Postgres local e só aceita o banco `casa_clara_rls`. O stub de `auth.users` e o `pgcrypto` no schema `extensions` ficam em `scripts/rls-local-stub.sql`, fora das migrations. Na primeira vez:

```bash
sudo -u postgres createuser -s "$USER" || true
```

O script cria o banco, aplica as migrations e confere: anônimo não lê, outra casa não lê, cônjuge não vê conta privada, cônjuge corrige categoria da conta compartilhada e não altera valor, categoria de sistema não se edita, convite só é consumido no aceite.

## O que a fase 1 faz

- Casa com duas pessoas, convite e senha própria.
- Conta compartilhada ou privada.
- Importação OFX, CSV Nubank (conta e fatura), CSV Itaú fatura e PDF da conta corrente Itaú. Dedupe entre formatos e desfazer importação. O arquivo não fica salvo.
- Regras por estabelecimento, com prioridade (Mercado Livre antes de supermercado). Corrigir um lançamento oferece criar regra e reaplicar.
- Início, donut, lançamentos, assinaturas, plano 50/30/20 editável, alertas de 80% e 100%, exportar CSV/JSON, PWA.
- Fonte de dados `import | pluggy | fake`. Pluggy existe na interface e responde que a fase 2 ainda não chegou. Não há chamada de rede.

## Fora desta entrega

- Open Finance / Pluggy de verdade, webhook e aviso de autorização.
- Notificação push e PDF que não seja o extrato de conta corrente do Itaú.
- Deploy e o teste da versão publicada com duas contas reais.
- Aplicar as migrations no projeto Supabase do Galileu.
- Escolha final de nome e paleta.

Dinheiro fica em centavos inteiros. Fuso `America/Sao_Paulo`. Textos em pt-BR.
