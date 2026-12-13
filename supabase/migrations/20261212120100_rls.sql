-- Funções, RLS e permissões. Conta privada some para o outro cônjuge.
-- Regras de catálogo (household_id null) são só leitura.

create or replace function app_private.is_member(hid uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members m
    where m.household_id = hid
      and m.user_id = auth.uid()
  );
$$;

create or replace function app_private.can_read_account(aid uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.accounts a
    where a.id = aid
      and app_private.is_member(a.household_id)
      and (a.visibility = 'shared' or a.owner_user_id = auth.uid())
  );
$$;

create or replace function app_private.owns_account(aid uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.accounts a
    where a.id = aid
      and a.owner_user_id = auth.uid()
  );
$$;

create or replace function app_private.guard_transaction_update() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  select a.owner_user_id into owner from public.accounts a where a.id = old.account_id;
  if owner = auth.uid() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.household_id is distinct from old.household_id
     or new.account_id is distinct from old.account_id
     or new.posted_at is distinct from old.posted_at
     or new.amount_cents is distinct from old.amount_cents
     or new.direction is distinct from old.direction
     or new.description_raw is distinct from old.description_raw
     or new.status is distinct from old.status
     or new.external_id is distinct from old.external_id
     or new.dedupe_key is distinct from old.dedupe_key
     or new.installment_no is distinct from old.installment_no
     or new.installment_total is distinct from old.installment_total
     or new.import_id is distinct from old.import_id
     or new.created_at is distinct from old.created_at
  then
    raise exception 'somente o dono da conta altera os dados do lançamento';
  end if;
  return new;
end;
$$;

create trigger transactions_guard_update
  before update on public.transactions
  for each row execute function app_private.guard_transaction_update();

create or replace function public.registration_open() returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (select 1 from public.household_members);
$$;

create or replace function public.bootstrap_household(household_name text, display_name text) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  hid uuid;
begin
  if uid is null then
    raise exception 'auth necessaria';
  end if;
  perform pg_advisory_xact_lock(hashtext('casa-clara-bootstrap'));
  if exists (select 1 from public.household_members) then
    raise exception 'cadastro apenas por convite';
  end if;
  if household_name is null or char_length(trim(household_name)) < 2 then
    raise exception 'informe o nome da casa';
  end if;
  if display_name is null or char_length(trim(display_name)) < 2 then
    raise exception 'informe seu nome';
  end if;
  insert into public.households (name, created_by)
  values (trim(household_name), uid)
  returning id into hid;
  insert into public.household_members (household_id, user_id, role, display_name, match_names)
  values (hid, uid, 'owner', trim(display_name), array[trim(display_name)]);
  return hid;
end;
$$;

create or replace function public.preview_invite(raw_token text)
returns table (household_name text, email text, expires_at timestamptz, valid boolean)
language sql
stable
security definer
set search_path = public
as $$
  select h.name, i.email, i.expires_at, (i.used_at is null and i.expires_at > now())
  from public.invites i
  join public.households h on h.id = i.household_id
  where i.token_hash = encode(extensions.digest(raw_token, 'sha256'), 'hex')
  limit 1;
$$;

create or replace function public.accept_invite(raw_token text, display_name text) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.invites%rowtype;
  uid uuid := auth.uid();
  em text;
begin
  if uid is null then
    raise exception 'auth necessaria';
  end if;
  if display_name is null or char_length(trim(display_name)) < 2 then
    raise exception 'informe seu nome';
  end if;
  select * into inv
  from public.invites
  where token_hash = encode(extensions.digest(raw_token, 'sha256'), 'hex')
  for update;
  if not found then
    raise exception 'convite invalido';
  end if;
  if inv.used_at is not null or inv.expires_at <= now() then
    raise exception 'convite expirado ou ja usado';
  end if;
  select u.email into em from auth.users u where u.id = uid;
  if em is null or lower(em) <> lower(inv.email) then
    raise exception 'entre com o e-mail do convite';
  end if;
  if exists (
    select 1 from public.household_members m
    where m.user_id = uid and m.household_id <> inv.household_id
  ) then
    raise exception 'esta conta ja participa de outra casa';
  end if;
  insert into public.household_members (household_id, user_id, role, display_name, match_names)
  values (inv.household_id, uid, 'member', trim(display_name), array[trim(display_name)])
  on conflict (household_id, user_id) do update
    set display_name = excluded.display_name;
  update public.invites set used_at = now() where id = inv.id;
  return inv.household_id;
end;
$$;

create or replace function public.delete_my_household_if_alone() returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  hid uuid;
  n int;
