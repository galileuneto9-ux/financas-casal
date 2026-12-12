-- Só para `npm run test:rls` num Postgres local.
-- Não faz parte de supabase/migrations: no Supabase hospedado o schema auth
-- já existe e o papel da migration não pode criar tabela lá.
-- pgcrypto fica no schema extensions, como no projeto hospedado.

create schema if not exists extensions;
drop extension if exists pgcrypto;
create extension pgcrypto with schema extensions;

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text unique
);

create or replace function auth.uid() returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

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
