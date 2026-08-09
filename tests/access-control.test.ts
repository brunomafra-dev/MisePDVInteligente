import assert from "node:assert/strict";
import test from "node:test";
import {
  canAccessView,
  canAssignRole,
  canPerformMutation,
  scopeDataForRole,
} from "../src/lib/access-control";
import { demoData } from "../src/lib/demo-data";

test("keeps cashier access limited to counter, tables and cash operations", () => {
  assert.equal(canAccessView("cashier", "service"), true);
  assert.equal(canAccessView("cashier", "tables"), true);
  assert.equal(canAccessView("cashier", "delivery"), false);
  assert.equal(canAccessView("cashier", "reports"), false);
  assert.equal(canPerformMutation("cashier", "pay_order"), true);
  assert.equal(canPerformMutation("cashier", "open_cash"), true);
  assert.equal(canPerformMutation("cashier", "stock_adjustment"), false);
  assert.equal(canPerformMutation("stock", "create_table"), false);
});

test("prevents managers from creating privileged accounts", () => {
  assert.equal(canAssignRole("manager", "cashier"), true);
  assert.equal(canAssignRole("manager", "owner"), false);
  assert.equal(canAssignRole("manager", "manager"), false);
  assert.equal(canAssignRole("owner", "manager"), true);
});

test("removes administrative and inventory data from cashier payloads", () => {
  const source = {
    ...demoData,
    orders: [
      ...demoData.orders,
      {
        ...demoData.orders[0],
        id: "cash-delivery-summary",
        channel: "delivery" as const,
        customerId: "sensitive-customer",
        payments: [
          {
            id: "delivery-cash",
            method: "cash" as const,
            amount: 25,
            receivedAt: demoData.cashSession.openedAt,
          },
          {
            id: "delivery-pix",
            method: "pix" as const,
            amount: 10,
            receivedAt: demoData.cashSession.openedAt,
          },
        ],
      },
    ],
  };
  const scoped = scopeDataForRole(source, "cashier");
  const deliverySummary = scoped.orders.find((order) => order.id === "cash-delivery-summary");

  assert.deepEqual(scoped.users, []);
  assert.deepEqual(scoped.ingredients, []);
  assert.deepEqual(scoped.lots, []);
  assert.ok(scoped.orders.length > 0);
  assert.ok(deliverySummary);
  assert.equal(deliverySummary.customerId, undefined);
  assert.deepEqual(deliverySummary.items, []);
  assert.deepEqual(
    deliverySummary.payments.map((payment) => payment.method),
    ["cash"],
  );
  assert.ok(scoped.products.length > 0);
});

test("removes financial and customer details from kitchen payloads", () => {
  const activeOrder = {
    ...demoData.orders[0],
    id: "kitchen-order",
    status: "preparing" as const,
    paymentStatus: "paid" as const,
    customerId: "sensitive-customer",
  };
  const source = {
    ...demoData,
    orders: [...demoData.orders, activeOrder],
    productionTickets: [
      {
        id: "kitchen-ticket",
        unitId: activeOrder.unitId,
        orderId: activeOrder.id,
        preparationArea: "kitchen" as const,
        status: "preparing" as const,
        updatedAt: activeOrder.openedAt,
      },
    ],
  };
  const scoped = scopeDataForRole(source, "kitchen");

  assert.deepEqual(scoped.customers, []);
  assert.equal(
    scoped.orders.every((order) => order.payments.length === 0),
    true,
  );
  assert.equal(
    scoped.orders.every((order) => order.customerId === undefined),
    true,
  );
  assert.equal(scoped.cashSession.openingAmount, 0);
  assert.deepEqual(
    scoped.productionTickets.map((ticket) => ticket.id),
    ["kitchen-ticket"],
  );
});
