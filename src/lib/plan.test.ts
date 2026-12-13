import { describe, expect, it } from "vitest";
import { CATEGORY_IDS } from "@/lib/catalog";
import { cashFlow, categorySpend, cumulativeSpend, percentShares } from "@/lib/aggregate";
import { assertPercents, computePlan, splitIncome, suggestCategoryBudget } from "@/lib/plan";
import type { AggTx } from "@/lib/aggregate";
import { detectRecurring } from "@/lib/recurring";

describe("plano do mês", () => {
  it("fecha 50/30/20 e o disponível conferidos à mão", () => {
    expect(splitIncome(1_000_000, 50, 30, 20)).toEqual({ needs: 500_000, wants: 300_000, savings: 200_000 });
    expect(splitIncome(10, 50, 30, 20)).toEqual({ needs: 5, wants: 3, savings: 2 });
    expect(() => assertPercents(40, 40, 30)).toThrow(/100/);
    expect(() => assertPercents(40, 40, 20)).not.toThrow();

    const plan = computePlan({
      informedIncomeCents: 1_000_000,
      transactionIncomeCents: 0,
      needsPct: 50,
      wantsPct: 30,
      savingsPct: 20,
      fixedExpenses: [
        { categoryId: CATEGORY_IDS.moradia, amountCents: 200_000, bucket: "needs" },
        { categoryId: CATEGORY_IDS.contas, amountCents: 15_000, bucket: "needs" },
      ],
      transactions: [
        { categoryId: CATEGORY_IDS.moradia, bucket: "needs", spendCents: 200_000, installment: false },
        { categoryId: CATEGORY_IDS.supermercado, bucket: "needs", spendCents: 120_000, installment: false },
        { categoryId: CATEGORY_IDS.restaurantes, bucket: "wants", spendCents: 45_000, installment: false },
        { categoryId: CATEGORY_IDS.vestuario, bucket: "wants", spendCents: 80_000, installment: true },
      ],
      budgets: [
        { categoryId: CATEGORY_IDS.supermercado, limitCents: 150_000 },
        { categoryId: CATEGORY_IDS.restaurantes, limitCents: 40_000 },
        { categoryId: CATEGORY_IDS.lazer, limitCents: 10_000 },
      ],
      dayOfMonth: 10,
      daysInMonth: 31,
    });

    expect(plan.incomeSource).toBe("plan");
    expect(plan.fixedCents).toBe(215_000);
    expect(plan.installmentCents).toBe(80_000);
    expect(plan.variableCents).toBe(165_000);
    expect(plan.availableCents).toBe(705_000);
    expect(plan.remainingCents).toBe(540_000);
    expect(plan.projectedVariableCents).toBe(511_500);
    expect(plan.projectedRemainingCents).toBe(193_500);
    expect(plan.buckets.needs.spentCents).toBe(320_000);
    expect(plan.buckets.wants.spentCents).toBe(125_000);
    expect(plan.alerts.map((a) => `${a.type}:${a.categoryId ?? a.bucket}`).sort()).toEqual(
      [
        `budget_100:${CATEGORY_IDS.restaurantes}`,
        `budget_80:${CATEGORY_IDS.restaurantes}`,
        `budget_80:${CATEGORY_IDS.supermercado}`,
      ].sort(),
    );
  });

  it("não alerta em 79% e alerta em 80% e 100%", () => {
    const at = (spent: number) =>
      computePlan({
        informedIncomeCents: 100_000,
        transactionIncomeCents: 0,
        needsPct: 50,
        wantsPct: 30,
        savingsPct: 20,
        fixedExpenses: [],
        transactions: [{ categoryId: "c", bucket: "needs", spendCents: spent, installment: false }],
        budgets: [{ categoryId: "c", limitCents: 10_000 }],
        dayOfMonth: 1,
        daysInMonth: 30,
      }).alerts.map((a) => a.type);

    expect(at(7_999)).toEqual([]);
    expect(at(8_000)).toEqual(["budget_80"]);
    expect(at(10_000)).toEqual(["budget_80", "budget_100"]);
  });

  it("sugere orçamento pela média, pelo fixo ou pelo balde", () => {
    expect(suggestCategoryBudget({ fixedCents: 20_000, history: [100], bucketBudgetCents: 50_000, categoriesInBucket: 2 })).toBe(20_000);
    expect(suggestCategoryBudget({ fixedCents: null, history: [10_000, 20_000, 30_000], bucketBudgetCents: 0, categoriesInBucket: 1 })).toBe(20_000);
    expect(suggestCategoryBudget({ fixedCents: null, history: [], bucketBudgetCents: 50_000, categoriesInBucket: 2 })).toBe(25_000);
  });
});

