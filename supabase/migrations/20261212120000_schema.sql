-- Casa Clara, Fase 1. Tabelas. Rode no SQL editor do Supabase, nesta ordem.
-- Não guarda arquivo importado, senha nem credencial de banco.

create extension if not exists pgcrypto;

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text unique
);

do $$
begin
  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth' and p.proname = 'uid'
  ) then
    create function auth.uid() returns uuid
    language sql
    stable
    as $fn$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $fn$;
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;

create schema if not exists app_private;
revoke all on schema app_private from public;

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  created_by uuid references auth.users (id) on delete set null,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  display_name text not null check (char_length(trim(display_name)) >= 2),
  match_names text[] not null default '{}',
  match_documents text[] not null default '{}',
  income_cents bigint check (income_cents is null or income_cents >= 0),
  primary key (household_id, user_id)
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  check (position('@' in email) > 1)
);

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  institution_id uuid references public.institutions (id),
  kind text not null check (kind in ('checking', 'savings', 'credit_card')),
  name text not null,
  last4 text check (last4 is null or char_length(last4) <= 4),
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  source text not null default 'import' check (source in ('import', 'pluggy')),
  external_id text,
  balance_cents bigint,
  balance_at date,
  closing_day int check (closing_day is null or closing_day between 1 and 31),
  due_day int check (due_day is null or due_day between 1 and 31),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('pluggy')),
  item_id text,
  status text not null default 'pending',
  consent_expires_at timestamptz,
  last_sync_at timestamptz,
  credentials_ref text,
  created_at timestamptz not null default now()
);

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  uploaded_by uuid references auth.users (id) on delete set null,
  file_sha256 text not null,
  file_kind text not null check (file_kind in ('ofx', 'nubank_conta_csv', 'nubank_card_csv', 'itau_card_csv', 'itau_conta_pdf')),
  rows_total int not null default 0,
  rows_new int not null default 0,
  rows_dup int not null default 0,
  status text not null default 'confirmed' check (status in ('confirmed', 'undone')),
  created_at timestamptz not null default now()
);

create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  name text not null,
  aliases text[] not null default '{}',
  default_category_id uuid
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  name text not null,
  icon text not null default 'circle',
  color text not null default '#8A8178',
  parent_id uuid references public.categories (id) on delete set null,
  kind text not null check (kind in ('spend', 'income', 'neutral')),
  bucket text check (bucket is null or bucket in ('needs', 'wants', 'savings')),
  is_system boolean not null default false
);

alter table public.merchants
  add constraint merchants_category_fk
  foreign key (default_category_id) references public.categories (id) on delete set null;

create table public.category_settings (
  household_id uuid not null references public.households (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  name text,
  bucket text check (bucket is null or bucket in ('needs', 'wants', 'savings')),
  color text,
  icon text,
  primary key (household_id, category_id)
);

create table public.category_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  match_type text not null check (match_type in ('contains', 'starts_with', 'exact', 'regex', 'word')),
  pattern text not null check (char_length(pattern) between 1 and 80),
  match_field text not null default 'description' check (match_field in ('description', 'merchant')),
  category_id uuid not null references public.categories (id),
  merchant_id uuid references public.merchants (id) on delete set null,
  set_kind text check (set_kind is null or set_kind in ('spend', 'income', 'transfer', 'card_payment', 'refund', 'fee', 'investment')),
  priority int not null default 100,
  created_from text not null default 'manual' check (created_from in ('seed', 'user_correction', 'manual')),
  created_by uuid references auth.users (id) on delete set null,
  hits int not null default 0,
  active boolean not null default true
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  posted_at date not null,
  amount_cents bigint not null check (amount_cents >= 0),
  direction text not null check (direction in ('in', 'out')),
  description_raw text not null,
  description_clean text not null default '',
  merchant_id uuid references public.merchants (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  category_source text not null default 'none' check (category_source in ('rule', 'default', 'user', 'none')),
  rule_id uuid references public.category_rules (id) on delete set null,
  status text not null default 'posted' check (status in ('posted', 'pending')),
  external_id text,
  dedupe_key text not null,
  installment_no int,
  installment_total int,
  kind text not null check (kind in ('spend', 'income', 'transfer', 'card_payment', 'refund', 'fee', 'investment')),
  excluded boolean not null default false,
  import_id uuid references public.imports (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (account_id, dedupe_key)
);

create unique index transactions_external_uidx
  on public.transactions (account_id, external_id)
  where external_id is not null;

create index transactions_household_posted_idx
  on public.transactions (household_id, posted_at desc);

create table public.transaction_splits (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  category_id uuid not null references public.categories (id),
  amount_cents bigint not null check (amount_cents > 0)
);

create table public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_user_id uuid references auth.users (id) on delete set null,
  name text not null,
  category_id uuid references public.categories (id) on delete set null,
  amount_cents bigint not null check (amount_cents >= 0),
  due_day int not null check (due_day between 1 and 31),
  source text not null default 'onboarding' check (source in ('onboarding', 'detected')),
  active boolean not null default true
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  month date not null,
  category_id uuid not null references public.categories (id) on delete cascade,
  limit_cents bigint not null check (limit_cents >= 0),
  unique (household_id, month, category_id)
);

create table public.plan_settings (
  household_id uuid not null references public.households (id) on delete cascade,
  month date not null,
  income_cents bigint check (income_cents is null or income_cents >= 0),
  needs_pct int not null default 50,
  wants_pct int not null default 30,
  savings_pct int not null default 20,
  primary key (household_id, month),
  check (needs_pct >= 0 and wants_pct >= 0 and savings_pct >= 0),
  check (needs_pct + wants_pct + savings_pct = 100)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null,
  target_cents bigint not null check (target_cents >= 0),
  target_date date,
  monthly_cents bigint check (monthly_cents is null or monthly_cents >= 0)
);

create table public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  merchant_key text not null,
  category_id uuid references public.categories (id) on delete set null,
  avg_cents bigint not null default 0,
  period text not null default 'monthly',
  last_seen date,
  day_of_month int,
  confirm boolean not null default false,
  price_up boolean not null default false,
  status text not null default 'active' check (status in ('active', 'cancelled', 'ignored')),
  unique (household_id, merchant_key)
);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  type text not null,
  dedupe_key text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (household_id, dedupe_key)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  action text not null,
  entity text not null,
  entity_id uuid,
  at timestamptz not null default now()
);

create index alerts_household_idx on public.alerts (household_id, created_at desc);
create index accounts_household_idx on public.accounts (household_id);
