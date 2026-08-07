import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InventoryMovement } from "@/lib/types";

type OrderItemForStock = {
  productId: string;
  quantity: number;
};

type RecipeRow = {
  product_id: string;
  ingredient_id: string;
  quantity: number | string;
};

type IngredientRow = {
  id: string;
  average_cost: number | string;
};

async function must<T>(label: string, query: PromiseLike<{ data: T; error: unknown }>) {
  const { data, error } = await query;

  if (error) {
    const message =
      typeof error === "object" && error && "message" in error
        ? String(error.message)
        : "erro desconhecido";

    throw new Error(`${label}: ${message}`);
  }

  return data;
}

export async function buildAutomaticStockMovements({
  client,
  unitId,
  orderId,
  orderCode,
  items,
  occurredAt = new Date().toISOString(),
}: {
  client: SupabaseClient;
  unitId: string;
  orderId: string;
  orderCode: string;
  items: OrderItemForStock[];
  occurredAt?: string;
}): Promise<InventoryMovement[]> {
  const productIds = [...new Set(items.map((item) => item.productId))];

  if (productIds.length === 0) return [];

  const recipes = (await must(
    "recipe_items for automatic stock",
    client
      .from("recipe_items")
      .select("product_id, ingredient_id, quantity")
      .in("product_id", productIds),
  )) as RecipeRow[];

  if (recipes.length === 0) return [];

  const ingredientIds = [...new Set(recipes.map((recipe) => recipe.ingredient_id))];
  const ingredients = (await must(
    "ingredients for automatic stock",
    client
      .from("ingredients")
      .select("id, average_cost")
      .eq("unit_id", unitId)
      .in("id", ingredientIds),
  )) as IngredientRow[];

  if (ingredients.length !== ingredientIds.length) {
    throw new Error("Ficha tecnica referencia insumo fora da unidade do pedido");
  }

  const itemQuantityByProduct = new Map<string, number>();
  const ingredientCost = new Map(
    ingredients.map((ingredient) => [ingredient.id, Number(ingredient.average_cost)]),
  );
  const totals = new Map<string, { quantity: number; costImpact: number }>();

  for (const item of items) {
    itemQuantityByProduct.set(
      item.productId,
      (itemQuantityByProduct.get(item.productId) ?? 0) + item.quantity,
    );
  }

  for (const recipe of recipes) {
    const orderedQuantity = itemQuantityByProduct.get(recipe.product_id) ?? 0;
    const recipeQuantity = Number(recipe.quantity);
    const averageCost = ingredientCost.get(recipe.ingredient_id);

    if (
      orderedQuantity <= 0 ||
      !Number.isFinite(recipeQuantity) ||
      recipeQuantity <= 0 ||
      averageCost === undefined ||
      !Number.isFinite(averageCost)
    ) {
      throw new Error("Ficha tecnica invalida para baixa automatica de estoque");
    }

    const consumedQuantity = recipeQuantity * orderedQuantity;
    const current = totals.get(recipe.ingredient_id) ?? { quantity: 0, costImpact: 0 };

    current.quantity += consumedQuantity;
    current.costImpact += consumedQuantity * averageCost;
    totals.set(recipe.ingredient_id, current);
  }

  return [...totals.entries()].map(([ingredientId, total]) => ({
    id: randomUUID(),
    unitId,
    ingredientId,
    type: "sale",
    quantity: -Number(total.quantity.toFixed(4)),
    costImpact: Number(total.costImpact.toFixed(2)),
    reason: `Baixa automatica pedido ${orderCode}`,
    createdAt: occurredAt,
    orderId,
  }));
}
