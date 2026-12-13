import { describe, expect, it } from "vitest";
import { formatBRL, informedBalanceTotal, parseDotDecimalToCents, parseMoneyToCents } from "@/lib/money";
import { validatePassword } from "@/lib/password";
import { prepareDescription } from "@/lib/normalize";

describe("dinheiro em centavos", () => {
  it("lê pt-BR e en-US sem float", () => {
    expect(parseMoneyToCents("1.234,56")).toBe(123456);
    expect(parseMoneyToCents("-32,90")).toBe(-3290);
    expect(parseMoneyToCents("R$ 1.200,00")).toBe(120000);
    expect(parseMoneyToCents("-8.000,00")).toBe(-800000);
    expect(parseMoneyToCents("10.110,08")).toBe(1011008);
    expect(parseMoneyToCents("192,00")).toBe(19200);
    expect(parseMoneyToCents("1200.00")).toBe(120000);
    expect(parseMoneyToCents("-32.90")).toBe(-3290);
    expect(parseDotDecimalToCents("-32.90")).toBe(-3290);
    expect(parseDotDecimalToCents("1,234.56")).toBe(123456);
  });

  it("não trata saldo ausente como zero", () => {
    expect(informedBalanceTotal([null, null])).toBeNull();
    expect(informedBalanceTotal([null, 245000])).toBe(245000);
    expect(informedBalanceTotal([100, null, 50])).toBe(150);
  });

  it("formata sem perder centavo", () => {
    expect(formatBRL(135566)).toBe("R$ 1.355,66");
    expect(formatBRL(-1000)).toBe("-R$ 10,00");
    expect(formatBRL(0)).toBe("R$ 0,00");
    expect(formatBRL(135566, true)).toBe("R$ ••••");
  });
});

describe("senha", () => {
  it("exige 10 caracteres e recusa CPF", () => {
    expect(validatePassword("curta")).toMatch(/10/);
    expect(validatePassword("12345678901")).toMatch(/CPF/);
    expect(validatePassword("segredo-bom", "segredo-bom")).toMatch(/e-mail/);
    expect(validatePassword("uma senha boa")).toBeNull();
  });
});

describe("normalização", () => {
  it("junta parcela, prefixo de pix e sufixo ltda", () => {
    const prepared = prepareDescription("Pagamento de PIX QR CODE Padaria Exemplo LTDA PARC 3/10");
    expect(prepared.clean).toBe("PADARIA EXEMPLO");
    expect(prepared.installmentNo).toBe(3);
    expect(prepared.installmentTotal).toBe(10);
  });

  it("tira acento e número longo", () => {
    expect(prepareDescription("Saída Renegociação Itaú 123456789").clean).toBe("SAIDA RENEGOCIACAO ITAU");
  });

  it("reconhece parcela no fim do título e não come uma data", () => {
    expect(prepareDescription("LOJA EXEMPLO - 1/2")).toMatchObject({ clean: "LOJA EXEMPLO", installmentNo: 1, installmentTotal: 2 });
    expect(prepareDescription("LOJA EXEMPLO Parcela 2/10")).toMatchObject({ clean: "LOJA EXEMPLO", installmentNo: 2, installmentTotal: 10 });
    expect(prepareDescription("SAIDA RENEGOCIACAO 02/47")).toMatchObject({ clean: "SAIDA RENEGOCIACAO", installmentNo: 2, installmentTotal: 47 });
    expect(prepareDescription("LOJA EXEMPLO PARC 3/12")).toMatchObject({ clean: "LOJA EXEMPLO", installmentNo: 3, installmentTotal: 12 });
    expect(prepareDescription("COMPRA EXEMPLO 10/12").installmentTotal).toBeNull();
    expect(prepareDescription("COMPRA EXEMPLO 10/12/2026").installmentTotal).toBeNull();
  });
});
