import assert from "node:assert/strict";
import test from "node:test";
import { demoData } from "../src/lib/demo-data";
import {
  calculateOrderTotals,
  aggregateProductionStatus,
  calculateRecipeCost,
  calculateStockPositions,
  closeCashSession,
  nextOrderStatus,
  nextProductionStatus,
  reserveStockForOrder,
} from "../src/lib/operations";
import type { Order } from "../src/lib/types";

test("calculates order totals with delivery, discount and remaining amount", () => {
  const order: Order = {
    id: "ord-test-delivery",
    unitId: "unit-ponta-verde",
    code: "900",
    channel: "delivery",
    status: "new",
    paymentStatus: "unpaid",
    openedAt: "2026-05-03T12:00:00-03:00",
    customerId: "cust-maria",
    items: [
      { id: "item-test-1", productId: "prd-boeuf", quantity: 1 },
      { id: "item-test-2", productId: "prd-taca-malbec", quantity: 1 },
    ],
    deliveryFee: 8,
    discount: 5,
    payments: [],
    fiscalStatus: "disabled",
    whatsappStatus: "queued",
  };

  const totals = calculateOrderTotals(order, demoData.products);

  assert.equal(totals.subtotal, 98);
  assert.equal(totals.deliveryFee, 8);
  assert.equal(totals.discount, 5);
  assert.equal(totals.total, 101);
  assert.equal(totals.remaining, 101);
});

test("calculates recipe CMV from ficha tecnica", () => {
  const product = demoData.products.find((candidate) => candidate.id === "prd-boeuf");
  assert.ok(product);

  const cost = calculateRecipeCost(product, demoData.ingredients, demoData.recipe);

  assert.equal(Number(cost.cost.toFixed(2)), 20.23);
  assert.equal(Number(cost.cmv.toFixed(4)), 0.2933);
});

test("generates stock movements for an order using recipe quantities", () => {
  const order: Order = {
    id: "ord-test-table",
    unitId: "unit-ponta-verde",
    code: "901",
    channel: "table",
    status: "new",
    paymentStatus: "unpaid",
    openedAt: "2026-05-03T12:00:00-03:00",
    tableId: "table-1",
    items: [{ id: "item-test-3", productId: "prd-boeuf", quantity: 1 }],
    deliveryFee: 0,
    discount: 0,
    payments: [],
    fiscalStatus: "pending",
    whatsappStatus: "not_sent",
  };

  const movements = reserveStockForOrder(
    order,
    demoData.recipe,
    demoData.ingredients,
    "2026-05-03T12:00:00-03:00",
  );
  const beef = movements.find((movement) => movement.ingredientId === "ing-acem");

  assert.ok(beef);
  assert.equal(beef.quantity, -0.24);
  assert.equal(Number(beef.costImpact.toFixed(2)), 9.12);
});

test("flags low stock and near expiry lots", () => {
  const fishLot = demoData.lots.find((lot) => lot.ingredientId === "ing-peixe-branco");
  assert.ok(fishLot);
  const fishExpiry = new Date(`${fishLot.expiresAt}T12:00:00-03:00`);
  const positions = calculateStockPositions(
    demoData.ingredients,
    demoData.lots,
    new Date(fishExpiry.getTime() - 2 * 86_400_000),
  );
  const fish = positions.find((position) => position.ingredient.id === "ing-peixe-branco");

  assert.ok(fish);
  assert.equal(fish.status, "low");
  assert.equal(fish.closestExpiryDays, 2);
});

test("closes cash session by payment method", () => {
  const paidOrders = demoData.orders.filter((order) => order.status === "paid");
  const closing = closeCashSession(demoData.cashSession, paidOrders, demoData.products);

  assert.equal(closing.salesTotal, 98);
  assert.equal(closing.byMethod.pix, 98);
  assert.equal(closing.expectedDrawer, 150);
});

test("does not mark a delivered order as paid without a payment", () => {
  assert.equal(nextOrderStatus("delivered"), "delivered");
});

test("keeps production areas independent until every ticket is ready", () => {
  assert.equal(nextProductionStatus("new"), "preparing");
  assert.equal(nextProductionStatus("preparing"), "ready");
  assert.equal(aggregateProductionStatus([{ status: "ready" }, { status: "new" }]), "preparing");
  assert.equal(aggregateProductionStatus([{ status: "ready" }, { status: "ready" }]), "ready");
});
