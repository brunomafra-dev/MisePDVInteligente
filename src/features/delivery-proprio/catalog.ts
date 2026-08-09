export type DeliveryCategoryId =
  "starters" | "mains" | "desserts" | "wines" | "bar" | "non_alcoholic";

export type DeliveryItemKind = "standard" | "pizza";

export type DeliveryCatalogItem = {
  id: string;
  categoryId: DeliveryCategoryId;
  kind: DeliveryItemKind;
  name: string;
  description?: string;
  price: number;
  badge?: string;
  alcoholic?: boolean;
  kitchenArea: "kitchen" | "bar" | "pastry";
};

export type DeliveryCatalogSection = {
  id: DeliveryCategoryId;
  label: string;
  subtitle: string;
  items: DeliveryCatalogItem[];
};

export type PizzaDeliverySizeId = "brotinho" | "grande";

export type PizzaDeliveryFlavor = {
  id: string;
  name: string;
  description: string;
  group: "tradicional" | "especial" | "vegetariana" | "doce";
  prices: Record<PizzaDeliverySizeId, number>;
};

export type DeliveryZone = {
  id: string;
  label: string;
  fee: number;
  etaMin: number;
  etaMax: number;
};

export const deliveryStore = {
  slug: "bistro-alameda",
  name: "Bistrô Alameda",
  brandLine: "Cozinha franco-brasileira, vinhos e encontros",
  logoUrl: "/logos/bistro-alameda.svg",
  phoneDisplay: "Pedidos pelo site",
  whatsapp: "",
  instagram: "@bistroalameda.demo",
  address: "Unidade demonstrativa · Centro",
  minOrder: 35,
  defaultEtaMin: 40,
  defaultEtaMax: 60,
};

export const deliveryZones: DeliveryZone[] = [
  { id: "centro", label: "Centro", fee: 5, etaMin: 30, etaMax: 45 },
  { id: "bela-vista", label: "Bela Vista", fee: 6, etaMin: 35, etaMax: 50 },
  { id: "vila-nova", label: "Vila Nova", fee: 7, etaMin: 40, etaMax: 55 },
  { id: "jardins", label: "Jardins", fee: 8, etaMin: 45, etaMax: 60 },
  { id: "estacao", label: "Estação", fee: 8, etaMin: 45, etaMax: 65 },
  { id: "universitario", label: "Universitário", fee: 9, etaMin: 50, etaMax: 70 },
];

// O configurador continua disponível como capacidade opcional do SaaS para pizzarias.
// O Bistrô Alameda não publica itens deste tipo no catálogo demonstrativo.
export const pizzaDeliverySizes: Record<
  PizzaDeliverySizeId,
  { id: PizzaDeliverySizeId; label: string; slices: string; fromPrice: number }
> = {
  brotinho: {
    id: "brotinho",
    label: "Brotinho",
    slices: "Individual",
    fromPrice: 32,
  },
  grande: {
    id: "grande",
    label: "Grande",
    slices: "8 fatias",
    fromPrice: 58,
  },
};

export const pizzaDeliveryFlavors: PizzaDeliveryFlavor[] = [
  {
    id: "mussarela",
    name: "Mussarela",
    description: "Molho artesanal, mussarela, tomate e orégano.",
    group: "tradicional",
    prices: { brotinho: 32, grande: 58 },
  },
  {
    id: "calabresa",
    name: "Calabresa",
    description: "Molho artesanal, mussarela, calabresa e cebola roxa.",
    group: "tradicional",
    prices: { brotinho: 34, grande: 62 },
  },
  {
    id: "frango-requeijao",
    name: "Frango com requeijão",
    description: "Frango desfiado, mussarela, requeijão cremoso e orégano.",
    group: "especial",
    prices: { brotinho: 36, grande: 66 },
  },
  {
    id: "quatro-queijos",
    name: "Quatro queijos",
    description: "Mussarela, provolone, parmesão e requeijão cremoso.",
    group: "especial",
    prices: { brotinho: 38, grande: 68 },
  },
  {
    id: "cogumelos",
    name: "Cogumelos e rúcula",
    description: "Mussarela, cogumelos salteados, rúcula e azeite.",
    group: "vegetariana",
    prices: { brotinho: 38, grande: 70 },
  },
  {
    id: "chocolate",
    name: "Chocolate com morango",
    description: "Chocolate ao leite, morangos e finalização de leite em pó.",
    group: "doce",
    prices: { brotinho: 35, grande: 64 },
  },
];

function item(
  id: string,
  categoryId: DeliveryCategoryId,
  name: string,
  price: number,
  description?: string,
  kitchenArea: DeliveryCatalogItem["kitchenArea"] = "kitchen",
  alcoholic = false,
): DeliveryCatalogItem {
  return {
    id,
    categoryId,
    kind: "standard",
    name,
    description,
    price,
    alcoholic,
    kitchenArea,
  };
}