begin
  if uid is null then
    raise exception 'auth necessaria';
  end if;
  select m.household_id into hid
  from public.household_members m
  where m.user_id = uid
  limit 1;
  if hid is null then
    return false;
  end if;
  select count(*) into n from public.household_members m where m.household_id = hid;
  if n = 1 then
    delete from public.households where id = hid;
    return true;
  end if;
  return false;
end;
$$;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.invites enable row level security;
alter table public.institutions enable row level security;
alter table public.accounts enable row level security;
alter table public.connections enable row level security;
alter table public.imports enable row level security;
alter table public.merchants enable row level security;
alter table public.categories enable row level security;
alter table public.category_settings enable row level security;
alter table public.category_rules enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_splits enable row level security;
alter table public.fixed_expenses enable row level security;
alter table public.budgets enable row level security;
alter table public.plan_settings enable row level security;
alter table public.goals enable row level security;
alter table public.recurring_items enable row level security;
alter table public.alerts enable row level security;
alter table public.audit_log enable row level security;

alter table public.households force row level security;
alter table public.household_members force row level security;
alter table public.invites force row level security;
alter table public.institutions force row level security;
alter table public.accounts force row level security;
alter table public.connections force row level security;
alter table public.imports force row level security;
alter table public.merchants force row level security;
alter table public.categories force row level security;
alter table public.category_settings force row level security;
alter table public.category_rules force row level security;
alter table public.transactions force row level security;
alter table public.transaction_splits force row level security;
alter table public.fixed_expenses force row level security;
alter table public.budgets force row level security;
alter table public.plan_settings force row level security;
alter table public.goals force row level security;
alter table public.recurring_items force row level security;
alter table public.alerts force row level security;
alter table public.audit_log force row level security;

create policy households_select on public.households
  for select to authenticated
  using (app_private.is_member(id));
create policy households_update on public.households
  for update to authenticated
  using (app_private.is_member(id))
  with check (app_private.is_member(id));

create policy members_select on public.household_members
  for select to authenticated
  using (app_private.is_member(household_id));
create policy members_update on public.household_members
  for update to authenticated
  using (app_private.is_member(household_id))
  with check (app_private.is_member(household_id));
create policy members_delete on public.household_members
  for delete to authenticated
  using (user_id = auth.uid());

create policy invites_select on public.invites
  for select to authenticated
  using (app_private.is_member(household_id));
create policy invites_insert on public.invites
  for insert to authenticated
  with check (app_private.is_member(household_id) and used_at is null);
create policy invites_delete on public.invites
  for delete to authenticated
  using (app_private.is_member(household_id) and used_at is null);

create policy institutions_select on public.institutions
  for select to authenticated
  using (true);

create policy accounts_select on public.accounts
  for select to authenticated
  using (
    app_private.is_member(household_id)
    and (visibility = 'shared' or owner_user_id = auth.uid())
  );
create policy accounts_insert on public.accounts
  for insert to authenticated
  with check (app_private.is_member(household_id) and owner_user_id = auth.uid());
create policy accounts_update on public.accounts
  for update to authenticated
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid() and app_private.is_member(household_id));
create policy accounts_delete on public.accounts
  for delete to authenticated
  using (owner_user_id = auth.uid());

create policy connections_all on public.connections
  for all to authenticated
  using (owner_user_id = auth.uid() and app_private.is_member(household_id))
  with check (owner_user_id = auth.uid() and app_private.is_member(household_id));

create policy imports_select on public.imports
  for select to authenticated
  using (app_private.can_read_account(account_id));
create policy imports_insert on public.imports
  for insert to authenticated
  with check (app_private.owns_account(account_id) and app_private.is_member(household_id));
create policy imports_update on public.imports
  for update to authenticated
  using (app_private.owns_account(account_id))
  with check (app_private.owns_account(account_id));
create policy imports_delete on public.imports
  for delete to authenticated
  using (app_private.owns_account(account_id));

create policy merchants_select on public.merchants
  for select to authenticated
  using (household_id is null or app_private.is_member(household_id));
create policy merchants_write on public.merchants
  for all to authenticated
  using (household_id is not null and app_private.is_member(household_id))
  with check (household_id is not null and app_private.is_member(household_id));

create policy categories_select on public.categories
  for select to authenticated
  using (household_id is null or app_private.is_member(household_id));
create policy categories_insert on public.categories
  for insert to authenticated
  with check (household_id is not null and app_private.is_member(household_id) and is_system = false);
create policy categories_update on public.categories
  for update to authenticated
  using (household_id is not null and app_private.is_member(household_id) and is_system = false)
  with check (household_id is not null and app_private.is_member(household_id) and is_system = false);
create policy categories_delete on public.categories
  for delete to authenticated
  using (household_id is not null and app_private.is_member(household_id) and is_system = false);

