import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deliveryCatalogSections } from "../src/features/delivery-proprio/catalog";
import { demoData } from "../src/lib/demo-data";

test("presents a coherent bistro catalog without pizza in the demo", () => {
  const deliveryItems = deliveryCatalogSections.flatMap((section) => section.items);

  assert.ok(deliveryItems.length >= 15);
  assert.equal(
    deliveryItems.some((item) => /pizza|brotinho/i.test(item.name)),
    false,
  );
  assert.equal(
    demoData.products.some((product) => /pizza|brotinho/i.test(product.name)),
    false,
  );
  assert.deepEqual(
    new Set(deliveryItems.map((item) => item.kitchenArea)),
    new Set(["kitchen", "bar", "pastry"]),
  );
});

test("marks every wine and bar alcoholic item as restricted to adults", () => {
  const restrictedSections = deliveryCatalogSections.filter((section) =>
    ["wines", "bar"].includes(section.id),
  );

  assert.ok(restrictedSections.length > 0);
  assert.equal(
    restrictedSections.flatMap((section) => section.items).every((item) => item.alcoholic),
    true,
  );

  const deliveryRoute = readFileSync("src/app/api/delivery/pizza-e-cia/orders/route.ts", "utf8");
  assert.match(deliveryRoute, /containsAlcohol && !value\.ageConfirmed/);
  assert.match(deliveryRoute, /Venda 18\+: conferir documento na entrega/);
});

test("links every active demo product to stock ingredients", () => {
  const productIds = new Set(demoData.products.map((product) => product.id));
  const ingredientIds = new Set(demoData.ingredients.map((ingredient) => ingredient.id));
  const recipeProductIds = new Set(demoData.recipe.map((item) => item.productId));

  assert.equal(
    demoData.products.every((product) => recipeProductIds.has(product.id)),
    true,
  );
  assert.equal(
    demoData.recipe.every((item) => productIds.has(item.productId)),
    true,
  );
  assert.equal(
    demoData.recipe.every((item) => ingredientIds.has(item.ingredientId)),
    true,
  );
});

test("limits the catalog data migration to the fixed demo unit", () => {
  const migration = readFileSync(
    "supabase/migrations/202608090007_bistro_demo_catalog.sql",
    "utf8",
  );

  assert.match(migration, /00000000-0000-4000-8000-000000000101/);
  assert.doesNotMatch(migration, /delete from public\.(orders|user_profiles|restaurant_units)/i);
});
