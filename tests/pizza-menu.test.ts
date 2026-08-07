import assert from "node:assert/strict";
import test from "node:test";
import { buildPizzaDetails } from "../src/lib/pizza-menu";

test("calculates a configured pizza from the canonical server menu", () => {
  const pizza = buildPizzaDetails({
    sizeId: "grande",
    flavorIds: ["mussarela", "quatro-queijos"],
    toppingIds: [],
  });

  assert.ok(pizza);
  assert.equal(pizza.unitPrice, 68);
  assert.equal(pizza.name, "Grande 8 fatias 1/2 Mussarela + 1/2 Quatro queijos");
  assert.equal(pizza.baseProductName, "Pizza grande - monte sua");
});

test("rejects unknown or duplicated pizza flavor configuration", () => {
  assert.equal(
    buildPizzaDetails({
      sizeId: "grande",
      flavorIds: ["mussarela", "sabor-inventado"],
      toppingIds: [],
    }),
    null,
  );
  assert.equal(
    buildPizzaDetails({
      sizeId: "grande",
      flavorIds: ["mussarela", "mussarela"],
      toppingIds: [],
    }),
    null,
  );
});
