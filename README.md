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

No painel do Supabase (Authentication → URL Configuration):

- **Site URL:** a origem do app, por exemplo `https://seu-app.vercel.app` (ou `http://localhost:3000` no desenvolvimento). Tem de ser o mesmo valor de `NEXT_PUBLIC_APP_URL`.
- **Redirect URLs**, incluir as duas:
  - `https://seu-app.vercel.app/definir-senha`
  - `https://seu-app.vercel.app/auth/callback`
  - e, se for testar localmente, `http://localhost:3000/definir-senha` e `http://localhost:3000/auth/callback`

Cadastro público desligado. Senha mínima de 10. Usuários nascem pela Admin API (`inviteUserByEmail` ou `createUser`) ou pelo convite. O link de convite e o de “esqueci a senha” usam `redirectTo` = `NEXT_PUBLIC_APP_URL/definir-senha`. A página aceita o fragmento padrão `#access_token&refresh_token` (`setSession`, que grava o cookie), `?code=` (PKCE) ou `?token_hash=&type=invite|recovery` (`verifyOtp`). Sem casa, segue para `/comecar`. Com casa, para `/inicio`.

## Migrations

Rode nesta ordem no SQL editor. Não aplique o seed de pessoas em produção.

1. `supabase/migrations/20261212120000_schema.sql`
2. `supabase/migrations/20261212120100_rls.sql`
3. `supabase/migrations/20261212120200_seed.sql` — instituições, categorias e regras. Sem dado pessoal.
4. `supabase/migrations/20261212130000_bootstrap_own_house.sql` — quem já tem login e ainda não é membro cria a própria casa. Não cria uma segunda. `create or replace`, idempotente.
5. `supabase/migrations/20261212140000_revoke_anon_execute.sql` — tira `execute` de `anon` nas funções que só o usuário logado deve chamar. Idempotente.
6. `supabase/migrations/20261213150000_seed_rules_refine.sql` — categoria “Empréstimo recebido”, regras de comerciantes e o ajuste de `DAS`/`MAX`/`99`. `on conflict`, idempotente. O seed de `20261212120200` não é reescrito.
7. `supabase/migrations/20261213160000_max_streaming_context.sql` — `MAX` só vale como streaming (início do título, `MAX.COM`, `HBO MAX`, `MAX STREAMING`). Prefixo truncado de supermercado (`SUPERMERC`, `SUPERMERCA`, `ATACAD`) ganha. Idempotente.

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
