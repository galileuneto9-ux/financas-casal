import { readFileSync } from "node:fs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { categorize } from "@/lib/categorize";
import { CATEGORIES, CATEGORY_IDS, SEED_RULES } from "@/lib/catalog";
import { planImport } from "@/lib/dedupe";
import { prepareDescription } from "@/lib/normalize";
import { parseCsvText } from "@/lib/parsers/csv";
import { detectFileKind } from "@/lib/parsers/detect";
import { parseOfx } from "@/lib/parsers/ofx";
import { parseItauCheckingItems, parseItauCheckingPdf, parseItauLayoutText } from "@/lib/parsers/pdf-itau";

const LAYOUT = `FULANO DE TAL EXEMPLO
CPF: 000.000.000-00 agência: 0000 conta: 00000-0

Saldo em conta
R$ 1.200,00

Extrato conta corrente
Período de visualização: 13/10/2026 até 12/12/2026                                          Emitido em: 12/12/2026 10:08:23

Lançamentos
Data          Lançamentos                            Descrição                               Valor (R$)         Saldo (R$)

10/12/2026                                                                                                        1.200,00
10/12/2026 PAGAMENTO DE PIX QR                       PADARIA EXEMPLO                              -32,90
              CODE                                   LTDA

09/12/2026                                                                                                        1.232,90
09/12/2026 PAGAMENTO DE PIX QR                       SUPERMERCADO FICTICIO                       -216,48
              CODE

09/12/2026 PAGAMENTO DE PIX QR                       BARBEARIA MODELO                            -130,00
              CODE                                   LTDA

08/12/2026 SAÍDA                                     RENEGOCIACAO ITAU                           -124,66

Data         Lançamentos         Descrição                Valor (R$)    Saldo (R$)
05/12/2026 PIX RECEBIDO          CICLANA EXEMPLO             192,00
05/12/2026 PIX ENVIADO           CICLANA EXEMPLO          -8.000,00
04/12/2026 SALÁRIO               EMPRESA EXEMPLO S/A     10.110,08
23/11/2026   SAÍDA               RENEGOCIACAO ITAU           -69,68
23/11/2026   PIX RECEBIDO        EMPRESA EXEMPLO S/A        436,70
06/11/2026 PAGAMENTO DE FATURA   FATURA PAGA ITAU         -1.500,00

Posição consolidada
Aviso
Os saldos acima são baseados nas informações disponíveis até esse instante...
`;

