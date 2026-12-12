import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_IDS, SEED_RULES } from "@/lib/catalog";
import { spendContribution } from "@/lib/aggregate";
import { categorize, countSimilar, suggestPattern, type CategorizeContext } from "@/lib/categorize";
import type { CategoryRef, RuleRef } from "@/lib/domain";

function ctx(extra: RuleRef[] = []): CategorizeContext {
  const categories: CategoryRef[] = CATEGORIES.map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind,
    bucket: c.bucket,
  }));
  const rules: RuleRef[] = [
    ...SEED_RULES.map((r) => ({ ...r, householdId: null, active: true })),
    ...extra,
  ];
  return { categories, rules };
}

describe("categorização", () => {
  const base = ctx();

  it("manda Mercado Livre para compras online, não supermercado", () => {
    const result = categorize(
      { descriptionRaw: "MERCADO LIVRE *MAGALU", direction: "out", accountKind: "credit_card" },
      base,
    );
    expect(result.categoryId).toBe(CATEGORY_IDS.compras);
    expect(result.kind).toBe("spend");
  });

  it("manda mercado comum para supermercado e não confunde palavra curta", () => {
    expect(
      categorize({ descriptionRaw: "MERCADO DA ESQUINA", direction: "out", accountKind: "checking" }, base).categoryId,
    ).toBe(CATEGORY_IDS.supermercado);
    expect(
      categorize({ descriptionRaw: "BARBARA SILVA", direction: "out", accountKind: "checking" }, base).categoryId,
    ).toBe(CATEGORY_IDS.semCategoria);
    expect(
      categorize({ descriptionRaw: "BAR DO ZE", direction: "out", accountKind: "checking" }, base).categoryId,
    ).toBe(CATEGORY_IDS.restaurantes);
    expect(
      categorize({ descriptionRaw: "DIARIO OFICIAL", direction: "out", accountKind: "checking" }, base).categoryId,
    ).not.toBe(CATEGORY_IDS.supermercado);
  });

  it("prioriza Amazon Prime e Uber Eats", () => {
    expect(
      categorize({ descriptionRaw: "AMAZON PRIME", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.assinaturas);
    expect(
      categorize({ descriptionRaw: "AMAZON MARKETPLACE", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.compras);
    expect(
      categorize({ descriptionRaw: "UBER EATS", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.restaurantes);
    expect(
      categorize({ descriptionRaw: "UBER * TRIP", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.transporte);
  });

  it("separa pagamento de fatura, salário, renegociação e tarifa", () => {
    const fatura = categorize(
      { descriptionRaw: "PAGAMENTO DE FATURA", direction: "out", accountKind: "checking" },
      base,
    );
    expect(fatura.kind).toBe("card_payment");
    expect(fatura.categoryId).toBe(CATEGORY_IDS.pagamentoFatura);
    expect(
      spendContribution({
        id: "1",
        postedAt: "2026-12-01",
        amountCents: 150000,
        direction: "out",
        kind: fatura.kind,
        categoryId: fatura.categoryId,
        excluded: false,
        installmentTotal: null,
      }),
    ).toBe(0);

    const salario = categorize(
      { descriptionRaw: "SALÁRIO EMPRESA EXEMPLO", direction: "in", accountKind: "checking" },
      base,
    );
    expect(salario.kind).toBe("income");
    expect(salario.categoryId).toBe(CATEGORY_IDS.salario);

    const divida = categorize(
      { descriptionRaw: "SAÍDA RENEGOCIACAO ITAU", direction: "out", accountKind: "checking" },
      base,
    );
    expect(divida.categoryId).toBe(CATEGORY_IDS.emprestimos);
    expect(divida.kind).toBe("spend");

    const tarifa = categorize(
      { descriptionRaw: "TARIFA BANCARIA", direction: "out", accountKind: "checking" },
      base,
    );
    expect(tarifa.kind).toBe("fee");
    expect(tarifa.categoryId).toBe(CATEGORY_IDS.impostos);
  });

  it("trata pix de membro como transferência interna e pix a pessoa como editável", () => {
    const members = [{ matchNames: ["CICLANA EXEMPLO"], matchDocuments: ["00000000000"] }];
    const interno = categorize(
      { descriptionRaw: "PIX ENVIADO CICLANA EXEMPLO", direction: "out", accountKind: "checking" },
      { ...base, members },
    );
    expect(interno.kind).toBe("transfer");
    expect(interno.categoryId).toBe(CATEGORY_IDS.transferencia);

    const pessoa = categorize(
      { descriptionRaw: "PIX ENVIADO JOAO PESSOA", direction: "out", accountKind: "checking" },
      { ...base, members },
    );
    expect(pessoa.kind).toBe("transfer");
    expect(pessoa.categoryId).toBe(CATEGORY_IDS.transferenciasPessoas);
    expect(
      spendContribution({
        id: "2",
        postedAt: "2026-12-05",
        amountCents: 800000,
        direction: "out",
        kind: pessoa.kind,
        categoryId: pessoa.categoryId,
        excluded: false,
        installmentTotal: null,
      }),
    ).toBe(0);

    const cpf = categorize(
      { descriptionRaw: "PIX RECEBIDO 000.000.000-00", direction: "in", accountKind: "checking" },
      { ...base, members },
    );
    expect(cpf.categoryId).toBe(CATEGORY_IDS.transferencia);
  });

  it("regra da casa vence a regra padrão", () => {
    const house: RuleRef = {
      id: "40000000-0000-4000-8000-000000000099",
      householdId: "house",
      matchType: "contains",
      pattern: "MERCADO LIVRE",
      matchField: "description",
      categoryId: CATEGORY_IDS.presentes,
      setKind: null,
      priority: 1,
      active: true,
    };
    const result = categorize(
      { descriptionRaw: "MERCADO LIVRE", direction: "out", accountKind: "credit_card" },
      ctx([house]),
    );
    expect(result.categoryId).toBe(CATEGORY_IDS.presentes);
    expect(result.ruleId).toBe(house.id);
  });

  it("sugere o estabelecimento e conta parecidos ainda não corrigidos à mão", () => {
    const clean = categorize(
      { descriptionRaw: "Padaria Exemplo LTDA", direction: "out", accountKind: "checking" },
      base,
    ).descriptionClean;
    expect(suggestPattern(clean)).toBe("PADARIA EXEMPLO");
    const n = countSimilar(
      "PADARIA EXEMPLO",
      "contains",
      [
        { id: "a", descriptionClean: "PADARIA EXEMPLO", categorySource: "none" },
        { id: "b", descriptionClean: "PADARIA EXEMPLO CENTRO", categorySource: "rule" },
        { id: "c", descriptionClean: "PADARIA EXEMPLO", categorySource: "user" },
        { id: "d", descriptionClean: "FARMACIA", categorySource: "none" },
      ],
      "a",
    );
    expect(n).toBe(1);
  });
});
