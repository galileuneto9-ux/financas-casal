import { CATEGORY_IDS } from "@/lib/catalog";
import type {
  AccountKind,
  CategoryRef,
  CategorySource,
  Direction,
  MemberMatch,
  RuleRef,
  TxKind,
} from "@/lib/domain";
import {
  escapeRegExp,
  isAmbiguousPattern,
  normalizeForMatch,
  prepareDescription,
} from "@/lib/normalize";

export type CategorizeInput = {
  descriptionRaw: string;
  direction: Direction;
  accountKind: AccountKind;
};

export type CategorizeResult = {
  categoryId: string;
  ruleId: string | null;
  kind: TxKind;
  source: CategorySource;
  descriptionClean: string;
  installmentNo: number | null;
  installmentTotal: number | null;
  needsConfirmation: boolean;
};

export type CategorizeContext = {
  categories: CategoryRef[];
  rules: RuleRef[];
  members?: MemberMatch[];
};

export function categorize(input: CategorizeInput, ctx: CategorizeContext): CategorizeResult {
  const prepared = prepareDescription(input.descriptionRaw);
  const rawN = normalizeForMatch(input.descriptionRaw);
  const base = {
    descriptionClean: prepared.clean,
    installmentNo: prepared.installmentNo,
    installmentTotal: prepared.installmentTotal,
    needsConfirmation: false,
  };

  const typed = detectType(rawN, input, prepared.clean, ctx.members ?? []);
  if (typed) {
    if (typed.kind === "refund") {
      const ruled = matchRules(prepared.clean, ctx);
      return {
        ...base,
        categoryId: ruled?.categoryId ?? CATEGORY_IDS.semCategoria,
        ruleId: ruled?.rule.id ?? null,
        kind: "refund",
        source: ruled ? "rule" : "none",
      };
    }
    return { ...base, ...typed, needsConfirmation: typed.kind === "investment" };
  }

  const ruled = matchRules(prepared.clean, ctx);
  if (ruled) {
    const cat = ctx.categories.find((c) => c.id === ruled.categoryId);
    const kind = ruled.rule.setKind ?? (cat ? kindFromCategory(cat) : "spend");
    return {
      ...base,
      categoryId: ruled.categoryId,
      ruleId: ruled.rule.id,
      kind,
      source: "rule",
    };
  }

  return {
    ...base,
    categoryId: CATEGORY_IDS.semCategoria,
    ruleId: null,
    kind: input.direction === "in" ? "income" : "spend",
    source: "none",
  };
}

function detectType(
  rawN: string,
  input: CategorizeInput,
  clean: string,
  members: MemberMatch[],
): Pick<CategorizeResult, "categoryId" | "ruleId" | "kind" | "source"> | null {
  if (
    /\bPAGAMENTO DE FATURA\b/.test(rawN) ||
    /\bPAGTO FATURA\b/.test(rawN) ||
    /\bPAGAMENTO DA FATURA\b/.test(rawN) ||
    /\bFATURA PAGA\b/.test(rawN) ||
    (input.accountKind === "credit_card" && /\bPAGAMENTO RECEBIDO\b/.test(rawN))
  ) {
    return {
      categoryId: CATEGORY_IDS.pagamentoFatura,
      ruleId: null,
      kind: "card_payment",
      source: "rule",
    };
  }
  if (/\bESTORNO\b/.test(rawN) || /\bDEVOLUCAO\b/.test(rawN) || /\bREEMBOLSO\b/.test(rawN)) {
    return { categoryId: CATEGORY_IDS.semCategoria, ruleId: null, kind: "refund", source: "rule" };
  }
  if (
    /\bTARIFA\b/.test(rawN) ||
    /\bJUROS\b/.test(rawN) ||
    /\bIOF\b/.test(rawN) ||
    /\bMULTA\b/.test(rawN) ||
    /\bANUIDADE\b/.test(rawN)
  ) {
    return { categoryId: CATEGORY_IDS.impostos, ruleId: null, kind: "fee", source: "rule" };
  }
  if (
    input.direction === "in" &&
    (/\bSALARIO\b/.test(rawN) || /\bPROVENTOS\b/.test(rawN) || /\bPAGTO SALARIO\b/.test(rawN))
  ) {
    return { categoryId: CATEGORY_IDS.salario, ruleId: null, kind: "income", source: "rule" };
  }
  if (input.direction === "in" && (/\bRENDIMENTO\b/.test(rawN) || /\bREND PAGO\b/.test(rawN))) {
    return { categoryId: CATEGORY_IDS.rendimentos, ruleId: null, kind: "income", source: "rule" };
  }
  if (
    /\bAPLICACAO\b/.test(rawN) ||
    /\bRESGATE\b/.test(rawN) ||
    /\bPREVIDENCIA\b/.test(rawN) ||
    /\bRESG\b/.test(rawN) ||
    /\bTESOURO\b/.test(rawN) ||
    /\bCDB\b/.test(rawN)
  ) {
    return {
      categoryId: CATEGORY_IDS.investimentos,
      ruleId: null,
      kind: "investment",
      source: "rule",
    };
  }
  if (
    input.direction === "in" &&
    (/\bCRED(?:ITO)? CONSIGNADO\b/.test(rawN) ||
      /\bCONSIGNADO\b/.test(rawN) ||
      /\bEMPRESTIMO\b/.test(rawN) ||
      /\bCREDITO PESSOAL\b/.test(rawN))
  ) {
    return {
      categoryId: CATEGORY_IDS.emprestimoRecebido,
      ruleId: null,
      kind: "transfer",
      source: "rule",
    };
  }
  if (
    /\bTRANSFERENCIA ENTRE CONTAS\b/.test(rawN) ||
    /\bENTRE CONTAS\b/.test(rawN) ||
    /\bMESMA TITULARIDADE\b/.test(rawN)
  ) {
    return { categoryId: CATEGORY_IDS.transferencia, ruleId: null, kind: "transfer", source: "rule" };
  }
  if (/\bPIX\b/.test(rawN) && !isCompanyPayee(rawN) && matchesMember(rawN, clean, members)) {
    return { categoryId: CATEGORY_IDS.transferencia, ruleId: null, kind: "transfer", source: "rule" };
  }
  return null;
}

