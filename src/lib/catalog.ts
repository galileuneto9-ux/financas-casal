import type { Bucket, CategoryKind, MatchType, TxKind } from "@/lib/domain";

export type SeedCategory = {
  id: string;
  key: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
  bucket: Bucket | null;
};

export type SeedRule = {
  id: string;
  matchType: MatchType;
  pattern: string;
  matchField: "description" | "merchant";
  categoryId: string;
  setKind: TxKind | null;
  priority: number;
};

function cid(hex: string): string {
  return `10000000-0000-4000-8000-${hex.padStart(12, "0")}`;
}

let ruleSeq = 1;
function rid(): string {
  const id = `30000000-0000-4000-8000-${ruleSeq.toString(16).padStart(12, "0")}`;
  ruleSeq += 1;
  return id;
}

export const CATEGORY_IDS = {
  moradia: cid("1"),
  contas: cid("2"),
  supermercado: cid("3"),
  restaurantes: cid("4"),
  transporte: cid("5"),
  saude: cid("6"),
  educacao: cid("7"),
  compras: cid("8"),
  vestuario: cid("9"),
  lazer: cid("a"),
  assinaturas: cid("b"),
  cuidados: cid("c"),
  pets: cid("d"),
  filhos: cid("e"),
  impostos: cid("f"),
  emprestimos: cid("10"),
  presentes: cid("11"),
  outros: cid("12"),
  semCategoria: cid("13"),
  salario: cid("14"),
  rendimentos: cid("15"),
  transferencia: cid("16"),
  pagamentoFatura: cid("17"),
  investimentos: cid("18"),
  transferenciasPessoas: cid("19"),
  emprestimoRecebido: cid("1a"),
} as const;

export const INSTITUTIONS = [
  { id: "20000000-0000-4000-8000-000000000001", code: "itau", name: "Itaú" },
  { id: "20000000-0000-4000-8000-000000000002", code: "nubank", name: "Nubank" },
  { id: "20000000-0000-4000-8000-000000000003", code: "outro", name: "Outro" },
] as const;

export const CATEGORIES: SeedCategory[] = [
  { id: CATEGORY_IDS.moradia, key: "moradia", name: "Moradia", icon: "home", color: "#C4785A", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.contas, key: "contas", name: "Contas e serviços", icon: "bolt", color: "#C4A15A", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.supermercado, key: "supermercado", name: "Supermercado", icon: "cart", color: "#7D9A6A", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.restaurantes, key: "restaurantes", name: "Restaurantes e delivery", icon: "utensils", color: "#D4785A", kind: "spend", bucket: "wants" },
  { id: CATEGORY_IDS.transporte, key: "transporte", name: "Transporte", icon: "bus", color: "#C4963A", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.saude, key: "saude", name: "Saúde e farmácia", icon: "heart", color: "#C45A6A", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.educacao, key: "educacao", name: "Educação", icon: "book", color: "#8A7A9A", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.compras, key: "compras", name: "Compras online", icon: "bag", color: "#D08A4A", kind: "spend", bucket: "wants" },
  { id: CATEGORY_IDS.vestuario, key: "vestuario", name: "Vestuário e calçados", icon: "shirt", color: "#B76E79", kind: "spend", bucket: "wants" },
  { id: CATEGORY_IDS.lazer, key: "lazer", name: "Lazer e viagens", icon: "plane", color: "#6A9A8A", kind: "spend", bucket: "wants" },
  { id: CATEGORY_IDS.assinaturas, key: "assinaturas", name: "Assinaturas e serviços digitais", icon: "play", color: "#A0846A", kind: "spend", bucket: "wants" },
  { id: CATEGORY_IDS.cuidados, key: "cuidados", name: "Cuidados pessoais", icon: "spark", color: "#C48A9A", kind: "spend", bucket: "wants" },
  { id: CATEGORY_IDS.pets, key: "pets", name: "Pets", icon: "paw", color: "#A38A5A", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.filhos, key: "filhos", name: "Filhos", icon: "users", color: "#7A9A8A", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.impostos, key: "impostos", name: "Impostos, tarifas e juros", icon: "receipt", color: "#A06050", kind: "spend", bucket: "needs" },
  { id: CATEGORY_IDS.emprestimos, key: "emprestimos", name: "Empréstimos e financiamentos", icon: "landmark", color: "#8A6A5A", kind: "spend", bucket: "savings" },
  { id: CATEGORY_IDS.presentes, key: "presentes", name: "Presentes e doações", icon: "gift", color: "#C47A8A", kind: "spend", bucket: "wants" },
  { id: CATEGORY_IDS.outros, key: "outros", name: "Outros", icon: "circle", color: "#8A8178", kind: "spend", bucket: "wants" },
  { id: CATEGORY_IDS.semCategoria, key: "sem_categoria", name: "Sem categoria", icon: "help", color: "#6A6560", kind: "spend", bucket: null },
  { id: CATEGORY_IDS.salario, key: "salario", name: "Salário e renda", icon: "wallet", color: "#6A9A78", kind: "income", bucket: null },
  { id: CATEGORY_IDS.rendimentos, key: "rendimentos", name: "Rendimentos", icon: "trending", color: "#5A8A72", kind: "income", bucket: null },
  { id: CATEGORY_IDS.transferencia, key: "transferencia", name: "Transferência entre contas", icon: "arrows", color: "#7A756E", kind: "neutral", bucket: null },
  { id: CATEGORY_IDS.pagamentoFatura, key: "pagamento_fatura", name: "Pagamento de fatura", icon: "card", color: "#7A756E", kind: "neutral", bucket: null },
  { id: CATEGORY_IDS.investimentos, key: "investimentos", name: "Investimentos e resgates", icon: "piggy", color: "#6A8A7A", kind: "neutral", bucket: null },
  { id: CATEGORY_IDS.transferenciasPessoas, key: "transferencias_pessoas", name: "Transferências", icon: "person", color: "#8A8078", kind: "neutral", bucket: null },
  { id: CATEGORY_IDS.emprestimoRecebido, key: "emprestimo_recebido", name: "Empréstimo recebido", icon: "landmark", color: "#8A6A5A", kind: "neutral", bucket: null },
];

