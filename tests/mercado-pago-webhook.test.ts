import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  mercadoPagoIdempotencyKey,
  verifyMercadoPagoWebhookSignature,
} from "../src/lib/integrations/mercado-pago";

test("creates a stable Mercado Pago idempotency key within the provider limit", () => {
  const input = {
    unitId: "11111111-1111-4111-8111-111111111111",
    orderId: "22222222-2222-4222-8222-222222222222",
    method: "pix",
  };
  const key = mercadoPagoIdempotencyKey(input);

  assert.equal(key.length, 64);
  assert.equal(key, mercadoPagoIdempotencyKey(input));
  assert.notEqual(key, mercadoPagoIdempotencyKey({ ...input, orderId: input.unitId }));
});

test("validates Mercado Pago HMAC and rejects tampering or stale events", () => {
  const dataId = "123456789";
  const requestId = "request-123";
  const secret = "webhook-secret";
  const now = Date.UTC(2026, 7, 7, 12, 0, 0);
  const timestamp = String(Math.floor((now - 30_000) / 1000));
  const hash = createHmac("sha256", secret)
    .update(`id:${dataId};request-id:${requestId};ts:${timestamp};`)
    .digest("hex");
  const signature = `ts=${timestamp},v1=${hash}`;

  assert.equal(
    verifyMercadoPagoWebhookSignature({ dataId, requestId, signature, secret, now }),
    true,
  );
  assert.equal(
    verifyMercadoPagoWebhookSignature({
      dataId: "tampered",
      requestId,
      signature,
      secret,
      now,
    }),
    false,
  );
  assert.equal(
    verifyMercadoPagoWebhookSignature({
      dataId,
      requestId,
      signature,
      secret,
      now: now + 20 * 60 * 1000,
    }),
    false,
  );
});
