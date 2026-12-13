-- Idempotente. Qualquer usuário autenticado que ainda não participa de uma casa
-- pode criar a sua. Não cria segunda casa. Não mexe no schema auth.
-- Compatível com o Supabase hospedado (pgcrypto, se usado, fica em extensions).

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
  if household_name is null or char_length(trim(household_name)) < 2 then
    raise exception 'informe o nome da casa';
  end if;
  if display_name is null or char_length(trim(display_name)) < 2 then
    raise exception 'informe seu nome';
  end if;
  perform pg_advisory_xact_lock(hashtext('casa-clara-bootstrap'), hashtext(uid::text));
  if exists (select 1 from public.household_members m where m.user_id = uid) then
    raise exception 'esta conta ja tem casa';
  end if;
  insert into public.households (name, created_by)
  values (trim(household_name), uid)
  returning id into hid;
  insert into public.household_members (household_id, user_id, role, display_name, match_names)
  values (hid, uid, 'owner', trim(display_name), array[trim(display_name)]);
  return hid;
end;
$$;

grant execute on function public.bootstrap_household(text, text) to authenticated, service_role;