type Pat = { p: string; t?: MatchType; priority?: number };

function add(categoryId: string, patterns: Pat[], fallback: number): SeedRule[] {
  return patterns.map((item) => ({
    id: rid(),
    matchType: item.t ?? "contains",
    pattern: item.p,
    matchField: "description" as const,
    categoryId,
    setKind: null,
    priority: item.priority ?? fallback,
  }));
}

export const SEED_RULES: SeedRule[] = [
  ...add(CATEGORY_IDS.emprestimos, [
    { p: "RENEGOCIACAO", priority: 150 },
    { p: "PARCELA EMPRESTIMO", priority: 120 },
    { p: "EMPRESTIMO", priority: 90 },
    { p: "FINANCIAMENTO", priority: 90 },
    { p: "CONSIGNADO", priority: 90 },
  ], 90),
  ...add(CATEGORY_IDS.compras, [
    { p: "MERCADO LIVRE", priority: 130 },
    { p: "MERCADOLIVRE", priority: 130 },
    { p: "MERCADO PAGO MERCADOLIVRE", priority: 130 },
    { p: "MERCADO PAGO", priority: 100 },
    { p: "SHOPEE" },
    { p: "ALIEXPRESS" },
    { p: "MAGAZINE LUIZA" },
    { p: "MAGALU" },
    { p: "SHEIN" },
    { p: "AMERICANAS" },
    { p: "CASAS BAHIA" },
    { p: "AMAZON", priority: 70 },
  ], 80),
  ...add(CATEGORY_IDS.assinaturas, [
    { p: "AMAZON PRIME", priority: 140 },
    { p: "NETFLIX" },
    { p: "SPOTIFY" },
    { p: "YOUTUBE" },
    { p: "PRIME VIDEO" },
    { p: "DISNEY" },
    { p: "HBO" },
    { p: "^MAX( |$)", t: "regex", priority: 40 },
    { p: "APPLE.COM/BILL" },
    { p: "ICLOUD" },
    { p: "GOOGLE" },
    { p: "CHATGPT" },
    { p: "OPENAI" },
  ], 80),
  ...add(CATEGORY_IDS.supermercado, [
    { p: "SUPERMERCADO" },
    { p: "ATACADAO" },
    { p: "ASSAI" },
    { p: "CARREFOUR" },
    { p: "PAO DE ACUCAR" },
    { p: "HORTIFRUTI" },
    { p: "SAMS CLUB" },
    { p: "ACOUGUE" },
    { p: "PADARIA" },
    { p: "FEIRA", t: "word" },
    { p: "EXTRA", t: "word", priority: 30 },
    { p: "MERCADO", t: "word", priority: 20 },
    { p: "DIA", t: "word", priority: 20 },
  ], 50),
  ...add(CATEGORY_IDS.restaurantes, [
    { p: "UBER EATS", priority: 110 },
    { p: "IFOOD" },
    { p: "RAPPI" },
    { p: "RESTAURANTE" },
    { p: "LANCHONETE" },
    { p: "PIZZARIA" },
    { p: "HAMBURGUER" },
    { p: "CAFETERIA" },
    { p: "CHURRASCARIA" },
    { p: "BAR", t: "word", priority: 20 },
  ], 80),
  ...add(CATEGORY_IDS.transporte, [
    { p: "99APP", priority: 100 },
    { p: "CABIFY" },
    { p: "COMBUSTIVEL" },
    { p: "POSTO", t: "word" },
    { p: "SHELL" },
    { p: "IPIRANGA" },
    { p: "PETROBRAS" },
    { p: "ESTACIONAMENTO" },
    { p: "PEDAGIO" },
    { p: "BILHETE UNICO" },
    { p: "METRO", t: "word" },
    { p: "ONIBUS" },
    { p: "UBER", t: "word", priority: 40 },
    { p: "99", t: "word", priority: 15 },
  ], 80),
  ...add(CATEGORY_IDS.saude, [
    { p: "FARMACIA" },
    { p: "DROGARIA" },
    { p: "DROGA RAIA" },
    { p: "DROGASIL" },
    { p: "PANVEL" },
    { p: "PAGUE MENOS" },
    { p: "LABORATORIO" },
    { p: "CLINICA" },
    { p: "HOSPITAL" },
    { p: "DENTISTA" },
    { p: "UNIMED" },
    { p: "SULAMERICA" },
    { p: "AMIL", t: "word" },
  ], 80),
  ...add(CATEGORY_IDS.contas, [
    { p: "ENEL" },
    { p: "CEMIG" },
    { p: "COPEL" },
    { p: "CPFL" },
    { p: "SABESP" },
    { p: "SANEAMENTO" },
    { p: "COMGAS" },
    { p: "ENERGIA", t: "word" },
    { p: "AGUA", t: "word", priority: 40 },
    { p: "INTERNET", t: "word" },
    { p: "TELEFONIA" },
    { p: "VIVO", t: "word" },
    { p: "CLARO", t: "word" },
    { p: "TIM", t: "word", priority: 30 },
    { p: "OI", t: "word", priority: 20 },
    { p: "LIGHT", t: "word", priority: 40 },
  ], 70),
  ...add(CATEGORY_IDS.moradia, [
    { p: "ALUGUEL" },
    { p: "CONDOMINIO" },
    { p: "IMOBILIARIA" },
    { p: "IPTU", priority: 100 },
  ], 80),
  ...add(CATEGORY_IDS.educacao, [
    { p: "FACULDADE" },
    { p: "UNIVERSIDADE" },
    { p: "COLEGIO" },
    { p: "ESCOLA", t: "word" },
    { p: "CURSO", t: "word" },
    { p: "UDEMY" },
    { p: "ALURA" },
    { p: "LIVRARIA" },
  ], 70),
  ...add(CATEGORY_IDS.lazer, [
    { p: "CINEMA" },
    { p: "INGRESSO" },
    { p: "TEATRO" },
    { p: "HOTEL" },
    { p: "AIRBNB" },
    { p: "BOOKING" },
    { p: "DECOLAR" },
    { p: "LATAM" },
    { p: "AZUL", t: "word" },
    { p: "GOL", t: "word", priority: 30 },
    { p: "STEAM" },
    { p: "PLAYSTATION" },
  ], 70),
  ...add(CATEGORY_IDS.vestuario, [
    { p: "RIACHUELO" },
    { p: "RENNER" },
    { p: "C&A" },
    { p: "ZARA", t: "word" },
    { p: "CENTAURO" },
    { p: "NETSHOES" },
    { p: "CALCADOS" },
  ], 70),
  ...add(CATEGORY_IDS.cuidados, [
    { p: "BARBEARIA" },
    { p: "CABELEIREIRO" },
    { p: "SALAO", t: "word" },
    { p: "MANICURE" },
    { p: "COSMETICOS" },
  ], 70),
  ...add(CATEGORY_IDS.pets, [
    { p: "PETSHOP" },
    { p: "PET SHOP" },
    { p: "VETERINARIO" },
    { p: "PETZ" },
    { p: "COBASI" },
  ], 80),
  ...add(CATEGORY_IDS.impostos, [
    { p: "DARF" },
    { p: "IPVA" },
    { p: "LICENCIAMENTO" },
    { p: "DAS MEI", priority: 90 },
  ], 70),
  ...add(CATEGORY_IDS.restaurantes, [
    { p: "99 FOOD", priority: 150 },
    { p: "99FOOD", priority: 150 },
    { p: "ZE DELIVERY", priority: 120 },
    { p: "AIQFOME", priority: 120 },
  ], 110),
  ...add(CATEGORY_IDS.transporte, [
    { p: "99 POP", priority: 150 },
    { p: "99 TECNOLOGIA", priority: 140 },
    { p: "INDRIVE", priority: 100 },
    { p: "SEM PARAR", priority: 120 },
    { p: "CONECTCAR", priority: 120 },
    { p: "CONECT CAR", priority: 120 },
    { p: "VELOE", priority: 120 },
    { p: "MOVE MAIS", priority: 110 },
    { p: "BR MANIA", priority: 100 },
    { p: "RAIZEN", priority: 90 },
    { p: "ALE COMBUSTIVEIS", priority: 100 },
  ], 90),
  ...add(CATEGORY_IDS.assinaturas, [
    { p: "GLOBOPLAY" },
    { p: "PARAMOUNT" },
    { p: "CRUNCHYROLL" },
    { p: "DEEZER" },
    { p: "APPLE TV", priority: 120 },
    { p: "STAR PLUS", priority: 110 },
    { p: "DISCOVERY PLUS", priority: 110 },
  ], 80),
  ...add(CATEGORY_IDS.supermercado, [
    { p: "WALMART" },
    { p: "BOMPRECO" },
    { p: "SONDA" },
    { p: "ANGELONI" },
    { p: "BRETAS" },
    { p: "NAGUMO" },
    { p: "ZONA SUL" },
    { p: "ST MARCHE" },
    { p: "NATURAL DA TERRA" },
    { p: "MAMBO" },
    { p: "SAVEGNAGO" },
    { p: "PREZUNIC" },
    { p: "HIROTA" },
    { p: "SACOLAO" },
    { p: "CONDOR SUPERMERCADOS", priority: 80 },
  ], 60),
  ...add(CATEGORY_IDS.saude, [
    { p: "EXTRA FARMA", priority: 130 },
    { p: "NISSEI" },
    { p: "ULTRAFARMA" },
    { p: "DROGAL" },
    { p: "CLAMED" },
    { p: "FARMA CONDE" },
  ], 80),
  ...add(CATEGORY_IDS.compras, [
    { p: "KABUM" },
    { p: "SUBMARINO" },
    { p: "PONTO FRIO" },
    { p: "FAST SHOP" },
    { p: "TEMU" },
    { p: "OLX", t: "word", priority: 40 },
  ], 80),
  ...add(CATEGORY_IDS.impostos, [
    { p: "SIMPLES NACIONAL", priority: 110 },
    { p: "PGTO DAS", priority: 100 },
    { p: "GUIA DAS", priority: 100 },
  ], 80),
  ...add(CATEGORY_IDS.assinaturas, [
    { p: "MAX.COM", priority: 90 },
    { p: "HBO MAX", priority: 100 },
    { p: "MAX STREAMING", priority: 100 },
  ], 90),
  ...add(CATEGORY_IDS.supermercado, [
    { p: "SUPERMERC", priority: 70 },
    { p: "SUPERMERCA", priority: 80 },
    { p: "ATACAD", priority: 70 },
  ], 70),
];

