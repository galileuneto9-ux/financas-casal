import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_IDS, SEED_RULES } from "@/lib/catalog";
import { incomeContribution, spendContribution } from "@/lib/aggregate";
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

function moved(result: { kind: CategorizeResultKind; categoryId: string }, direction: "in" | "out", amountCents: number) {
  const tx = {
    id: "x",
    postedAt: "2026-12-05",
    amountCents,
    direction,
    kind: result.kind,
    categoryId: result.categoryId,
    excluded: false,
    installmentTotal: null,
  };
  return { spend: spendContribution(tx), income: incomeContribution(tx) };
}

type CategorizeResultKind = ReturnType<typeof categorize>["kind"];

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

  it("trata pix de qualquer membro como transferência e pix sem regra como gasto", () => {
    const members = [
      { matchNames: ["FULANO DE TAL"], matchDocuments: ["00000000000"], displayName: "Fulano" },
      { matchNames: ["MARIA EXEMPLO SOUZA"], matchDocuments: [], displayName: "Maria" },
    ];
    const interno = categorize(
      { descriptionRaw: "PIX ENVIADO CICLANA EXEMPLO", direction: "out", accountKind: "checking" },
      { ...base, members: [{ matchNames: ["CICLANA EXEMPLO"], matchDocuments: ["00000000000"] }] },
    );
    expect(interno.kind).toBe("transfer");
    expect(interno.categoryId).toBe(CATEGORY_IDS.transferencia);

    const esposa = categorize(
      { descriptionRaw: "PIX ENVIADO MARIA EXEMPLO SOUZA", direction: "out", accountKind: "checking" },
      { ...base, members },
    );
    expect(esposa.kind).toBe("transfer");
    expect(esposa.categoryId).toBe(CATEGORY_IDS.transferencia);

    const peloPerfil = categorize(
      { descriptionRaw: "PIX ENVIADO MARIA EXEMPLO SOUZA", direction: "out", accountKind: "checking" },
      { ...base, members: [{ matchNames: [], matchDocuments: [], displayName: "Maria Exemplo Souza" }] },
    );
    expect(peloPerfil.categoryId).toBe(CATEGORY_IDS.transferencia);

    const pessoa = categorize(
      { descriptionRaw: "PIX ENVIADO JOAO PESSOA", direction: "out", accountKind: "checking" },
      { ...base, members },
    );
    expect(pessoa.kind).toBe("spend");
    expect(pessoa.categoryId).toBe(CATEGORY_IDS.semCategoria);
    expect(moved(pessoa, "out", 800000).spend).toBe(800000);

    const cnpj = categorize(
      { descriptionRaw: "PIX ENVIADO 11.222.333/0001-81 EMPRESA FICTICIA", direction: "out", accountKind: "checking" },
      { ...base, members },
    );
    expect(cnpj.kind).toBe("spend");
    expect(cnpj.categoryId).toBe(CATEGORY_IDS.semCategoria);

    const qr = categorize(
      { descriptionRaw: "PAGAMENTO DE PIX QR CODE LOJA FICTICIA", direction: "out", accountKind: "checking" },
      { ...base, members },
    );
    expect(qr.kind).toBe("spend");
    expect(qr.categoryId).toBe(CATEGORY_IDS.semCategoria);

    const qrLoja = categorize(
      { descriptionRaw: "PAGAMENTO DE PIX QR CODE MERCADO LIVRE", direction: "out", accountKind: "checking" },
      { ...base, members },
    );
    expect(qrLoja.categoryId).toBe(CATEGORY_IDS.compras);
    expect(qrLoja.kind).toBe("spend");

    const cpf = categorize(
      { descriptionRaw: "PIX RECEBIDO 000.000.000-00", direction: "in", accountKind: "checking" },
      { ...base, members: [{ matchNames: ["CICLANA EXEMPLO"], matchDocuments: ["00000000000"] }] },
    );
    expect(cpf.categoryId).toBe(CATEGORY_IDS.transferencia);
  });

  it("não deixa regra curta ganhar de um nome maior", () => {
    expect(
      categorize({ descriptionRaw: "EXEMPLO MAX SUPERMERCADOS", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.supermercado);
    expect(
      categorize({ descriptionRaw: "EXEMPLO MAX SUPERMERCA", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.supermercado);
    expect(
      categorize({ descriptionRaw: "EXEMPLO MAX SUPERMERC", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.supermercado);
    expect(
      categorize({ descriptionRaw: "ATACAD EXEMPLO", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.supermercado);
    expect(
      categorize({ descriptionRaw: "MAX MERCADO EXEMPLO", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.supermercado);
    expect(
      categorize({ descriptionRaw: "MAX.COM/BILL", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.assinaturas);
    expect(
      categorize({ descriptionRaw: "HBO MAX", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.assinaturas);
    expect(
      categorize({ descriptionRaw: "MAX STREAMING", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.assinaturas);
    expect(
      categorize({ descriptionRaw: "MAX ", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.assinaturas);
    expect(
      categorize({ descriptionRaw: "LOJA EXEMPLO MAX", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).not.toBe(CATEGORY_IDS.assinaturas);
    expect(
      categorize({ descriptionRaw: "CASA DAS FLORES", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).not.toBe(CATEGORY_IDS.impostos);
    expect(
      categorize({ descriptionRaw: "99 FOOD", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.restaurantes);
    expect(
      categorize({ descriptionRaw: "99FOOD", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.restaurantes);
    expect(
      categorize({ descriptionRaw: "99 POP", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.transporte);
    expect(
      categorize({ descriptionRaw: "99APP", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.transporte);
    expect(
      categorize({ descriptionRaw: "99 TECNOLOGIA", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.transporte);
    expect(
      categorize({ descriptionRaw: "DAS MEI", direction: "out", accountKind: "checking" }, base).categoryId,
    ).toBe(CATEGORY_IDS.impostos);
    expect(
      categorize({ descriptionRaw: "EXTRA FARMA", direction: "out", accountKind: "credit_card" }, base).categoryId,
    ).toBe(CATEGORY_IDS.saude);
    expect(
      categorize({ descriptionRaw: "MAXIMILIANO SILVA", direction: "out", accountKind: "checking" }, base).categoryId,
    ).not.toBe(CATEGORY_IDS.assinaturas);
    expect(
      categorize({ descriptionRaw: "SEM PARAR", direction: "out", accountKind: "checking" }, base).categoryId,
    ).toBe(CATEGORY_IDS.transporte);
  });

  it("tira crédito de empréstimo e resgate da receita e do gasto", () => {
    for (const descriptionRaw of ["CRED CONSIGNADO", "EMPRESTIMO", "CREDITO PESSOAL"]) {
      const result = categorize({ descriptionRaw, direction: "in", accountKind: "checking" }, base);
      expect(result.categoryId).toBe(CATEGORY_IDS.emprestimoRecebido);
      expect(result.kind).toBe("transfer");
      const money = moved(result, "in", 500000);
      expect(money.income).toBe(0);
      expect(money.spend).toBe(0);
    }
    const parcela = categorize({ descriptionRaw: "EMPRESTIMO", direction: "out", accountKind: "checking" }, base);
    expect(parcela.categoryId).toBe(CATEGORY_IDS.emprestimos);
    expect(parcela.kind).toBe("spend");

    for (const descriptionRaw of ["RESGATE PREVIDENCIA", "PREVIDENCIA", "RESG"]) {
      const result = categorize({ descriptionRaw, direction: "in", accountKind: "checking" }, base);
      expect(result.categoryId).toBe(CATEGORY_IDS.investimentos);
      expect(result.kind).toBe("investment");
      expect(moved(result, "in", 200000).income).toBe(0);
      expect(moved(result, "in", 200000).spend).toBe(0);
    }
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
