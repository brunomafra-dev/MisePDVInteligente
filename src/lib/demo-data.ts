import type { MiseData, PreparationArea, UnitMeasure } from "./types";

const demoReferenceTime = new Date();
const demoUnitId = "unit-ponta-verde";

function demoIsoMinutesAgo(minutes: number) {
  return new Date(demoReferenceTime.getTime() - minutes * 60 * 1000).toISOString();
}

function demoDateDaysFromNow(days: number) {
  return new Date(demoReferenceTime.getTime() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function ingredient(
  id: string,
  name: string,
  measure: UnitMeasure,
  averageCost: number,
  minimumStock: number,
): MiseData["ingredients"][number] {
  return { id, unitId: demoUnitId, name, measure, averageCost, minimumStock };
}

function lot(
  id: string,
  ingredientId: string,
  supplier: string,
  batchCode: string,
  quantity: number,
  expiresInDays: number,
  receivedDaysAgo = 2,
): MiseData["lots"][number] {
  return {
    id,
    ingredientId,
    supplier,
    batchCode,
    quantity,
    expiresAt: demoDateDaysFromNow(expiresInDays),
    receivedAt: demoDateDaysFromNow(-receivedDaysAgo),
  };
}

function product(
  id: string,
  name: string,
  category: string,
  price: number,
  preparationArea: PreparationArea,
): MiseData["products"][number] {
  return {
    id,
    unitId: demoUnitId,
    name,
    category,
    price,
    active: true,
    preparationArea,
  };
}

function recipe(
  id: string,
  productId: string,
  ingredientId: string,
  quantity: number,
): MiseData["recipe"][number] {
  return { id, productId, ingredientId, quantity };
}

const ingredients: MiseData["ingredients"] = [
  ingredient("ing-acem", "Acém bovino para cocção lenta", "kg", 38, 8),
  ingredient("ing-file-mignon", "Filé mignon limpo", "kg", 76, 5),
  ingredient("ing-peixe-branco", "Peixe branco fresco", "kg", 54, 5),
  ingredient("ing-batata", "Batata asterix", "kg", 7.5, 20),
  ingredient("ing-arborio", "Arroz arbóreo", "kg", 24, 8),
  ingredient("ing-cogumelos", "Mix de cogumelos frescos", "kg", 48, 4),
  ingredient("ing-abobora", "Abóbora cabotiá", "kg", 8.5, 8),
  ingredient("ing-creme", "Creme de leite fresco", "l", 24, 6),
  ingredient("ing-manteiga", "Manteiga sem sal", "kg", 39, 5),
  ingredient("ing-parmesao", "Queijo parmesão", "kg", 62, 4),
  ingredient("ing-chevre", "Queijo de cabra tipo chèvre", "kg", 82, 2),
  ingredient("ing-folhas", "Folhas e ervas frescas", "kg", 26, 4),
  ingredient("ing-vinho-tinto-cozinha", "Vinho tinto culinário", "l", 30, 6),
  ingredient("ing-vinho-branco-cozinha", "Vinho branco culinário", "l", 32, 4),
  ingredient("ing-caldo", "Caldo artesanal da casa", "l", 12, 10),
  ingredient("ing-farinha", "Farinha de trigo", "kg", 6, 10),
  ingredient("ing-maca", "Maçã Fuji", "kg", 11, 6),
  ingredient("ing-ovos", "Ovos caipiras", "un", 1.1, 48),
  ingredient("ing-acucar-baunilha", "Açúcar e baunilha", "kg", 12, 5),
  ingredient("ing-pera", "Pera Williams", "kg", 14, 4),
  ingredient("ing-nozes", "Nozes selecionadas", "kg", 65, 2),
  ingredient("ing-malbec", "Vinho Malbec 750 ml", "un", 46, 12),
  ingredient("ing-sauvignon", "Vinho Sauvignon Blanc 750 ml", "un", 44, 12),
  ingredient("ing-espumante", "Espumante brut 750 ml", "un", 52, 8),
  ingredient("ing-gin", "Gin London Dry 750 ml", "un", 58, 6),
  ingredient("ing-bitter", "Bitter de laranja 750 ml", "un", 54, 4),
  ingredient("ing-tonica", "Água tônica 269 ml", "un", 4, 24),
  ingredient("ing-cerveja", "Cerveja lager long neck", "un", 5, 36),
  ingredient("ing-agua", "Água mineral sem gás 500 ml", "un", 1.8, 48),
  ingredient("ing-agua-gas", "Água mineral com gás 500 ml", "un", 2.2, 48),
  ingredient("ing-cafe", "Café especial em grãos", "kg", 48, 3),
  ingredient("ing-frutas-vermelhas", "Polpa de frutas vermelhas", "kg", 28, 3),
];

const lots: MiseData["lots"] = [
  lot("lot-acem", "ing-acem", "Casa das Carnes", "ACE-DEMO-01", 12, 5, 1),
  lot("lot-file", "ing-file-mignon", "Casa das Carnes", "FIL-DEMO-01", 6, 4, 1),
  lot("lot-peixe", "ing-peixe-branco", "Pescados do Dia", "PEI-DEMO-01", 3.5, 2, 1),
  lot("lot-batata", "ing-batata", "Hortifruti Regional", "BAT-DEMO-01", 32, 24),
  lot("lot-arborio", "ing-arborio", "Empório Central", "ARB-DEMO-01", 12, 180, 8),
  lot("lot-cogumelos", "ing-cogumelos", "Produtor Local", "COG-DEMO-01", 5, 4, 1),
  lot("lot-abobora", "ing-abobora", "Hortifruti Regional", "ABO-DEMO-01", 10, 16),
  lot("lot-creme", "ing-creme", "Laticínio Vale", "CRE-DEMO-01", 8, 7, 1),
  lot("lot-manteiga", "ing-manteiga", "Laticínio Vale", "MAN-DEMO-01", 6, 40),
  lot("lot-parmesao", "ing-parmesao", "Queijaria da Serra", "PAR-DEMO-01", 5, 45),
  lot("lot-chevre", "ing-chevre", "Queijaria da Serra", "CHE-DEMO-01", 1.5, 3, 1),
  lot("lot-folhas", "ing-folhas", "Produtor Local", "FOL-DEMO-01", 5.5, 3, 1),
  lot("lot-vinho-tinto", "ing-vinho-tinto-cozinha", "Adega Central", "VTC-DEMO-01", 8, 120),
  lot("lot-vinho-branco", "ing-vinho-branco-cozinha", "Adega Central", "VBC-DEMO-01", 6, 120),
  lot("lot-caldo", "ing-caldo", "Produção interna", "CAL-DEMO-01", 15, 4, 1),
  lot("lot-farinha", "ing-farinha", "Empório Central", "FAR-DEMO-01", 14, 150),
  lot("lot-maca", "ing-maca", "Hortifruti Regional", "MAC-DEMO-01", 8, 18),
  lot("lot-ovos", "ing-ovos", "Granja Regional", "OVO-DEMO-01", 72, 14),
  lot("lot-acucar", "ing-acucar-baunilha", "Empório Central", "ACU-DEMO-01", 7, 240),
  lot("lot-pera", "ing-pera", "Hortifruti Regional", "PER-DEMO-01", 6, 12),
  lot("lot-nozes", "ing-nozes", "Empório Central", "NOZ-DEMO-01", 2.5, 120),
  lot("lot-malbec", "ing-malbec", "Adega Alameda", "MAL-DEMO-01", 10, 300, 10),
  lot("lot-sauvignon", "ing-sauvignon", "Adega Alameda", "SAU-DEMO-01", 14, 300, 10),
  lot("lot-espumante", "ing-espumante", "Adega Alameda", "ESP-DEMO-01", 8, 300, 10),
  lot("lot-gin", "ing-gin", "Distribuidora de Bebidas", "GIN-DEMO-01", 7, 360, 12),
  lot("lot-bitter", "ing-bitter", "Distribuidora de Bebidas", "BIT-DEMO-01", 5, 360, 12),
  lot("lot-tonica", "ing-tonica", "Distribuidora de Bebidas", "TON-DEMO-01", 30, 180, 5),
  lot("lot-cerveja", "ing-cerveja", "Distribuidora de Bebidas", "CER-DEMO-01", 48, 120, 5),
  lot("lot-agua", "ing-agua", "Distribuidora de Bebidas", "AGU-DEMO-01", 60, 240, 5),
  lot("lot-agua-gas", "ing-agua-gas", "Distribuidora de Bebidas", "AGS-DEMO-01", 52, 240, 5),
  lot("lot-cafe", "ing-cafe", "Torrefação Alameda", "CAF-DEMO-01", 4, 90, 7),
  lot("lot-frutas", "ing-frutas-vermelhas", "Hortifruti Regional", "FRU-DEMO-01", 4, 45),
];

const products: MiseData["products"] = [
  product("prd-croquetes", "Croquetes de costela · 6 un", "Entradas", 38, "kitchen"),
  product("prd-salada-chevre", "Salada de chèvre, pera e nozes", "Entradas", 42, "kitchen"),
  product("prd-boeuf", "Boeuf bourguignon com purê", "Principais", 69, "kitchen"),
  product("prd-file-au-poivre", "Filé mignon au poivre", "Principais", 78, "kitchen"),
  product("prd-peixe", "Peixe do dia ao beurre blanc", "Principais", 74, "kitchen"),
  product("prd-nhoque", "Nhoque de abóbora e sálvia", "Principais", 59, "kitchen"),
  product("prd-risoto", "Risoto de cogumelos", "Principais", 62, "kitchen"),
  product("prd-creme-brulee", "Crème brûlée de baunilha", "Sobremesas", 29, "pastry"),
  product("prd-tarte-tatin", "Tarte tatin de maçã", "Sobremesas", 32, "pastry"),
  product("prd-taca-malbec", "Malbec da casa · taça 150 ml", "Vinhos", 29, "bar"),
  product("prd-garrafa-malbec", "Malbec da casa · garrafa 750 ml", "Vinhos", 119, "bar"),
  product("prd-taca-sauvignon", "Sauvignon Blanc · taça 150 ml", "Vinhos", 28, "bar"),
  product("prd-garrafa-sauvignon", "Sauvignon Blanc · garrafa 750 ml", "Vinhos", 112, "bar"),
  product("prd-spritz", "Spritz Alameda", "Drinks", 34, "bar"),
  product("prd-gin-tonica", "Gin tônica botânica", "Drinks", 36, "bar"),
  product("prd-cerveja", "Cerveja lager long neck", "Cervejas", 18, "bar"),
  product("prd-agua", "Água mineral sem gás 500 ml", "Sem álcool", 7, "bar"),
  product("prd-agua-gas", "Água mineral com gás 500 ml", "Sem álcool", 8, "bar"),
  product("prd-soda", "Soda de frutas vermelhas", "Sem álcool", 16, "bar"),
  product("prd-cafe", "Café espresso", "Cafés", 8, "bar"),
];

const recipes: MiseData["recipe"] = [
  recipe("rec-croquete-acem", "prd-croquetes", "ing-acem", 0.14),
  recipe("rec-croquete-batata", "prd-croquetes", "ing-batata", 0.08),
  recipe("rec-croquete-farinha", "prd-croquetes", "ing-farinha", 0.03),
  recipe("rec-salada-folhas", "prd-salada-chevre", "ing-folhas", 0.12),
  recipe("rec-salada-chevre", "prd-salada-chevre", "ing-chevre", 0.06),
  recipe("rec-salada-pera", "prd-salada-chevre", "ing-pera", 0.08),
  recipe("rec-salada-nozes", "prd-salada-chevre", "ing-nozes", 0.02),
  recipe("rec-boeuf-acem", "prd-boeuf", "ing-acem", 0.24),
  recipe("rec-boeuf-vinho", "prd-boeuf", "ing-vinho-tinto-cozinha", 0.12),
  recipe("rec-boeuf-cogumelo", "prd-boeuf", "ing-cogumelos", 0.08),
  recipe("rec-boeuf-batata", "prd-boeuf", "ing-batata", 0.25),
  recipe("rec-boeuf-caldo", "prd-boeuf", "ing-caldo", 0.15),
  recipe("rec-file-carne", "prd-file-au-poivre", "ing-file-mignon", 0.22),
  recipe("rec-file-batata", "prd-file-au-poivre", "ing-batata", 0.28),
  recipe("rec-file-creme", "prd-file-au-poivre", "ing-creme", 0.08),
  recipe("rec-file-manteiga", "prd-file-au-poivre", "ing-manteiga", 0.025),
  recipe("rec-peixe-file", "prd-peixe", "ing-peixe-branco", 0.22),
  recipe("rec-peixe-vinho", "prd-peixe", "ing-vinho-branco-cozinha", 0.06),
  recipe("rec-peixe-manteiga", "prd-peixe", "ing-manteiga", 0.04),
  recipe("rec-peixe-arborio", "prd-peixe", "ing-arborio", 0.09),
  recipe("rec-peixe-caldo", "prd-peixe", "ing-caldo", 0.18),
  recipe("rec-peixe-parmesao", "prd-peixe", "ing-parmesao", 0.025),
  recipe("rec-nhoque-abobora", "prd-nhoque", "ing-abobora", 0.25),
  recipe("rec-nhoque-farinha", "prd-nhoque", "ing-farinha", 0.08),
  recipe("rec-nhoque-manteiga", "prd-nhoque", "ing-manteiga", 0.03),
  recipe("rec-nhoque-parmesao", "prd-nhoque", "ing-parmesao", 0.03),
  recipe("rec-nhoque-nozes", "prd-nhoque", "ing-nozes", 0.015),
  recipe("rec-risoto-arborio", "prd-risoto", "ing-arborio", 0.1),
  recipe("rec-risoto-cogumelo", "prd-risoto", "ing-cogumelos", 0.12),
  recipe("rec-risoto-vinho", "prd-risoto", "ing-vinho-branco-cozinha", 0.05),
  recipe("rec-risoto-caldo", "prd-risoto", "ing-caldo", 0.25),
  recipe("rec-risoto-parmesao", "prd-risoto", "ing-parmesao", 0.035),
  recipe("rec-brulee-creme", "prd-creme-brulee", "ing-creme", 0.13),
  recipe("rec-brulee-ovos", "prd-creme-brulee", "ing-ovos", 2),
  recipe("rec-brulee-acucar", "prd-creme-brulee", "ing-acucar-baunilha", 0.035),
  recipe("rec-tatin-maca", "prd-tarte-tatin", "ing-maca", 0.22),
  recipe("rec-tatin-manteiga", "prd-tarte-tatin", "ing-manteiga", 0.035),
  recipe("rec-tatin-farinha", "prd-tarte-tatin", "ing-farinha", 0.06),
  recipe("rec-tatin-acucar", "prd-tarte-tatin", "ing-acucar-baunilha", 0.04),
  recipe("rec-tatin-creme", "prd-tarte-tatin", "ing-creme", 0.03),
  recipe("rec-taca-malbec", "prd-taca-malbec", "ing-malbec", 0.2),
  recipe("rec-garrafa-malbec", "prd-garrafa-malbec", "ing-malbec", 1),
  recipe("rec-taca-sauvignon", "prd-taca-sauvignon", "ing-sauvignon", 0.2),
  recipe("rec-garrafa-sauvignon", "prd-garrafa-sauvignon", "ing-sauvignon", 1),
  recipe("rec-spritz-espumante", "prd-spritz", "ing-espumante", 0.12),
  recipe("rec-spritz-bitter", "prd-spritz", "ing-bitter", 0.08),
  recipe("rec-spritz-agua", "prd-spritz", "ing-agua-gas", 0.1),
  recipe("rec-gin-destilado", "prd-gin-tonica", "ing-gin", 0.067),
  recipe("rec-gin-tonica", "prd-gin-tonica", "ing-tonica", 1),
  recipe("rec-cerveja", "prd-cerveja", "ing-cerveja", 1),
  recipe("rec-agua", "prd-agua", "ing-agua", 1),
  recipe("rec-agua-gas", "prd-agua-gas", "ing-agua-gas", 1),
  recipe("rec-soda-frutas", "prd-soda", "ing-frutas-vermelhas", 0.04),
  recipe("rec-soda-agua", "prd-soda", "ing-agua-gas", 0.5),
  recipe("rec-cafe", "prd-cafe", "ing-cafe", 0.018),
];

export const demoData: MiseData = {
  organization: {
    id: "org-mise",
    name: "Bistrô Alameda",
    logoUrl: "/logos/bistro-alameda.svg",
    planCode: "essential",
    planPrice: 59.9,
    enabledModules: ["delivery_site"],
  },
  unit: {
    id: demoUnitId,
    organizationId: "org-mise",
    name: "Bistrô Alameda Centro",
    city: "Cidade demonstrativa",
    neighborhood: "Centro",
    fiscalEnabled: false,
  },
  users: [
    { id: "usr-bruno", unitId: demoUnitId, name: "Bruno", role: "owner" },
    { id: "usr-caixa", unitId: demoUnitId, name: "Ana Caixa", role: "cashier" },
    { id: "usr-cozinha", unitId: demoUnitId, name: "Rafa Cozinha", role: "kitchen" },
  ],
  tables: [
    { id: "table-1", unitId: demoUnitId, label: "Mesa 1", seats: 2, status: "free" },
    { id: "table-2", unitId: demoUnitId, label: "Mesa 2", seats: 4, status: "free" },
    { id: "table-3", unitId: demoUnitId, label: "Mesa 3", seats: 6, status: "free" },
    { id: "table-4", unitId: demoUnitId, label: "Mesa 4", seats: 4, status: "free" },
  ],
  customers: [
    {
      id: "cust-maria",
      unitId: demoUnitId,
      name: "Maria Eduarda",
      phone: "+5582999991111",
      neighborhood: "Bela Vista",
    },
    {
      id: "cust-victor",
      unitId: demoUnitId,
      name: "Victor Lima",
      phone: "+5582999992222",
      neighborhood: "Centro",
    },
  ],
  ingredients,
  lots,
  products,
  recipe: recipes,
  orders: [
    {
      id: "ord-100",
      unitId: demoUnitId,
      code: "100",
      channel: "counter",
      status: "paid",
      paymentStatus: "paid",
      openedAt: demoIsoMinutesAgo(45),
      items: [
        { id: "item-100-1", productId: "prd-boeuf", quantity: 1 },
        { id: "item-100-2", productId: "prd-taca-malbec", quantity: 1 },
      ],
      deliveryFee: 0,
      discount: 0,
      payments: [{ id: "pay-100", method: "pix", amount: 98, receivedAt: demoIsoMinutesAgo(35) }],
      fiscalStatus: "disabled",
      whatsappStatus: "not_sent",
    },
  ],
  productionTickets: [],
  deliveryDetails: [],
  deliveryAvailability: [],
  cashSession: {
    id: "cash-0503",
    unitId: demoUnitId,
    openedBy: "usr-caixa",
    openedAt: demoIsoMinutesAgo(90),
    openingAmount: 150,
    expectedAmount: 150,
    status: "open",
  },
  movements: [
    {
      id: "mov-1",
      unitId: demoUnitId,
      ingredientId: "ing-malbec",
      type: "receipt",
      quantity: 12,
      costImpact: 552,
      reason: "Recebimento da carta de vinhos",
      createdAt: demoIsoMinutesAgo(2 * 24 * 60),
    },
    {
      id: "mov-2",
      unitId: demoUnitId,
      ingredientId: "ing-peixe-branco",
      type: "waste",
      quantity: -0.4,
      costImpact: 21.6,
      reason: "Apara fora do padrão na conferência",
      createdAt: demoIsoMinutesAgo(160),
    },
  ],
  whatsappTemplates: [
    {
      id: "tpl-status",
      unitId: demoUnitId,
      name: "pedido_status_delivery",
      category: "utility",
      status: "approved",
    },
    {
      id: "tpl-promo",
      unitId: demoUnitId,
      name: "promocao_semana",
      category: "marketing",
      status: "draft",
      monthlyPrice: 30,
    },
  ],
};
