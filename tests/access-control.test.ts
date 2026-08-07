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
  assert.equal(canPerformMutation("cashier", "stock_adjustment"), false);
});

test("prevents managers from creating privileged accounts", () => {
  assert.equal(canAssignRole("manager", "cashier"), true);
  assert.equal(canAssignRole("manager", "owner"), false);
  assert.equal(canAssignRole("manager", "manager"), false);
  assert.equal(canAssignRole("owner", "manager"), true);
});

test("removes administrative and inventory data from cashier payloads", () => {
  const scoped = scopeDataForRole(demoData, "cashier");

  assert.deepEqual(scoped.users, []);
  assert.deepEqual(scoped.ingredients, []);
  assert.deepEqual(scoped.lots, []);
  assert.ok(scoped.orders.length > 0);
  assert.ok(scoped.products.length > 0);
});