export function kindFromCategory(cat: CategoryRef): TxKind {
  if (cat.kind === "income") return "income";
  if (cat.kind === "spend") return "spend";
  if (cat.id === CATEGORY_IDS.pagamentoFatura) return "card_payment";
  if (cat.id === CATEGORY_IDS.investimentos) return "investment";
  return "transfer";
}

export function sortRules(rules: RuleRef[]): RuleRef[] {
  return [...rules]
    .filter((r) => r.active)
    .sort((a, b) => {
      const ah = a.householdId ? 1 : 0;
      const bh = b.householdId ? 1 : 0;
      if (ah !== bh) return bh - ah;
      const al = normalizeForMatch(a.pattern).length;
      const bl = normalizeForMatch(b.pattern).length;
      if (al !== bl) return bl - al;
      if (a.priority !== b.priority) return b.priority - a.priority;
      return 0;
    });
}

export function ruleMatches(text: string, rule: RuleRef): boolean {
  const hay = normalizeForMatch(text);
  const needle = normalizeForMatch(rule.pattern);
  if (!needle || !hay) return false;
  if (rule.matchType === "exact") return hay === needle;
  if (rule.matchType === "starts_with") return hay.startsWith(needle);
  if (rule.matchType === "regex") {
    const re = safeRegExp(rule.pattern);
    return re ? re.test(hay) : false;
  }
  if (rule.matchType === "word" || isAmbiguousPattern(rule.pattern)) {
    const parts = needle.split(" ").map(escapeRegExp).join(" ");
    return new RegExp(`(?:^| )${parts}(?: |$)`).test(hay);
  }
  return hay.includes(needle);
}

function safeRegExp(pattern: string): RegExp | null {
  if (pattern.length > 80) return null;
  if (/(?:\*|\+|\{)\s*(?:\*|\+|\{|\?)/.test(pattern)) return null;
  try {
    return new RegExp(pattern, "i");
  } catch {
    return null;
  }
}

function matchRules(clean: string, ctx: CategorizeContext): { rule: RuleRef; categoryId: string } | null {
  for (const rule of sortRules(ctx.rules)) {
    const field = rule.matchField === "merchant" ? clean : clean;
    if (ruleMatches(field, rule)) return { rule, categoryId: rule.categoryId };
  }
  return null;
}

function isCompanyPayee(rawN: string): boolean {
  if (/\bCNPJ\b/.test(rawN)) return true;
  if (/\b(LTDA|EIRELI|MEI|EPP)\b/.test(rawN)) return true;
  const tokens = rawN.split(" ").filter((token) => /^\d+$/.test(token));
  if (tokens.some((token) => token.length === 14)) return true;
  return /^\d{14}$/.test(rawN.replace(/\D/g, ""));
}

function matchesMember(rawN: string, clean: string, members: MemberMatch[]): boolean {
  const digits = `${rawN} ${clean}`.replace(/\D/g, "");
  for (const member of members) {
    const names = [...member.matchNames];
    if (member.displayName) names.push(member.displayName);
    for (const name of names) {
      if (nameMatches(rawN, name) || nameMatches(clean, name)) return true;
    }
    for (const doc of member.matchDocuments) {
      const d = doc.replace(/\D/g, "");
      if (d.length >= 11 && digits.includes(d)) return true;
    }
  }
  return false;
}

function nameMatches(textNorm: string, name: string): boolean {
  const tokens = normalizeForMatch(name)
    .split(" ")
    .filter((t) => t.length >= 3);
  if (tokens.length === 0) return false;
  if (tokens.length === 1 && tokens[0].length < 4) return false;
  return tokens.every((t) => new RegExp(`(?:^| )${escapeRegExp(t)}(?: |$)`).test(textNorm));
}

export function countSimilar(
  pattern: string,
  matchType: RuleRef["matchType"],
  rows: { id: string; descriptionClean: string; categorySource: CategorySource }[],
  exceptId?: string,
): number {
  const probe: RuleRef = {
    id: "probe",
    householdId: "house",
    matchType,
    pattern,
    matchField: "description",
    categoryId: CATEGORY_IDS.outros,
    setKind: null,
    priority: 1,
    active: true,
  };
  return rows.filter((row) => {
    if (row.id === exceptId) return false;
    if (row.categorySource === "user") return false;
    return ruleMatches(row.descriptionClean, probe);
  }).length;
}

/** Trecho sugerido ao corrigir: a descrição já normalizada, curta. */
export function suggestPattern(descriptionClean: string): string {
  return descriptionClean.slice(0, 48).trim();
}
