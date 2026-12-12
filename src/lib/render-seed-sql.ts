import { CATEGORIES, INSTITUTIONS, SEED_RULES } from "./catalog";

function q(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** SQL de catálogo gerado a partir de src/lib/catalog.ts. Sem dado pessoal. */
export function renderSeedSql(): string {
  const institutions = INSTITUTIONS.map(
    (inst) => `  (${q(inst.id)}, ${q(inst.code)}, ${q(inst.name)})`,
  ).join(",\n");

  const categories = CATEGORIES.map(
    (cat) =>
      `  (${q(cat.id)}, null, ${q(cat.name)}, ${q(cat.icon)}, ${q(cat.color)}, null, ${q(cat.kind)}, ${cat.bucket ? q(cat.bucket) : "null"}, true)`,
  ).join(",\n");

  const rules = SEED_RULES.map(
    (rule) =>
      `  (${q(rule.id)}, null, ${q(rule.matchType)}, ${q(rule.pattern)}, ${q(rule.matchField)}, ${q(rule.categoryId)}::uuid, null, ${rule.setKind ? q(rule.setKind) : "null"}, ${rule.priority}, 'seed', null, 0, true)`,
  ).join(",\n");

  return `-- Gerado de src/lib/catalog.ts. Catálogo editável, sem dado pessoal.
-- Ponto de partida feito à mão: nomes comuns de extrato, não é dado de mercado.

insert into public.institutions (id, code, name) values
${institutions};

insert into public.categories
  (id, household_id, name, icon, color, parent_id, kind, bucket, is_system)
values
${categories};

insert into public.category_rules
  (id, household_id, match_type, pattern, match_field, category_id, merchant_id, set_kind, priority, created_from, created_by, hits, active)
values
${rules};
`;
}
