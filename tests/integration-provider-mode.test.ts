import assert from "node:assert/strict";
import test from "node:test";
import { IntegrationUnavailableError } from "../src/lib/integrations/contracts";
import { getFiscalProvider, MockFiscalProvider } from "../src/lib/integrations/focus-nfe";
import {
  getMercadoPagoPayment,
  getPaymentProvider,
  MockPaymentProvider,
} from "../src/lib/integrations/mercado-pago";
import { getWhatsAppProvider, MockWhatsAppProvider } from "../src/lib/integrations/whatsapp";

const managedEnvNames = [
  "NODE_ENV",
  "INTEGRATIONS_MODE",
  "FOCUS_NFE_TOKEN",
  "MERCADO_PAGO_ACCESS_TOKEN",
  "MERCADO_PAGO_WEBHOOK_SECRET",
  "WHATSAPP_ACCESS_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
] as const;

test("explicit mock mode never selects live integrations", { concurrency: false }, async () => {
  const previous = Object.fromEntries(managedEnvNames.map((name) => [name, process.env[name]]));

  try {
    Reflect.set(process.env, "NODE_ENV", "test");
    Reflect.set(process.env, "INTEGRATIONS_MODE", "mock");
    Reflect.set(process.env, "FOCUS_NFE_TOKEN", "live-focus-token");
    Reflect.set(process.env, "MERCADO_PAGO_ACCESS_TOKEN", "live-mercado-pago-token");
    Reflect.set(process.env, "MERCADO_PAGO_WEBHOOK_SECRET", "live-webhook-secret");
    Reflect.set(process.env, "WHATSAPP_ACCESS_TOKEN", "live-whatsapp-token");
    Reflect.set(process.env, "WHATSAPP_PHONE_NUMBER_ID", "123456");

    assert.ok(getFiscalProvider() instanceof MockFiscalProvider);
    assert.ok(getPaymentProvider() instanceof MockPaymentProvider);
    assert.ok(getWhatsAppProvider() instanceof MockWhatsAppProvider);
    await assert.rejects(() => getMercadoPagoPayment("123"), IntegrationUnavailableError);

    Reflect.set(process.env, "INTEGRATIONS_MODE", "live");
    Reflect.deleteProperty(process.env, "MERCADO_PAGO_WEBHOOK_SECRET");

    assert.throws(
      () => getPaymentProvider(),
      (error: unknown) =>
        error instanceof IntegrationUnavailableError &&
        error.message.includes("segredo de webhook"),
    );
  } finally {
    for (const name of managedEnvNames) {
      const value = previous[name];

      if (value === undefined) Reflect.deleteProperty(process.env, name);
      else Reflect.set(process.env, name, value);
    }
  }
});