describe("somas do painel", () => {
  const txs: AggTx[] = [
    { id: "s", postedAt: "2026-12-02", amountCents: 12_000, direction: "out", kind: "spend", categoryId: "super", excluded: false, installmentTotal: null },
    { id: "r", postedAt: "2026-12-03", amountCents: 2_000, direction: "in", kind: "refund", categoryId: "super", excluded: false, installmentTotal: null },
    { id: "f", postedAt: "2026-12-04", amountCents: 50_000, direction: "out", kind: "card_payment", categoryId: "fat", excluded: false, installmentTotal: null },
    { id: "t", postedAt: "2026-12-05", amountCents: 80_000, direction: "out", kind: "transfer", categoryId: "tr", excluded: false, installmentTotal: null },
    { id: "i", postedAt: "2026-12-01", amountCents: 100_000, direction: "in", kind: "income", categoryId: "sal", excluded: false, installmentTotal: null },
  ];

  it("tira fatura e transferência do gasto e abate estorno", () => {
    const totals = categorySpend(txs);
    expect(totals.get("super")).toBe(10_000);
    expect(totals.get("fat")).toBeUndefined();
    expect(totals.get("tr")).toBeUndefined();
    const flow = cashFlow(txs);
    expect(flow.inflowCents).toBe(100_000);
    expect(flow.outflowCents).toBe(10_000);
    expect(flow.netCents).toBe(90_000);
  });

  it("donut soma 100 e a curva acumula", () => {
    const shares = percentShares([50, 50, 0]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
    expect(percentShares([1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100);
    const curve = cumulativeSpend(
      [
        { id: "a", postedAt: "2026-12-01", amountCents: 100, direction: "out", kind: "spend", categoryId: "x", excluded: false, installmentTotal: null },
        { id: "b", postedAt: "2026-12-02", amountCents: 50, direction: "out", kind: "spend", categoryId: "x", excluded: false, installmentTotal: null },
      ],
      "2026-12",
    );
    expect(curve[0]).toBe(100);
    expect(curve[1]).toBe(150);
    expect(curve).toHaveLength(31);
    expect(curve[30]).toBe(150);
  });
});

describe("recorrentes", () => {
  it("exige 3 meses parecidos e marca assinatura nova como a confirmar", () => {
    const netflix = [0, 1, 2].map((m) => ({
      merchantKey: "NETFLIX",
      postedAt: `2026-0${m + 1}-1${m}`,
      amountCents: 39_90 + m * 100,
      subscriptionRule: true,
      categoryId: "ass",
    }));
    // dias 10, 11, 12 e valores 3990, 4090, 4190 — dentro de ±4 dias e ±15%
    const hits = detectRecurring(netflix);
    expect(hits).toHaveLength(1);
    expect(hits[0].confirm).toBe(false);
    expect(hits[0].months).toBe(3);

    const onlyTwo = detectRecurring(netflix.slice(0, 2));
    expect(onlyTwo[0]?.confirm).toBe(true);

    const unknown = detectRecurring([
      { merchantKey: "OFICINA", postedAt: "2026-01-10", amountCents: 1000, subscriptionRule: false, categoryId: null },
      { merchantKey: "OFICINA", postedAt: "2026-02-10", amountCents: 1000, subscriptionRule: false, categoryId: null },
    ]);
    expect(unknown).toHaveLength(0);
  });

  it("não junta meses com valor muito diferente nem dia distante", () => {
    const rows = [
      { merchantKey: "ACADEMIA", postedAt: "2026-01-05", amountCents: 10_000, subscriptionRule: false, categoryId: null },
      { merchantKey: "ACADEMIA", postedAt: "2026-02-06", amountCents: 10_000, subscriptionRule: false, categoryId: null },
      { merchantKey: "ACADEMIA", postedAt: "2026-03-20", amountCents: 10_000, subscriptionRule: false, categoryId: null },
    ];
    expect(detectRecurring(rows)).toHaveLength(0);
  });

  it("junta a mesma assinatura com sufixo diferente e marca renegociação parcelada", () => {
    const netflix = [
      { merchantKey: "NETFLIX *", postedAt: "2026-01-10", amountCents: 3990, subscriptionRule: false, categoryId: null },
      { merchantKey: "NETFLIX IOF", postedAt: "2026-02-11", amountCents: 3990, subscriptionRule: false, categoryId: null },
      { merchantKey: "NETFLIX 12/03/2026", postedAt: "2026-03-12", amountCents: 4090, subscriptionRule: false, categoryId: null },
    ];
    const hits = detectRecurring(netflix);
    expect(hits).toHaveLength(1);
    expect(hits[0].merchantKey).toBe("NETFLIX");
    expect(hits[0].months).toBe(3);

    const reneg = detectRecurring([
      { merchantKey: "SAIDA RENEGOCIACAO 02/47", postedAt: "2026-03-08", amountCents: 12466, subscriptionRule: false, categoryId: "emp", installmentTotal: 47 },
    ]);
    expect(reneg).toHaveLength(1);
    expect(reneg[0].merchantKey).toBe("SAIDA RENEGOCIACAO");
    expect(reneg[0].confirm).toBe(true);
  });
});
