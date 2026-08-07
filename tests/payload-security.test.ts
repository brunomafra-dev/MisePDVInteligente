import assert from "node:assert/strict";
import test from "node:test";
import { parseJsonPayload, PayloadError } from "../src/lib/security/request";
import { sanitizeText } from "../src/lib/security/sanitize";
import { miseMutationSchema } from "../src/lib/mise-mutations";

test("rejects oversized JSON payloads before parsing", async () => {
  const request = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ value: "x".repeat(64) }),
  });

  await assert.rejects(
    () => parseJsonPayload(request, { maxBytes: 16 }),
    (error) => error instanceof PayloadError && error.status === 413,
  );
});

test("rejects malformed JSON payloads", async () => {
  const request = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{bad-json",
  });

  await assert.rejects(
    () => parseJsonPayload(request, { maxBytes: 1024 }),
    (error) => error instanceof PayloadError && error.status === 400,
  );
});

test("rejects non JSON content types", async () => {
  const request = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "{}",
  });

  await assert.rejects(
    () => parseJsonPayload(request, { maxBytes: 1024 }),
    (error) => error instanceof PayloadError && error.status === 415,
  );
});

test("sanitizes text by trimming whitespace and control characters", () => {
  assert.equal(sanitizeText("  Mesa\u0000   10  "), "Mesa 10");
});

test("sanitizes mutation strings during schema parsing", () => {
  const parsed = miseMutationSchema.parse({
    type: "create_product",
    product: {
      id: "00000000-0000-4000-8000-000000000001",
      unitId: "00000000-0000-4000-8000-000000000101",
      name: "  Pizza\u0000   Especial  ",
      category: "  Pizzas  ",
      price: 59.9,
      active: true,
      preparationArea: "kitchen",
    },
  });

  assert.equal(parsed.type, "create_product");
  assert.equal(parsed.product.name, "Pizza Especial");
  assert.equal(parsed.product.category, "Pizzas");
});

test("rejects commercial plan changes from unit settings payloads", () => {
  const parsed = miseMutationSchema.safeParse({
    type: "update_unit_settings",
    organization: {
      id: "00000000-0000-4000-8000-000000000001",
      name: "Bistrô Alameda",
      planCode: "operation",
      planPrice: 89.9,
    },
    unit: {
      id: "00000000-0000-4000-8000-000000000101",
      organizationId: "00000000-0000-4000-8000-000000000001",
      name: "Bistrô Alameda Centro",
      city: "Cidade demonstrativa",
      neighborhood: "Centro",
      fiscalEnabled: true,
    },
  });

  assert.equal(parsed.success, false);
});

test("rejects non-numeric or oversized internal order codes", () => {
  const mutation = {
    type: "create_order",
    order: {
      id: "00000000-0000-4000-8000-000000000901",
      unitId: "00000000-0000-4000-8000-000000000101",
      code: "NaN",
      channel: "counter",
      status: "new",
      openedAt: new Date().toISOString(),
      items: [
        {
          id: "00000000-0000-4000-8000-000000000902",
          productId: "00000000-0000-4000-8000-000000000301",
          quantity: 1,
        },
      ],
      deliveryFee: 0,
      discount: 0,
      payments: [],
      fiscalStatus: "disabled",
      whatsappStatus: "not_sent",
    },
    movements: [],
  };

  assert.equal(miseMutationSchema.safeParse(mutation).success, false);
  assert.equal(
    miseMutationSchema.safeParse({
      ...mutation,
      order: { ...mutation.order, code: "1234567890123456789" },
    }).success,
    false,
  );
  assert.equal(
    miseMutationSchema.safeParse({
      ...mutation,
      order: { ...mutation.order, code: "102" },
    }).success,
    true,
  );
});
