import type { Product } from "./types";

export type PizzaSizeId = "brotinho" | "grande";

export interface PizzaSize {
  id: PizzaSizeId;
  label: string;
  diameter: string;
  slices: number;
  baseProductName: string;
}

export interface PizzaFlavor {
  id: string;
  name: string;
  ingredients: string;
  prices: Record<PizzaSizeId, number>;
}

export interface PizzaTopping {
  id: string;
  name: string;
  type: "borda" | "extra";
  prices: Record<PizzaSizeId, number>;
}

export interface PizzaBuilderState {
  sizeId: PizzaSizeId;
  flavorIds: string[];
  toppingIds: string[];
}

export interface PizzaConfiguration extends PizzaBuilderState {
  type: "pizza";
}

export interface BuiltPizza {
  productId: string;
  name: string;
  unitPrice: number;
  notes: string;
  configuration: PizzaConfiguration;
}

export const pizzaSizes: PizzaSize[] = [
  {
    id: "brotinho",
    label: "Brotinho",
    diameter: "individual",
    slices: 4,
    baseProductName: "Pizza brotinho - monte sua",
  },
  {
    id: "grande",
    label: "Grande",
    diameter: "8 fatias",
    slices: 8,
    baseProductName: "Pizza grande - monte sua",
  },
];

export const pizzaFlavors: PizzaFlavor[] = [
  {
    id: "mussarela",
    name: "Mussarela",
    ingredients: "Molho artesanal, mussarela, tomate e orégano",
    prices: { brotinho: 32, grande: 58 },
  },
  {
    id: "calabresa",
    name: "Calabresa",
    ingredients: "Molho artesanal, mussarela, calabresa e cebola roxa",
    prices: { brotinho: 34, grande: 62 },
  },
  {
    id: "frango-requeijao",
    name: "Frango com requeijão",
    ingredients: "Frango desfiado, mussarela, requeijão cremoso e orégano",
    prices: { brotinho: 36, grande: 66 },
  },
  {
    id: "quatro-queijos",
    name: "Quatro queijos",
    ingredients: "Mussarela, provolone, parmesão e requeijão cremoso",
    prices: { brotinho: 38, grande: 68 },
  },
  {
    id: "cogumelos",
    name: "Cogumelos e rúcula",
    ingredients: "Mussarela, cogumelos salteados, rúcula e azeite",
    prices: { brotinho: 38, grande: 70 },
  },
  {
    id: "chocolate",
    name: "Chocolate com morango",
    ingredients: "Chocolate ao leite, morangos e leite em pó",
    prices: { brotinho: 35, grande: 64 },
  },
];

export const pizzaToppings: PizzaTopping[] = [];

export function createDefaultPizzaBuilder(): PizzaBuilderState {
  return {
    sizeId: "grande",
    flavorIds: ["mussarela"],
    toppingIds: [],
  };
}

export function getPizzaSize(sizeId: PizzaSizeId) {
  return pizzaSizes.find((size) => size.id === sizeId) ?? pizzaSizes[1];
}

export function getPizzaFlavor(flavorId: string) {
  return pizzaFlavors.find((flavor) => flavor.id === flavorId);
}

export function getPizzaTopping(toppingId: string) {
  return pizzaToppings.find((topping) => topping.id === toppingId);
}

export function calculatePizzaPrice(builder: PizzaBuilderState) {
  const flavorPrices = builder.flavorIds.map((flavorId) => {
    const flavor = getPizzaFlavor(flavorId);

    return flavor?.prices[builder.sizeId] ?? 0;
  });
  const flavorPrice = Math.max(0, ...flavorPrices);
  const toppingsPrice = builder.toppingIds.reduce((sum, toppingId) => {
    const topping = getPizzaTopping(toppingId);

    return sum + (topping?.prices[builder.sizeId] ?? 0);
  }, 0);

  return flavorPrice + toppingsPrice;
}

export function buildPizzaDetails(builder: PizzaBuilderState) {
  const size = pizzaSizes.find((candidate) => candidate.id === builder.sizeId);
  const flavorIds = [...new Set(builder.flavorIds)];
  const toppingIds = [...new Set(builder.toppingIds)];
  const flavors = flavorIds
    .map((flavorId) => getPizzaFlavor(flavorId))
    .filter((flavor): flavor is PizzaFlavor => Boolean(flavor));
  const toppings = toppingIds
    .map((toppingId) => getPizzaTopping(toppingId))
    .filter((topping): topping is PizzaTopping => Boolean(topping));

  if (
    !size ||
    flavorIds.length !== builder.flavorIds.length ||
    toppingIds.length !== builder.toppingIds.length ||
    flavors.length < 1 ||
    flavors.length > 2 ||
    flavors.length !== flavorIds.length ||
    toppings.length !== toppingIds.length
  ) {
    return null;
  }

  const flavorLabel =
    flavors.length === 1
      ? flavors[0].name
      : `1/2 ${flavors[0].name} + 1/2 ${flavors[1].name}`;
  const toppingLabel =
    toppings.length > 0 ? toppings.map((topping) => topping.name).join(", ") : "Sem adicionais";
  const normalizedBuilder = {
    sizeId: size.id,
    flavorIds,
    toppingIds,
  } satisfies PizzaBuilderState;

  return {
    baseProductName: size.baseProductName,
    name: `${size.label} ${size.diameter} ${flavorLabel}`,
    unitPrice: calculatePizzaPrice(normalizedBuilder),
    notes: `${size.slices} fatias. ${toppingLabel}.`,
    configuration: {
      type: "pizza",
      ...normalizedBuilder,
    } satisfies PizzaConfiguration,
  };
}

export function resolvePizzaBaseProduct(products: Product[], sizeId: PizzaSizeId) {
  const size = getPizzaSize(sizeId);

  return products.find((product) => product.name === size.baseProductName);
}

export function buildPizzaItem(
  builder: PizzaBuilderState,
  products: Product[],
): BuiltPizza | null {
  const details = buildPizzaDetails(builder);
  const baseProduct = details
    ? resolvePizzaBaseProduct(products, details.configuration.sizeId)
    : undefined;

  if (!details || !baseProduct) return null;

  return {
    productId: baseProduct.id,
    name: details.name,
    unitPrice: details.unitPrice,
    notes: details.notes,
    configuration: details.configuration,
  };
}
