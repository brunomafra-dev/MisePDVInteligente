import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const atomicOperations = readFileSync(
  "supabase/migrations/202608090004_atomic_operations.sql",
  "utf8",
);
const atomicDeliveryAndStock = readFileSync(
  "supabase/migrations/202608090005_atomic_delivery_and_stock.sql",
  "utf8",
);
const productionAreas = readFileSync(
  "supabase/migrations/202608090006_kds_production_areas.sql",
  "utf8",
);
const mutationRoute = readFileSync("src/app/api/mise/mutations/route.ts", "utf8");
const deliveryRoute = readFileSync("src/app/api/delivery/pizza-e-cia/orders/route.ts", "utf8");

test("routes critical restaurant writes through transactional database commands", () => {
  for (const command of [
    "create_order_atomic",
    "append_order_items_atomic",
    "settle_order_atomic",
    "complete_order_atomic",
    "open_cash_atomic",
    "close_cash_atomic",
    "adjust_stock_atomic",
    "advance_production_ticket_atomic",
  ]) {
    assert.match(mutationRoute, new RegExp(`client\\.rpc\\(\"${command}\"`));
  }

  assert.match(deliveryRoute, /client\.rpc\(\s*"create_delivery_order_atomic"/);
  assert.doesNotMatch(deliveryRoute, /Public delivery cleanup failed/);
});

test("transactional migrations lock contested rows and restrict RPC execution", () => {
  assert.match(atomicOperations, /for update;/i);
  assert.match(atomicOperations, /cash_session_id uuid references public\.cash_sessions/i);
  assert.match(atomicOperations, /create table if not exists public\.audit_events/i);
  assert.match(
    atomicOperations,
    /grant execute on function public\.settle_order_atomic[\s\S]+to service_role;/i,
  );
  assert.match(
    atomicOperations,
    /revoke all on function public\.create_order_atomic[\s\S]+from public, anon, authenticated;/i,
  );

  assert.match(atomicDeliveryAndStock, /pg_advisory_xact_lock/i);
  assert.match(atomicDeliveryAndStock, /for update/i);
  assert.match(
    atomicDeliveryAndStock,
    /grant execute on function public\.create_delivery_order_atomic[\s\S]+to service_role;/i,
  );

  assert.match(productionAreas, /unique \(order_id, preparation_area\)/i);
  assert.match(productionAreas, /orders_guard_production_completion/i);
  assert.match(
    productionAreas,
    /grant execute on function public\.advance_production_ticket_atomic[\s\S]+to service_role;/i,
  );
});
