-- Idempotente. Funções security definer que mudam dados não podem ser chamadas por anon.
-- O privilégio padrão do Supabase concede EXECUTE a anon além de PUBLIC;
-- revoke from public sozinho não tira o grant explícito de anon.
-- preview_invite e registration_open continuam para anon: a prévia do convite
-- e a tela de primeiro cadastro rodam sem sessão.

revoke execute on function public.bootstrap_household(text, text) from public, anon;
grant execute on function public.bootstrap_household(text, text) to authenticated, service_role;

revoke execute on function public.accept_invite(text, text) from public, anon;
grant execute on function public.accept_invite(text, text) to authenticated, service_role;

revoke execute on function public.delete_my_household_if_alone() from public, anon;
grant execute on function public.delete_my_household_if_alone() to authenticated, service_role;

revoke execute on function app_private.is_member(uuid) from public, anon;
revoke execute on function app_private.can_read_account(uuid) from public, anon;
revoke execute on function app_private.owns_account(uuid) from public, anon;
revoke execute on function app_private.guard_transaction_update() from public, anon;
grant execute on function app_private.is_member(uuid) to authenticated, service_role;
grant execute on function app_private.can_read_account(uuid) to authenticated, service_role;
grant execute on function app_private.owns_account(uuid) to authenticated, service_role;
grant execute on function app_private.guard_transaction_update() to authenticated, service_role;
