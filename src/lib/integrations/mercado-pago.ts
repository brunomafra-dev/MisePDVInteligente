import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getServerEnv } from "@/lib/env/server";
import type { CreatePaymentInput, PaymentProvider, PaymentResult } from "./contracts";
import { IntegrationUnavailableError as UnavailableIntegration } from "./contracts";

export type MercadoPagoPayment = {
  id: string;
  status: string;
  externalReference?: string;
  amount: number;
  paymentMethodId?: string;
  paymentTypeId?: string;
  approvedAt?: string;
};

export function mercadoPagoIdempotencyKey(input: {
  unitId: string;
  orderId: string;
  method: string;
}) {
  return createHash("sha256")
    .update(`${input.unitId}:${input.orderId}:${input.method}`)
    .digest("hex");
}

export function verifyMercadoPagoWebhookSignature({
  dataId,
  requestId,
  signature,
  secret,
  now = Date.now(),
  toleranceMs = 15 * 60 * 1000,
}: {
  dataId: string;
  requestId: string;
  signature: string;
  secret: string;
  now?: number;
  toleranceMs?: number;
}) {
  const parts = Object.fromEntries(
    signature.split(",").map((part) => {
      const [key, ...value] = part.trim().split("=");

      return [key, value.join("=")];
    }),
  );
  const timestamp = parts.ts;
  const receivedHash = parts.v1;

  if (!timestamp || !receivedHash || !/^\d+$/.test(timestamp)) return false;

  const timestampNumber = Number(timestamp) * 1000;

  if (!Number.isFinite(timestampNumber) || Math.abs(now - timestampNumber) > toleranceMs) {
    return false;
  }

  const expectedHash = createHmac("sha256", secret)
    .update(`id:${dataId};request-id:${requestId};ts:${timestamp};`)
    .digest("hex");
  const expected = Buffer.from(expectedHash, "utf8");
  const received = Buffer.from(receivedHash, "utf8");

  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function getMercadoPagoPayment(paymentId: string): Promise<MercadoPagoPayment> {
  const env = getServerEnv();

  if (env.integrationsMode === "mock") {
    throw new UnavailableIntegration("Consulta real do Mercado Pago desativada no modo mock");
  }
  if (!env.mercadoPagoAccessToken) {
    throw new Error("Mercado Pago nao configurado");
  }

  const response = await fetch(
    `${env.mercadoPagoBaseUrl}/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: { Authorization: `Bearer ${env.mercadoPagoAccessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  );
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    throw new Error(`Mercado Pago HTTP ${response.status}`);
  }

  return {
    id: String(data.id ?? paymentId),
    status: String(data.status ?? "unknown"),
    externalReference:
      typeof data.external_reference === "string" ? data.external_reference : undefined,
    amount: Number(data.transaction_amount),
    paymentMethodId:
      typeof data.payment_method_id === "string" ? data.payment_method_id : undefined,
    paymentTypeId: typeof data.payment_type_id === "string" ? data.payment_type_id : undefined,
    approvedAt: typeof data.date_approved === "string" ? data.date_approved : undefined,
  };
}

export class MockPaymentProvider implements PaymentProvider {
  async createPayment(input: CreatePaymentInput): Promise<PaymentResult> {
    return {
      provider: "mock",
      status: "pending",
      externalId: `mock-mp-${input.orderId}`,
      qrCode: "00020101021226880014br.gov.bcb.pix",
      checkoutUrl: `/checkout/${input.orderId}`,
    };
  }
}

export class MercadoPagoProvider implements PaymentProvider {
  constructor(
    private readonly accessToken: string,
    private readonly baseUrl = "https://api.mercadopago.com",
  ) {}

  async createPayment(input: CreatePaymentInput): Promise<PaymentResult> {
    const idempotencyKey = mercadoPagoIdempotencyKey(input);
    const response = await fetch(`${this.baseUrl}/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        transaction_amount: input.amount,
        description: `Pedido Mise ${input.orderId}`,
        payment_method_id: "pix",
        payer: { email: input.customerEmail ?? "cliente@mise.local" },
        external_reference: input.orderId,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const providerStatus = typeof data.status === "string" ? data.status : "unknown";
    const status = !response.ok
      ? "rejected"
      : providerStatus === "approved"
        ? "approved"
        : providerStatus === "rejected" ||
            providerStatus === "cancelled" ||
            providerStatus === "refunded" ||
            providerStatus === "charged_back"
          ? "rejected"
          : "pending";
    const pointOfInteraction =
      data.point_of_interaction && typeof data.point_of_interaction === "object"
        ? (data.point_of_interaction as Record<string, unknown>)
        : null;
    const transactionData =
      pointOfInteraction?.transaction_data &&
      typeof pointOfInteraction.transaction_data === "object"
        ? (pointOfInteraction.transaction_data as Record<string, unknown>)
        : null;

    return {
      provider: "mercado-pago",
      status,
      externalId: String(data.id ?? `${input.orderId}-rejected`),
      qrCode: typeof transactionData?.qr_code === "string" ? transactionData.qr_code : undefined,
      checkoutUrl:
        typeof transactionData?.ticket_url === "string" ? transactionData.ticket_url : undefined,
    };
  }
}

export function getPaymentProvider(): PaymentProvider {
  const env = getServerEnv();

  if (env.integrationsMode === "mock") {
    if (process.env.NODE_ENV === "production") {
      throw new UnavailableIntegration("Integracoes simuladas nao podem rodar em producao");
    }

    return new MockPaymentProvider();
  }
  if (env.mercadoPagoAccessToken && env.mercadoPagoWebhookSecret) {
    return new MercadoPagoProvider(env.mercadoPagoAccessToken, env.mercadoPagoBaseUrl);
  }
  if (env.mercadoPagoAccessToken) {
    throw new UnavailableIntegration(
      "Mercado Pago exige token e segredo de webhook antes de criar cobrancas",
    );
  }

  throw new UnavailableIntegration("Integracao Mercado Pago nao configurada");
}
