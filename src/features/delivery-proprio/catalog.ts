export type DeliveryCategoryId =
  | "dishes"
  | "sandwiches"
  | "pizzas"
  | "portions"
  | "drinks"
  | "sweets";

export type DeliveryItemKind = "standard" | "pizza";

export type DeliveryCatalogItem = {
  id: string;
  categoryId: DeliveryCategoryId;
  kind: DeliveryItemKind;
  name: string;
  description?: string;
  price: number;
  badge?: string;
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
  brandLine: "Cozinha contemporânea para todos os momentos",
  logoUrl: "/logos/bistro-alameda.svg",
  phoneDisplay: "Pedidos pelo site",
  whatsapp: "",
  instagram: "@bistroalameda.demo",
  address: "Unidade demonstrativa · Centro",
  minOrder: 15,
  defaultEtaMin: 35,
  defaultEtaMax: 55,
};

export const deliveryZones: DeliveryZone[] = [
  { id: "centro", label: "Centro", fee: 5, etaMin: 25, etaMax: 40 },
  { id: "bela-vista", label: "Bela Vista", fee: 6, etaMin: 30, etaMax: 45 },
  { id: "vila-nova", label: "Vila Nova", fee: 7, etaMin: 35, etaMax: 50 },
  { id: "jardins", label: "Jardins", fee: 8, etaMin: 40, etaMax: 55 },
  { id: "estacao", label: "Estação", fee: 8, etaMin: 40, etaMax: 60 },
  { id: "universitario", label: "Universitário", fee: 9, etaMin: 45, etaMax: 65 },
];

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
): DeliveryCatalogItem {
  return {
    id,
    categoryId,
    kind: "standard",
    name,
    description,
    price,
    kitchenArea,
  };
}

export const deliveryCatalogSections: DeliveryCatalogSection[] = [
  {
    id: "dishes",
    label: "Pratos",
    subtitle: "Refeições completas da casa",
    items: [
      item(
        "frango-grelhado",
        "dishes",
        "Frango grelhado",
        34.9,
        "Arroz, feijão, legumes salteados e salada fresca.",
      ),
      item(
        "parmegiana",
        "dishes",
        "Parmegiana da casa",
        42.9,
        "Filé empanado, molho de tomate, queijo, arroz e fritas.",
      ),
      item(
        "risoto-cogumelos",
        "dishes",
        "Risoto de cogumelos",
        39.9,
        "Arroz arbóreo, cogumelos, parmesão e ervas frescas.",
      ),
      item(
        "bowl-brasileiro",
        "dishes",
        "Bowl brasileiro",
        31.9,
        "Arroz, feijão, abóbora assada, couve e ovo mollet.",
      ),
    ],
  },
  {
    id: "sandwiches",
    label: "Lanches",
    subtitle: "Clássicos com ingredientes frescos",
    items: [
      item(
        "burger-alameda",
        "sandwiches",
        "Burger Alameda",
        29.9,
        "Carne artesanal, queijo, cebola caramelizada e molho da casa.",
      ),
      item(
        "frango-crocante",
        "sandwiches",
        "Frango crocante",
        27.9,
        "Frango empanado, coleslaw, queijo e maionese de ervas.",
      ),
      item(
        "vegetariano",
        "sandwiches",
        "Vegetariano grelhado",
        26.9,
        "Hambúrguer de grão-de-bico, queijo, tomate e rúcula.",
      ),
    ],
  },
  {
    id: "pizzas",
    label: "Pizzas",
    subtitle: "Escolha até 2 sabores",
    items: [
      {
        id: "pizza-brotinho",
        categoryId: "pizzas",
        kind: "pizza",
        name: "Pizza brotinho",
        description: "Individual, com massa de fermentação lenta.",
        price: 32,
        badge: "a partir de",
        kitchenArea: "kitchen",
      },
      {
        id: "pizza-grande",
        categoryId: "pizzas",
        kind: "pizza",
        name: "Pizza grande",
        description: "8 fatias, com massa de fermentação lenta.",
        price: 58,
        badge: "a partir de",
        kitchenArea: "kitchen",
      },
    ],
  },
  {
    id: "portions",
    label: "Para compartilhar",
    subtitle: "Entradas e acompanhamentos",
    items: [
      item("fritas-ervas", "portions", "Fritas com ervas", 22.9, "Porção crocante com molho da casa."),
      item("mandioca", "portions", "Mandioca cremosa", 23.9, "Mandioca frita com manteiga de garrafa."),
      item("iscas-frango", "portions", "Iscas de frango", 31.9, "Frango crocante e maionese de páprica."),
    ],
  },
  {
    id: "drinks",
    label: "Bebidas",
    subtitle: "Geladas e preparadas na hora",
    items: [
      item("agua-sem-gas", "drinks", "Água sem gás", 5, undefined, "bar"),
      item("agua-com-gas", "drinks", "Água com gás", 6, undefined, "bar"),
      item("refrigerante-lata", "drinks", "Refrigerante lata", 7, undefined, "bar"),
      item("limonada", "drinks", "Limonada da casa", 12, "Limão, hortelã e gelo.", "bar"),
      item("cafe-coado", "drinks", "Café coado", 7, "Grãos selecionados.", "bar"),
    ],
  },
  {
    id: "sweets",
    label: "Sobremesas",
    subtitle: "Para fechar bem",
    items: [
      item("pudim", "sweets", "Pudim da casa", 14.9, "Fatia com calda de caramelo.", "pastry"),
      item("brownie", "sweets", "Brownie com sorvete", 19.9, "Chocolate, sorvete de creme e calda.", "pastry"),
      item("cheesecake", "sweets", "Cheesecake de frutas vermelhas", 18.9, undefined, "pastry"),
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
