-- MAX no meio de um título truncado de cartão (SUPERMERCA, sem o final de SUPERMERCADO)
-- deixava de ser supermercado e caía em Assinaturas.
-- A regra global passa a exigir contexto de streaming, ou MAX no início do título.
-- Prefixos de supermercado ganham pelo padrão mais longo.
-- Idempotente. Não reescreve o seed nem a migration 20261213150000.

update public.category_rules
set match_type = 'regex',
    pattern = '^MAX( |$)',
    priority = 40
where id = '30000000-0000-4000-8000-000000000019'
  and household_id is null;

insert into public.category_rules
  (id, household_id, match_type, pattern, match_field, category_id, merchant_id, set_kind, priority, created_from, created_by, hits, active)
values
  ('30000000-0000-4000-8000-0000000000c2', null, 'contains', 'MAX.COM', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 90, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000c3', null, 'contains', 'HBO MAX', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 100, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000c4', null, 'contains', 'MAX STREAMING', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 100, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000c5', null, 'contains', 'SUPERMERC', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 70, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000c6', null, 'contains', 'SUPERMERCA', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000c7', null, 'contains', 'ATACAD', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 70, 'seed', null, 0, true)
on conflict (id) do update set
  match_type = excluded.match_type,
  pattern = excluded.pattern,
  match_field = excluded.match_field,
  category_id = excluded.category_id,
  set_kind = excluded.set_kind,
  priority = excluded.priority,
  active = excluded.active;