const OFX = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
<OFX>
<BANKMSGSRSV1>
<STMTTRNRS>
<STMTRS>
<CURDEF>BRL
<BANKACCTFROM>
<BANKID>0341
<ACCTID>00000
<ACCTTYPE>CHECKING
</BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261210120000[-3:BRT]
<TRNAMT>-32.90
<FITID>FICTICIO-0001
<MEMO>PAGAMENTO DE PIX QR CODE PADARIA EXEMPLO LTDA
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261209
<TRNAMT>-216.48
<FITID>FICTICIO-0002
<NAME>SUPERMERCADO FICTICIO
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261204
<TRNAMT>10110.08
<FITID>FICTICIO-0003
<MEMO>SALARIO EMPRESA EXEMPLO S/A
</STMTTRN>
</BANKTRANLIST>
<LEDGERBAL>
<BALAMT>1200.00
<DTASOF>20261210
</LEDGERBAL>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>
`;

describe("OFX e CSV", () => {
  it("lê OFX de conta e não duplica na segunda importação", () => {
    const parsed = parseOfx(OFX);
    expect(parsed.accountKindHint).toBe("checking");
    expect(parsed.balanceCents).toBe(120_000);
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0]).toMatchObject({
      postedAt: "2026-12-10",
      signedCents: -3290,
      externalId: "FICTICIO-0001",
      suspicious: false,
    });
    const asDedupe = parsed.rows.map((row) => ({
      externalId: row.externalId,
      postedAt: row.postedAt,
      signedCents: row.signedCents,
      descriptionClean: prepareDescription(row.descriptionRaw).clean,
    }));
    const again = planImport("conta", asDedupe, asDedupe);
    expect(again.every((row) => row.status === "duplicate")).toBe(true);
    const bytes = new TextEncoder().encode(OFX);
    expect(detectFileKind(bytes, "extrato.ofx")).toBe("ofx");
  });

  it("lê CSV Nubank conta, Nubank cartão e Itaú cartão", () => {
    const conta = parseCsvText("Data,Valor,Identificador,Descrição\n10/12/2026,-32.90,abc-111,Padaria Exemplo\n");
    expect(conta.fileKind).toBe("nubank_conta_csv");
    expect(conta.rows[0]).toMatchObject({ postedAt: "2026-12-10", signedCents: -3290, externalId: "abc-111" });

    const cartao = parseCsvText("date,title,amount\n2026-12-10,Mercado Livre,123.45\n2026-12-11,Pagamento recebido,-500.00\n2026-12-12,Estorno Mercado Livre,-20.00\n");
    expect(cartao.fileKind).toBe("nubank_card_csv");
    expect(cartao.rows.map((row) => row.signedCents)).toEqual([-12345, 50000, 2000]);
    const rules = SEED_RULES.map((rule) => ({ ...rule, householdId: null, active: true }));
    const categories = CATEGORIES.map((cat) => ({ id: cat.id, name: cat.name, kind: cat.kind, bucket: cat.bucket }));
    const cardCat = (index: number) => categorize({
      descriptionRaw: cartao.rows[index].descriptionRaw,
      direction: cartao.rows[index].signedCents < 0 ? "out" : "in",
      accountKind: "credit_card",
    }, { categories, rules, members: [] });
    expect(cardCat(0).kind).toBe("spend");
    expect(cardCat(0).categoryId).toBe(CATEGORY_IDS.compras);
    expect(cardCat(1).kind).toBe("card_payment");
    expect(cardCat(2).kind).toBe("refund");

    const itau = parseCsvText('data;lançamento;valor\n10/12/2026;"MERCADO LIVRE";-1.234,56\n11/12/2026;PAGAMENTO RECEBIDO;500,00\n');
    expect(itau.fileKind).toBe("itau_card_csv");
    expect(itau.rows[0].signedCents).toBe(-123456);
    expect(itau.rows[0].descriptionRaw).toBe("MERCADO LIVRE");
  });
});

describe("PDF Itaú conta corrente", () => {
  it("lê o layout de texto fictício, ignora saldo do dia e junta continuação", () => {
    const parsed = parseItauLayoutText(LAYOUT);
    expect(parsed.balanceCents).toBe(120_000);
    expect(parsed.holderName).toBe("FULANO DE TAL EXEMPLO");
    expect(parsed.branch).toBe("0000");
    expect(parsed.accountNumber).toBe("00000-0");
    expect(parsed.periodFrom).toBe("2026-10-13");
    expect(parsed.periodTo).toBe("2026-12-12");
    const ok = parsed.rows.filter((row) => !row.suspicious);
    expect(ok.map((row) => [row.postedAt, row.signedCents, prepareDescription(row.descriptionRaw).clean])).toEqual([
      ["2026-12-10", -3290, "PADARIA EXEMPLO"],
      ["2026-12-09", -21648, "SUPERMERCADO FICTICIO"],
      ["2026-12-09", -13000, "BARBEARIA MODELO"],
      ["2026-12-08", -12466, "SAIDA RENEGOCIACAO ITAU"],
      ["2026-12-05", 19200, "CICLANA EXEMPLO"],
      ["2026-12-05", -800000, "CICLANA EXEMPLO"],
      ["2026-12-04", 1011008, "SALARIO EMPRESA EXEMPLO"],
      ["2026-11-23", -6968, "SAIDA RENEGOCIACAO ITAU"],
      ["2026-11-23", 43670, "EMPRESA EXEMPLO"],
      ["2026-11-06", -150000, "PAGAMENTO DE FATURA FATURA PAGA ITAU"],
    ]);
    expect(parsed.rows.some((row) => row.descriptionRaw.includes("1.200,00"))).toBe(false);
  });

  it("casa com OFX pelo conteúdo e categoriza as regras do extrato", () => {
    const pdf = parseItauLayoutText(LAYOUT);
    const ofx = parseOfx(OFX);
    const toRow = (postedAt: string, signedCents: number, raw: string, externalId: string | null) => ({
      externalId,
      postedAt,
      signedCents,
      descriptionClean: prepareDescription(raw).clean,
    });
    const existing = ofx.rows.map((row) => toRow(row.postedAt, row.signedCents, row.descriptionRaw, row.externalId));
    const incoming = pdf.rows
      .filter((row) => !row.suspicious)
      .map((row) => toRow(row.postedAt, row.signedCents, row.descriptionRaw, null));
    const plan = planImport("conta-itau", existing, incoming);
    const padaria = incoming.findIndex((row) => row.descriptionClean === "PADARIA EXEMPLO");
    const mercado = incoming.findIndex((row) => row.descriptionClean === "SUPERMERCADO FICTICIO");
    const salario = incoming.findIndex((row) => row.signedCents === 1011008);
    expect(plan[padaria].status).toBe("duplicate");
    expect(plan[mercado].status).toBe("duplicate");
    expect(plan[salario].status).toBe("duplicate");
    const nova = incoming.findIndex((row) => row.descriptionClean === "BARBEARIA MODELO");
    expect(plan[nova].status).toBe("new");

    const rules = SEED_RULES.map((rule) => ({ ...rule, householdId: null, active: true }));
    const categories = CATEGORIES.map((cat) => ({ id: cat.id, name: cat.name, kind: cat.kind, bucket: cat.bucket }));
    const members = [{ matchNames: ["CICLANA EXEMPLO"], matchDocuments: [] }];
    const byClean = (raw: string, direction: "in" | "out") =>
      categorize({ descriptionRaw: raw, direction, accountKind: "checking" }, { categories, rules, members });

    expect(byClean("PAGAMENTO DE FATURA FATURA PAGA ITAU", "out").kind).toBe("card_payment");
    expect(byClean("SAIDA RENEGOCIACAO ITAU", "out").categoryId).toBe(CATEGORY_IDS.emprestimos);
    expect(byClean("SALARIO EMPRESA EXEMPLO", "in").categoryId).toBe(CATEGORY_IDS.salario);
    expect(byClean("PIX ENVIADO CICLANA EXEMPLO", "out").categoryId).toBe(CATEGORY_IDS.transferencia);
    expect(byClean("BARBEARIA MODELO", "out").categoryId).toBe(CATEGORY_IDS.cuidados);
    expect(byClean("SUPERMERCADO FICTICIO", "out").categoryId).toBe(CATEGORY_IDS.supermercado);
  });

  it("junta a continuação da coluna na ordem de leitura, y e depois x", () => {
    const parsed = parseItauCheckingItems([[
      { str: "Data", x: 40, y: 700 },
      { str: "Lancamentos", x: 120, y: 700 },
      { str: "Descricao", x: 280, y: 700 },
      { str: "Valor (R$)", x: 430, y: 700 },
      { str: "Saldo (R$)", x: 510, y: 700 },
      { str: "10/12/2026", x: 40, y: 680 },
      { str: "PAGAMENTO", x: 130, y: 680 },
      { str: "DE PIX QR", x: 210, y: 680 },
      { str: "PADARIA", x: 280, y: 680 },
      { str: "-32,90", x: 430, y: 680 },
      { str: "CODE", x: 118, y: 678.2 },
    ]]);
    const row = parsed.rows.find((item) => !item.suspicious);
    expect(row?.descriptionRaw.startsWith("PAGAMENTO DE PIX QR CODE")).toBe(true);
    expect(row?.descriptionRaw.includes("CODE PAGAMENTO")).toBe(false);
  });

  it("extrai um PDF sintético pelas posições x, com colunas diferentes na página 2", async () => {
    const bytes = await syntheticItauPdf();
    expect(detectFileKind(bytes, "extrato.pdf")).toBe("itau_conta_pdf");
    const parsed = await parseItauCheckingPdf(bytes);
    expect(parsed.balanceCents).toBe(120_000);
    expect(parsed.holderName).toBe("FULANO DE TAL EXEMPLO");
    const ok = parsed.rows.filter((row) => !row.suspicious);
    expect(ok.map((row) => [row.postedAt, row.signedCents, prepareDescription(row.descriptionRaw).clean])).toEqual([
      ["2026-12-10", -3290, "PADARIA EXEMPLO"],
      ["2026-12-08", -12466, "SAIDA RENEGOCIACAO ITAU"],
      ["2026-12-05", -800000, "CICLANA EXEMPLO"],
      ["2026-12-04", 1011008, "SALARIO EMPRESA EXEMPLO"],
    ]);
  });
});

async function syntheticItauPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const drawPage = (
    cols: { date: number; type: number; desc: number; amount: number; balance: number },
    rows: { y: number; date?: string; type?: string; desc?: string; amount?: string; balance?: string }[],
    withHeader: boolean,
  ) => {
    const page = doc.addPage([595.28, 841.89]);
    const text = (value: string, x: number, y: number, size = 9) =>
      page.drawText(value, { x, y, size, font, color: rgb(0, 0, 0) });
    if (withHeader) {
      text("FULANO DE TAL EXEMPLO", 330, 800, 11);
      text("CPF: 000.000.000-00 agencia: 0000 conta: 00000-0", 220, 784, 9);
      text("Saldo em conta", 40, 750, 10);
      text("R$ 1.200,00", 40, 734, 12);
      text("Periodo de visualizacao: 13/10/2026 ate 12/12/2026", 40, 710, 9);
    }
    text("Data", cols.date, 680);
    text("Lancamentos", cols.type, 680);
    text("Descricao", cols.desc, 680);
    text("Valor (R$)", cols.amount, 680);
    text("Saldo (R$)", cols.balance, 680);
    for (const row of rows) {
      if (row.date) text(row.date, cols.date, row.y);
      if (row.type) text(row.type, cols.type, row.y);
      if (row.desc) text(row.desc, cols.desc, row.y);
      if (row.amount) text(row.amount, cols.amount, row.y);
      if (row.balance) text(row.balance, cols.balance, row.y);
    }
    text("Posicao consolidada", 40, 80, 10);
  };

  const wide = { date: 40, type: 130, desc: 280, amount: 430, balance: 510 };
  drawPage(wide, [
    { y: 650, date: "10/12/2026", balance: "1.200,00" },
    { y: 634, date: "10/12/2026", type: "PAGAMENTO DE PIX QR", desc: "PADARIA EXEMPLO", amount: "-32,90" },
    { y: 620, type: "CODE", desc: "LTDA" },
    { y: 600, date: "08/12/2026", type: "SAIDA", desc: "RENEGOCIACAO ITAU", amount: "-124,66" },
  ], true);
  const narrow = { date: 36, type: 110, desc: 230, amount: 390, balance: 480 };
  drawPage(narrow, [
    { y: 640, date: "05/12/2026", type: "PIX ENVIADO", desc: "CICLANA EXEMPLO", amount: "-8.000,00" },
    { y: 620, date: "04/12/2026", type: "SALARIO", desc: "EMPRESA EXEMPLO S/A", amount: "10.110,08" },
  ], false);
  return doc.save();
}

describe("catálogo publicado", () => {
  it("o seed histórico fica congelado e a migration nova traz o delta", () => {
    const sql = readFileSync(new URL("../../../supabase/migrations/20261212120200_seed.sql", import.meta.url), "utf8");
    const delta = readFileSync(new URL("../../../supabase/migrations/20261213150000_seed_rules_refine.sql", import.meta.url), "utf8");
    expect(sql).toContain("'word', 'DAS'");
    expect(sql).not.toContain("99 FOOD");
    expect(sql).not.toContain("Empréstimo recebido");
    expect(delta).toContain("Empréstimo recebido");
    expect(delta).toContain("99 FOOD");
    expect(delta).toContain("99FOOD");
    expect(delta).toContain("SEM PARAR");
    expect(delta).toContain("CONECTCAR");
    expect(delta).toContain("VELOE");
    expect(delta).toContain("DAS MEI");
    expect(delta).toContain("on conflict (id) do update");
    expect(delta.toLowerCase()).not.toContain("auth.users");
    const maxFix = readFileSync(new URL("../../../supabase/migrations/20261213160000_max_streaming_context.sql", import.meta.url), "utf8");
    expect(maxFix).toContain("SUPERMERCA");
    expect(maxFix).toContain("SUPERMERC");
    expect(maxFix).toContain("ATACAD");
    expect(maxFix).toContain("MAX STREAMING");
    expect(maxFix).toContain("^MAX( |$)");
    expect(maxFix).toContain("on conflict (id) do update");
    expect(maxFix.toLowerCase()).not.toContain("auth.users");
    expect(SEED_RULES.some((rule) => rule.pattern === "99 FOOD")).toBe(true);
    expect(SEED_RULES.some((rule) => rule.pattern === "DAS")).toBe(false);
    expect(SEED_RULES.some((rule) => rule.pattern === "MAX" && rule.matchType === "word")).toBe(false);
  });
});
