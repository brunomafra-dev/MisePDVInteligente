import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildAutomaticStockMovements } from "../src/lib/supabase/order-stock";

function stockClient({ includeIngredient = true } = {}) {
  const rows = {
    recipe_items: [
      {
        product_id: "00000000-0000-4000-8000-000000000201",
        ingredient_id: "00000000-0000-4000-8000-000000000501",
        quantity: 0.25,
      },
    ],
    ingredients: includeIngredient
      ? [
          {
            id: "00000000-0000-4000-8000-000000000501",
            average_cost: 12,
          },
        ]
      : [],
  };

  return {
    from(table: keyof typeof rows) {
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        in() {
          return Promise.resolve({ data: rows[table], error: null });
        },
      };

      return query;
    },
  } as unknown as SupabaseClient;
}

test("builds sale movements on the server from recipe quantities", async () => {
  const movements = await buildAutomaticStockMovements({
    client: stockClient(),
    unitId: "00000000-0000-4000-8000-000000000101",
    orderId: "00000000-0000-4000-8000-000000000901",
    orderCode: "901",
    occurredAt: "2026-08-07T12:00:00.000Z",
    items: [
      {
        productId: "00000000-0000-4000-8000-000000000201",
        quantity: 2,
      },
    ],
  });

  assert.equal(movements.length, 1);
  assert.equal(movements[0].type, "sale");
  assert.equal(movements[0].quantity, -0.5);
  assert.equal(movements[0].costImpact, 6);
  assert.equal(movements[0].orderId, "00000000-0000-4000-8000-000000000901");
});

test("fails when a recipe references an ingredient outside the order unit", async () => {
  await assert.rejects(
    () =>
      buildAutomaticStockMovements({
        client: stockClient({ includeIngredient: false }),
        unitId: "00000000-0000-4000-8000-000000000101",
        orderId: "00000000-0000-4000-8000-000000000901",
        orderCode: "901",
        items: [
          {
            productId: "00000000-0000-4000-8000-000000000201",
            quantity: 1,
          },
        ],
      }),
    /fora da unidade/,
  );
});
