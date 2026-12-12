import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const DB = "casa_clara_rls";
const adminUrl = process.env.DATABASE_URL || "postgresql:///postgres?host=/var/run/postgresql";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const E = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const H1 = "11111111-1111-4111-8111-111111111111";
const H2 = "22222222-2222-4222-8222-222222222222";
const SHARED = "aaaaaaaa-0000-4000-8000-000000000001";
const PRIVATE = "aaaaaaaa-0000-4000-8000-000000000002";
const TX_SHARED = "aaaaaaaa-0000-4000-8000-000000000011";
const TX_PRIVATE = "aaaaaaaa-0000-4000-8000-000000000012";
const SUPER = "10000000-0000-4000-8000-000000000003";
const RESTAURANTE = "10000000-0000-4000-8000-000000000004";

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function withRole(client, role, uid, fn) {
  await client.query("begin");
  try {
    if (uid) await client.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    await client.query(`set local role ${role}`);
    const value = await fn();
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

async function fails(client, role, uid, sql, params = []) {
  await client.query("begin");
  if (uid) await client.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
  await client.query(`set local role ${role}`);
  let failed = false;
  try {
    await client.query(sql, params);
  } catch {
    failed = true;
  }
  await client.query("rollback");
  assert(failed, `esperava erro: ${sql}`);
}

async function main() {
  const root = new pg.Client({ connectionString: adminUrl });
  await root.connect();
  const name = (await root.query("select current_database() as name")).rows[0].name;
  if (name !== "postgres" && name !== DB) {
    throw new Error(`Conectou em ${name}. Use um Postgres local, nunca o projeto hospedado.`);
  }
  const exists = await root.query("select 1 from pg_database where datname = $1", [DB]);
  if (exists.rowCount === 0) await root.query(`create database ${DB}`);
  await root.end();

  const client = new pg.Client({
    connectionString: adminUrl.replace(/\/postgres(?=\?|$)/, `/${DB}`),
  });
  await client.connect();
  const current = (await client.query("select current_database() as name")).rows[0].name;
  assert(current === DB, `recusando banco ${current}`);

  await client.query("drop schema if exists public cascade");
  await client.query("drop schema if exists app_private cascade");
  await client.query("create schema public");
  await client.query("grant all on schema public to public");

  const stub = path.resolve(import.meta.dirname, "rls-local-stub.sql");
  await client.query(readFileSync(stub, "utf8"));
  const dir = path.resolve(import.meta.dirname, "../supabase/migrations");
  const files = readdirSync(dir).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    await client.query(readFileSync(path.join(dir, file), "utf8"));
  }

  const unlocked = await client.query(`
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity = false
  `);
  assert(unlocked.rows.length === 0, `tabelas sem RLS: ${unlocked.rows.map((r) => r.relname).join(", ")}`);

  await client.query("delete from auth.users where id = any($1::uuid[])", [[A, B, C, D, E]]);
  await client.query(
    `insert into auth.users (id, email) values
      ($1, 'ana@example.com'), ($2, 'bruno@example.com'), ($3, 'casa2@example.com'), ($4, 'dora@example.com'),
      ($5, 'eva@example.com')`,
    [A, B, C, D, E],
  );
  await client.query(`insert into households (id, name, created_by, onboarding_completed_at) values
    ($1, 'Casa Um', $2, now()), ($3, 'Casa Dois', $4, now())`, [H1, A, H2, C]);
  await client.query(`insert into household_members (household_id, user_id, role, display_name, match_names) values
    ($1, $2, 'owner', 'Ana', '{Ana}'),
    ($1, $3, 'member', 'Bruno', '{Bruno}'),
    ($4, $5, 'owner', 'Caio', '{Caio}')`, [H1, A, B, H2, C]);
  await client.query(`insert into accounts (id, household_id, owner_user_id, kind, name, visibility, source) values
    ($1, $3, $4, 'checking', 'Conta conjunta', 'shared', 'import'),
    ($2, $3, $4, 'checking', 'Conta reservada', 'private', 'import')`, [SHARED, PRIVATE, H1, A]);
  await client.query(`insert into transactions
    (id, household_id, account_id, posted_at, amount_cents, direction, description_raw, description_clean, dedupe_key, kind, category_source)
    values
    ($1, $3, $4, '2026-12-01', 1000, 'out', 'PADARIA', 'PADARIA', 'k1', 'spend', 'none'),
    ($2, $3, $5, '2026-12-02', 5000, 'out', 'SEGREDO', 'SEGREDO', 'k2', 'spend', 'none')`,
    [TX_SHARED, TX_PRIVATE, H1, SHARED, PRIVATE]);
  await client.query(`insert into transactions
    (household_id, account_id, posted_at, amount_cents, direction, description_raw, description_clean, dedupe_key, kind)
    select $1, a.id, '2026-12-03', 900, 'out', 'OUTRA CASA', 'OUTRA CASA', 'k3', 'spend'
    from accounts a where false`, [H2]);
  await client.query(`insert into accounts (household_id, owner_user_id, kind, name, visibility)
    values ($1, $2, 'checking', 'Conta da outra casa', 'shared')`, [H2, C]);
  await client.query(`insert into transactions
    (household_id, account_id, posted_at, amount_cents, direction, description_raw, description_clean, dedupe_key, kind)
    select $1, id, '2026-12-03', 900, 'out', 'OUTRA CASA', 'OUTRA CASA', 'k3', 'spend'
    from accounts where household_id = $1`, [H2]);

  const anonTx = await withRole(client, "anon", null, async () => {
    const r = await client.query("select count(*)::int as n from transactions");
    return r.rows[0].n;
  });
  assert(anonTx === 0, "anon leu transações");

  const anonAcc = await withRole(client, "anon", null, async () => {
    const r = await client.query("select count(*)::int as n from accounts");
    return r.rows[0].n;
  });
  assert(anonAcc === 0, "anon leu contas");

  const otherHouse = await withRole(client, "authenticated", C, async () => {
    const tx = await client.query("select count(*)::int as n from transactions where household_id = $1", [H1]);
    const acc = await client.query("select count(*)::int as n from accounts where household_id = $1", [H1]);
    return { tx: tx.rows[0].n, acc: acc.rows[0].n };
  });
  assert(otherHouse.tx === 0 && otherHouse.acc === 0, "outra casa leu dados da casa 1");

  const spouse = await withRole(client, "authenticated", B, async () => {
    const names = await client.query("select name from accounts order by name");
    const secrets = await client.query("select count(*)::int as n from transactions where description_clean = 'SEGREDO'");
    const shared = await client.query("select count(*)::int as n from transactions where description_clean = 'PADARIA'");
    return {
      names: names.rows.map((r) => r.name),
      secrets: secrets.rows[0].n,
      shared: shared.rows[0].n,
    };
  });
  assert(!spouse.names.includes("Conta reservada"), "cônjuge viu conta privada");
  assert(spouse.names.includes("Conta conjunta"), "cônjuge não viu conta compartilhada");
  assert(spouse.secrets === 0, "cônjuge viu lançamento privado");
  assert(spouse.shared === 1, "cônjuge não viu lançamento compartilhado");

  const ownerSees = await withRole(client, "authenticated", A, async () => {
    const r = await client.query("select count(*)::int as n from accounts");
    return r.rows[0].n;
  });
  assert(ownerSees === 2, "dona não viu a própria conta privada");

  await fails(
    client,
    "authenticated",
    B,
    "update transactions set amount_cents = 1 where id = $1",
    [TX_SHARED],
  );

  const edited = await withRole(client, "authenticated", B, async () => {
    const upd = await client.query(
      "update transactions set category_id = $1, category_source = 'user' where id = $2",
      [RESTAURANTE, TX_SHARED],
    );
    const hidden = await client.query(
      "update transactions set category_id = $1 where id = $2",
      [RESTAURANTE, TX_PRIVATE],
    );
    return { shared: upd.rowCount, hidden: hidden.rowCount };
  });
  assert(edited.shared === 1, "cônjuge não corrigiu categoria da conta compartilhada");
  assert(edited.hidden === 0, "cônjuge alterou lançamento privado");

  await fails(
    client,
    "authenticated",
    B,
    `insert into transactions (household_id, account_id, posted_at, amount_cents, direction, description_raw, description_clean, dedupe_key, kind)
     values ($1, $2, '2026-12-04', 10, 'out', 'X', 'X', 'kx', 'spend')`,
    [H1, SHARED],
  );

  const inserted = await withRole(client, "authenticated", A, async () => {
    const r = await client.query(
      `insert into transactions (household_id, account_id, posted_at, amount_cents, direction, description_raw, description_clean, dedupe_key, kind)
       values ($1, $2, '2026-12-04', 10, 'out', 'Y', 'Y', 'ky', 'spend')`,
      [H1, SHARED],
    );
    return r.rowCount;
  });
  assert(inserted === 1, "dona não importou na própria conta");

  const category = await withRole(client, "authenticated", B, async () => {
    const r = await client.query(
      `insert into categories (household_id, name, icon, color, kind, bucket, is_system)
       values ($1, 'Horta', 'cart', '#7D9A6A', 'spend', 'needs', false) returning id`,
      [H1],
    );
    return r.rows[0].id;
  });
  assert(category, "membro não criou categoria da casa");

  await fails(
    client,
    "authenticated",
    C,
    `insert into categories (household_id, name, kind, is_system) values ($1, 'Invasao', 'spend', false)`,
    [H1],
  );

  const seedUntouched = await withRole(client, "authenticated", B, async () => {
    const r = await client.query("update categories set name = 'Hack' where id = $1", [SUPER]);
    return r.rowCount;
  });
  assert(seedUntouched === 0, "alterou categoria de sistema");
  const still = await client.query("select name from categories where id = $1", [SUPER]);
  assert(still.rows[0].name === "Supermercado", "nome da categoria de sistema mudou");

  const open = await withRole(client, "anon", null, async () => {
    const r = await client.query("select registration_open() as open");
    return r.rows[0].open;
  });
  assert(open === false, "cadastro aberto depois do primeiro usuário");

  const token = "convite-ficticio-casa-clara";
  const hash = createHash("sha256").update(token).digest("hex");
  await client.query(
    `insert into invites (household_id, email, token_hash, expires_at)
     values ($1, 'dora@example.com', $2, now() + interval '7 days')`,
    [H1, hash],
  );
  const preview = await withRole(client, "anon", null, async () => {
    const r = await client.query("select household_name, valid from preview_invite($1)", [token]);
    return r.rows[0];
  });
  assert(preview.household_name === "Casa Um" && preview.valid === true, "prévia do convite falhou");
  const unused = await client.query("select used_at from invites where token_hash = $1", [hash]);
  assert(unused.rows[0].used_at == null, "a prévia consumiu o convite");

  const joined = await withRole(client, "authenticated", D, async () => {
    const r = await client.query("select accept_invite($1, $2) as hid", [token, "Dora"]);
    return r.rows[0].hid;
  });
  assert(joined === H1, "aceite do convite falhou");
  const used = await client.query("select used_at from invites where token_hash = $1", [hash]);
  assert(used.rows[0].used_at != null, "convite não foi consumido no aceite");
  await fails(client, "authenticated", D, "select accept_invite($1, $2)", [token, "Dora"]);

  const otherInvite = await withRole(client, "authenticated", C, async () => {
    const r = await client.query("select count(*)::int as n from invites where household_id = $1", [H1]);
    return r.rows[0].n;
  });
  assert(otherInvite === 0, "outra casa leu convites");

  const evaHouse = await withRole(client, "authenticated", E, async () => {
    const created = await client.query("select bootstrap_household($1, $2) as hid", ["Casa da Eva", "Eva"]);
    const names = await client.query("select name from households order by name");
    return { hid: created.rows[0].hid, names: names.rows.map((row) => row.name) };
  });
  assert(evaHouse.hid, "usuário sem casa não criou a casa");
  assert(evaHouse.names.length === 1 && evaHouse.names[0] === "Casa da Eva", "usuário sem casa viu casa alheia");

  await fails(client, "authenticated", E, "select bootstrap_household($1, $2)", ["Segunda casa", "Eva"]);
  await fails(client, "authenticated", A, "select bootstrap_household($1, $2)", ["Outra casa", "Ana"]);

  const caioHouses = await withRole(client, "authenticated", C, async () => {
    const r = await client.query("select name from households");
    return r.rows.map((row) => row.name);
  });
  assert(caioHouses.includes("Casa Dois") && !caioHouses.includes("Casa da Eva") && !caioHouses.includes("Casa Um"), "usuário viu casa alheia");

  const anonBootstrap = await client.query(
    "select has_function_privilege('anon', 'public.bootstrap_household(text, text)', 'execute') as ok",
  );
  assert(anonBootstrap.rows[0].ok === false, "anon ainda executa bootstrap_household");
  const authBootstrap = await client.query(
    "select has_function_privilege('authenticated', 'public.bootstrap_household(text, text)', 'execute') as ok",
  );
  assert(authBootstrap.rows[0].ok === true, "authenticated não executa bootstrap_household");
  const anonPreview = await client.query(
    "select has_function_privilege('anon', 'public.preview_invite(text)', 'execute') as ok",
  );
  assert(anonPreview.rows[0].ok === true, "anon perdeu a prévia do convite");
  await fails(client, "anon", null, "select bootstrap_household($1, $2)", ["Casa anon", "Anon"]);
  await fails(client, "anon", null, "select accept_invite($1, $2)", ["token", "Nome"]);
  await fails(client, "anon", null, "select delete_my_household_if_alone()");

  await client.end();
  console.log(`RLS ok (${files.length} migrations em ${DB}).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