create policy category_settings_all on public.category_settings
  for all to authenticated
  using (app_private.is_member(household_id))
  with check (app_private.is_member(household_id));

create policy rules_select on public.category_rules
  for select to authenticated
  using (household_id is null or app_private.is_member(household_id));
create policy rules_insert on public.category_rules
  for insert to authenticated
  with check (household_id is not null and app_private.is_member(household_id));
create policy rules_update on public.category_rules
  for update to authenticated
  using (household_id is not null and app_private.is_member(household_id))
  with check (household_id is not null and app_private.is_member(household_id));
create policy rules_delete on public.category_rules
  for delete to authenticated
  using (household_id is not null and app_private.is_member(household_id));

create policy tx_select on public.transactions
  for select to authenticated
  using (app_private.can_read_account(account_id));
create policy tx_insert on public.transactions
  for insert to authenticated
  with check (app_private.owns_account(account_id) and app_private.is_member(household_id));
create policy tx_update on public.transactions
  for update to authenticated
  using (app_private.can_read_account(account_id))
  with check (app_private.can_read_account(account_id));
create policy tx_delete on public.transactions
  for delete to authenticated
  using (app_private.owns_account(account_id));

create policy splits_select on public.transaction_splits
  for select to authenticated
  using (
    exists (
      select 1 from public.transactions t
      where t.id = transaction_id
        and app_private.can_read_account(t.account_id)
    )
  );
create policy splits_write on public.transaction_splits
  for all to authenticated
  using (
    exists (
      select 1 from public.transactions t
      where t.id = transaction_id
        and app_private.can_read_account(t.account_id)
    )
  )
  with check (
    app_private.is_member(household_id)
    and exists (
      select 1 from public.transactions t
      where t.id = transaction_id
        and app_private.can_read_account(t.account_id)
    )
  );

create policy fixed_all on public.fixed_expenses
  for all to authenticated
  using (app_private.is_member(household_id))
  with check (app_private.is_member(household_id));
create policy budgets_all on public.budgets
  for all to authenticated
  using (app_private.is_member(household_id))
  with check (app_private.is_member(household_id));
create policy plan_all on public.plan_settings
  for all to authenticated
  using (app_private.is_member(household_id))
  with check (app_private.is_member(household_id));
create policy goals_all on public.goals
  for all to authenticated
  using (app_private.is_member(household_id))
  with check (app_private.is_member(household_id));
create policy recurring_all on public.recurring_items
  for all to authenticated
  using (app_private.is_member(household_id))
  with check (app_private.is_member(household_id));

create policy alerts_select on public.alerts
  for select to authenticated
  using (app_private.is_member(household_id) and (user_id is null or user_id = auth.uid()));
create policy alerts_insert on public.alerts
  for insert to authenticated
  with check (app_private.is_member(household_id) and (user_id is null or user_id = auth.uid()));
create policy alerts_update on public.alerts
  for update to authenticated
  using (app_private.is_member(household_id) and (user_id is null or user_id = auth.uid()))
  with check (app_private.is_member(household_id) and (user_id is null or user_id = auth.uid()));
create policy alerts_delete on public.alerts
  for delete to authenticated
  using (app_private.is_member(household_id) and (user_id is null or user_id = auth.uid()));

create policy audit_select on public.audit_log
  for select to authenticated
  using (household_id is not null and app_private.is_member(household_id));
create policy audit_insert on public.audit_log
  for insert to authenticated
  with check (household_id is not null and app_private.is_member(household_id) and user_id = auth.uid());

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema app_private to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;
grant all on all tables in schema public to service_role;

revoke all on function app_private.is_member(uuid) from public;
revoke all on function app_private.can_read_account(uuid) from public;
revoke all on function app_private.owns_account(uuid) from public;
revoke all on function app_private.guard_transaction_update() from public;
grant execute on function app_private.is_member(uuid) to authenticated, service_role;
grant execute on function app_private.can_read_account(uuid) to authenticated, service_role;
grant execute on function app_private.owns_account(uuid) to authenticated, service_role;
grant execute on function app_private.guard_transaction_update() to authenticated, service_role;

revoke all on function public.registration_open() from public;
revoke all on function public.bootstrap_household(text, text) from public;
revoke all on function public.preview_invite(text) from public;
revoke all on function public.accept_invite(text, text) from public;
revoke all on function public.delete_my_household_if_alone() from public;

grant execute on function public.registration_open() to anon, authenticated, service_role;
grant execute on function public.bootstrap_household(text, text) to authenticated, service_role;
grant execute on function public.preview_invite(text) to anon, authenticated, service_role;
grant execute on function public.accept_invite(text, text) to authenticated, service_role;
grant execute on function public.delete_my_household_if_alone() to authenticated, service_role;
