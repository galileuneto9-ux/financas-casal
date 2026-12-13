-- Ajuste das regras globais já publicadas (141 no seed de 20261212120200).
-- Não reescreve aquele arquivo. Idempotente: update por id e insert on conflict.
-- Só nomes de empresas. Sem dado pessoal.

insert into public.categories
  (id, household_id, name, icon, color, parent_id, kind, bucket, is_system)
values
  ('10000000-0000-4000-8000-00000000001a', null, 'Empréstimo recebido', 'landmark', '#8A6A5A', null, 'neutral', null, true)
on conflict (id) do update set
  name = excluded.name,
  icon = excluded.icon,
  color = excluded.color,
  kind = excluded.kind,
  bucket = excluded.bucket,
  is_system = true;

-- DAS no meio de um nome de estabelecimento deixou de ser imposto.
-- A regra curta vira o documento "DAS MEI". SIMPLES NACIONAL, PGTO DAS e GUIA DAS entram abaixo.
update public.category_rules
set pattern = 'DAS MEI', match_type = 'contains', priority = 90
where id = '30000000-0000-4000-8000-00000000008d'
  and household_id is null;

-- MAX e 99 continuam palavra inteira, com prioridade baixa.
-- O app desempata pelo padrão mais longo: SUPERMERCADO ganha de MAX, 99 FOOD ganha de 99.
update public.category_rules
set priority = 15
where id = '30000000-0000-4000-8000-000000000019'
  and household_id is null
  and pattern = 'MAX';

update public.category_rules
set priority = 15
where id = '30000000-0000-4000-8000-000000000043'
  and household_id is null
  and pattern = '99';

insert into public.category_rules
  (id, household_id, match_type, pattern, match_field, category_id, merchant_id, set_kind, priority, created_from, created_by, hits, active)
values
  ('30000000-0000-4000-8000-00000000008e', null, 'contains', '99 FOOD', 'description', '10000000-0000-4000-8000-000000000004'::uuid, null, null, 150, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-00000000008f', null, 'contains', '99FOOD', 'description', '10000000-0000-4000-8000-000000000004'::uuid, null, null, 150, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000090', null, 'contains', 'ZE DELIVERY', 'description', '10000000-0000-4000-8000-000000000004'::uuid, null, null, 120, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000091', null, 'contains', 'AIQFOME', 'description', '10000000-0000-4000-8000-000000000004'::uuid, null, null, 120, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000092', null, 'contains', '99 POP', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 150, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000093', null, 'contains', '99 TECNOLOGIA', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 140, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000094', null, 'contains', 'INDRIVE', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 100, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000095', null, 'contains', 'SEM PARAR', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 120, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000096', null, 'contains', 'CONECTCAR', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 120, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000097', null, 'contains', 'CONECT CAR', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 120, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000098', null, 'contains', 'VELOE', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 120, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-000000000099', null, 'contains', 'MOVE MAIS', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 110, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-00000000009a', null, 'contains', 'BR MANIA', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 100, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-00000000009b', null, 'contains', 'RAIZEN', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 90, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-00000000009c', null, 'contains', 'ALE COMBUSTIVEIS', 'description', '10000000-0000-4000-8000-000000000005'::uuid, null, null, 100, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-00000000009d', null, 'contains', 'GLOBOPLAY', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-00000000009e', null, 'contains', 'PARAMOUNT', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-00000000009f', null, 'contains', 'CRUNCHYROLL', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a0', null, 'contains', 'DEEZER', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a1', null, 'contains', 'APPLE TV', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 120, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a2', null, 'contains', 'STAR PLUS', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 110, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a3', null, 'contains', 'DISCOVERY PLUS', 'description', '10000000-0000-4000-8000-00000000000b'::uuid, null, null, 110, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a4', null, 'contains', 'WALMART', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a5', null, 'contains', 'BOMPRECO', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a6', null, 'contains', 'SONDA', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a7', null, 'contains', 'ANGELONI', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a8', null, 'contains', 'BRETAS', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000a9', null, 'contains', 'NAGUMO', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000aa', null, 'contains', 'ZONA SUL', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000ab', null, 'contains', 'ST MARCHE', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000ac', null, 'contains', 'NATURAL DA TERRA', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000ad', null, 'contains', 'MAMBO', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000ae', null, 'contains', 'SAVEGNAGO', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000af', null, 'contains', 'PREZUNIC', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b0', null, 'contains', 'HIROTA', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b1', null, 'contains', 'SACOLAO', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 60, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b2', null, 'contains', 'CONDOR SUPERMERCADOS', 'description', '10000000-0000-4000-8000-000000000003'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b3', null, 'contains', 'EXTRA FARMA', 'description', '10000000-0000-4000-8000-000000000006'::uuid, null, null, 130, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b4', null, 'contains', 'NISSEI', 'description', '10000000-0000-4000-8000-000000000006'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b5', null, 'contains', 'ULTRAFARMA', 'description', '10000000-0000-4000-8000-000000000006'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b6', null, 'contains', 'DROGAL', 'description', '10000000-0000-4000-8000-000000000006'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b7', null, 'contains', 'CLAMED', 'description', '10000000-0000-4000-8000-000000000006'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b8', null, 'contains', 'FARMA CONDE', 'description', '10000000-0000-4000-8000-000000000006'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000b9', null, 'contains', 'KABUM', 'description', '10000000-0000-4000-8000-000000000008'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000ba', null, 'contains', 'SUBMARINO', 'description', '10000000-0000-4000-8000-000000000008'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000bb', null, 'contains', 'PONTO FRIO', 'description', '10000000-0000-4000-8000-000000000008'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000bc', null, 'contains', 'FAST SHOP', 'description', '10000000-0000-4000-8000-000000000008'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000bd', null, 'contains', 'TEMU', 'description', '10000000-0000-4000-8000-000000000008'::uuid, null, null, 80, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000be', null, 'word', 'OLX', 'description', '10000000-0000-4000-8000-000000000008'::uuid, null, null, 40, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000bf', null, 'contains', 'SIMPLES NACIONAL', 'description', '10000000-0000-4000-8000-00000000000f'::uuid, null, null, 110, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000c0', null, 'contains', 'PGTO DAS', 'description', '10000000-0000-4000-8000-00000000000f'::uuid, null, null, 100, 'seed', null, 0, true),
  ('30000000-0000-4000-8000-0000000000c1', null, 'contains', 'GUIA DAS', 'description', '10000000-0000-4000-8000-00000000000f'::uuid, null, null, 100, 'seed', null, 0, true)
on conflict (id) do update set
  match_type = excluded.match_type,
  pattern = excluded.pattern,
  match_field = excluded.match_field,
  category_id = excluded.category_id,
  set_kind = excluded.set_kind,
  priority = excluded.priority,
  active = excluded.active;