export function categoryById(id: string): SeedCategory | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

export const FIXED_EXPENSE_PROMPTS: { key: string; label: string; categoryId: string }[] = [
  { key: "aluguel", label: "Aluguel ou financiamento", categoryId: CATEGORY_IDS.moradia },
  { key: "condominio", label: "Condomínio", categoryId: CATEGORY_IDS.moradia },
  { key: "luz", label: "Luz", categoryId: CATEGORY_IDS.contas },
  { key: "agua", label: "Água", categoryId: CATEGORY_IDS.contas },
  { key: "gas", label: "Gás", categoryId: CATEGORY_IDS.contas },
  { key: "internet", label: "Internet", categoryId: CATEGORY_IDS.contas },
  { key: "celular", label: "Celular", categoryId: CATEGORY_IDS.contas },
  { key: "saude", label: "Plano de saúde", categoryId: CATEGORY_IDS.saude },
  { key: "escola", label: "Escola", categoryId: CATEGORY_IDS.educacao },
  { key: "transporte", label: "Transporte", categoryId: CATEGORY_IDS.transporte },
  { key: "seguros", label: "Seguros", categoryId: CATEGORY_IDS.outros },
  { key: "assinaturas", label: "Assinaturas", categoryId: CATEGORY_IDS.assinaturas },
  { key: "emprestimos", label: "Empréstimos e parcelas", categoryId: CATEGORY_IDS.emprestimos },
  { key: "pensao", label: "Pensão", categoryId: CATEGORY_IDS.filhos },
  { key: "outros", label: "Outros", categoryId: CATEGORY_IDS.outros },
];