export const deliveryCatalogSections: DeliveryCatalogSection[] = [
  {
    id: "starters",
    label: "Entradas",
    subtitle: "Para começar ou compartilhar à mesa",
    items: [
      item(
        "croquetes-costela",
        "starters",
        "Croquetes de costela",
        38,
        "Seis croquetes de costela cozida lentamente, aioli de Dijon e ervas.",
      ),
      item(
        "salada-chevre",
        "starters",
        "Salada de chèvre, pera e nozes",
        42,
        "Folhas, queijo de cabra gratinado, pera, nozes e vinagrete da casa.",
      ),
    ],
  },
  {
    id: "mains",
    label: "Principais",
    subtitle: "Clássicos de bistrô com ingredientes brasileiros",
    items: [
      item(
        "boeuf-bourguignon",
        "mains",
        "Boeuf bourguignon",
        69,
        "Carne braseada no vinho tinto, cogumelos, cebolas e purê de batatas.",
      ),
      item(
        "file-au-poivre",
        "mains",
        "Filé mignon au poivre",
        78,
        "Filé mignon, molho de pimenta-verde e gratin de batatas.",
      ),
      item(
        "peixe-beurre-blanc",
        "mains",
        "Peixe do dia ao beurre blanc",
        74,
        "Peixe grelhado, molho amanteigado e risoto de limão-siciliano.",
      ),
      item(
        "nhoque-abobora",
        "mains",
        "Nhoque de abóbora e sálvia",
        59,
        "Nhoque artesanal, manteiga de sálvia, parmesão e castanhas.",
      ),
      item(
        "risoto-cogumelos",
        "mains",
        "Risoto de cogumelos",
        62,
        "Arroz arbóreo, cogumelos frescos, parmesão e ervas.",
      ),
    ],
  },
  {
    id: "desserts",
    label: "Sobremesas",
    subtitle: "Clássicos preparados pela confeitaria",
    items: [
      item(
        "creme-brulee",
        "desserts",
        "Crème brûlée de baunilha",
        29,
        "Creme de baunilha com crosta fina de açúcar queimado.",
        "pastry",
      ),
      item(
        "tarte-tatin",
        "desserts",
        "Tarte tatin de maçã",
        32,
        "Torta morna de maçãs caramelizadas com creme fresco.",
        "pastry",
      ),
    ],
  },
  {
    id: "wines",
    label: "Vinhos",
    subtitle: "Carta curta para acompanhar o menu",
    items: [
      item(
        "taca-malbec",
        "wines",
        "Malbec da casa · taça 150 ml",
        29,
        "Tinto argentino, frutado, corpo médio e taninos macios.",
        "bar",
        true,
      ),
      item(
        "garrafa-malbec",
        "wines",
        "Malbec da casa · garrafa 750 ml",
        119,
        "Tinto argentino selecionado para carnes e molhos intensos.",
        "bar",
        true,
      ),
      item(
        "taca-sauvignon",
        "wines",
        "Sauvignon Blanc · taça 150 ml",
        28,
        "Branco fresco, cítrico e aromático.",
        "bar",
        true,
      ),
      item(
        "garrafa-sauvignon",
        "wines",
        "Sauvignon Blanc · garrafa 750 ml",
        112,
        "Branco sul-americano indicado para peixes e entradas.",
        "bar",
        true,
      ),
    ],
  },
  {
    id: "bar",
    label: "Bar",
    subtitle: "Drinks autorais e cerveja",
    items: [
      item(
        "spritz-alameda",
        "bar",
        "Spritz Alameda",
        34,
        "Espumante, bitter de laranja, água com gás e cítricos.",
        "bar",
        true,
      ),
      item(
        "gin-tonica",
        "bar",
        "Gin tônica botânica",
        36,
        "Gin, água tônica, zimbro, alecrim e limão-siciliano.",
        "bar",
        true,
      ),
      item(
        "cerveja-long-neck",
        "bar",
        "Cerveja long neck",
        18,
        "Lager puro malte, 330 ml.",
        "bar",
        true,
      ),
    ],
  },
  {
    id: "non_alcoholic",
    label: "Sem álcool",
    subtitle: "Águas, café e refrescos",
    items: [
      item("agua-sem-gas", "non_alcoholic", "Água sem gás", 7, "Garrafa 500 ml.", "bar"),
      item("agua-com-gas", "non_alcoholic", "Água com gás", 8, "Garrafa 500 ml.", "bar"),
      item(
        "soda-frutas-vermelhas",
        "non_alcoholic",
        "Soda de frutas vermelhas",
        16,
        "Coulis da casa, limão e água com gás.",
        "bar",
      ),
      item(
        "cafe-espresso",
        "non_alcoholic",
        "Café espresso",
        8,
        "Grãos brasileiros de torra média.",
        "bar",
      ),
    ],
  },
];

export function getDeliveryCatalogItem(itemId: string) {
  return deliveryCatalogSections
    .flatMap((section) => section.items)
    .find((catalogItem) => catalogItem.id === itemId);
}

export function getDeliveryZone(zoneId: string) {
  return deliveryZones.find((zone) => zone.id === zoneId);
}

export function getPizzaFlavor(flavorId: string) {
  return pizzaDeliveryFlavors.find((flavor) => flavor.id === flavorId);
}

export function getPizzaSizeFromItemId(itemId: string): PizzaDeliverySizeId | null {
  if (itemId === "pizza-brotinho") return "brotinho";
  if (itemId === "pizza-grande") return "grande";

  return null;
}

export function calculatePizzaDeliveryPrice(sizeId: PizzaDeliverySizeId, flavorIds: string[]) {
  const prices = flavorIds
    .map((flavorId) => getPizzaFlavor(flavorId)?.prices[sizeId] ?? 0)
    .filter((price) => price > 0);

  if (prices.length === 0) return pizzaDeliverySizes[sizeId].fromPrice;

  return Math.max(...prices);
}

export function buildPizzaDeliveryName(sizeId: PizzaDeliverySizeId, flavorIds: string[]) {
  const size = pizzaDeliverySizes[sizeId];
  const flavors = flavorIds.map((flavorId) => getPizzaFlavor(flavorId)?.name).filter(Boolean);

  return `${size.label} ${flavors.join(" / ")}`;
}

export function normalizeDeliveryPhone(value: string) {
  const digits = value.replace(/\D/g, "");

  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if (digits.length === 12 || digits.length === 13) return digits;

  return digits;
}
