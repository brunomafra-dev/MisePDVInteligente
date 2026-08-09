import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env/server";
import {
  getMercadoPagoPayment,
  verifyMercadoPagoWebhookSignature,
} from "@/lib/integrations/mercado-pago";
import { parseJsonPayload, PayloadError, payloadErrorResponse } from "@/lib/security/request";
import { apiRateLimit, enforceRateLimit } from "@/lib/security/rate-limit";
import { getOrderFinancialSnapshot } from "@/lib/supabase/order-finance";
import { getSupabaseAdmin } from "@/lib/supabase/server";

function deterministicPaymentId(externalId: string) {
  const hash = createHash("sha256").update(`mercado-pago:${externalId}`).digest("hex");
  const chars = hash.slice(0, 32).split("");

  chars[12] = "4";
  chars[16] = ["8", "9", "a", "b"][Number.parseInt(chars[16], 16) % 4];
  const value = chars.join("");

  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function paymentMethod(paymentMethodId?: string, paymentTypeId?: string) {
  if (paymentMethodId === "pix") return "pix";
  if (paymentTypeId === "credit_card") return "credit";
  if (paymentTypeId === "debit_card") return "debit";

  return "online";
}

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, apiRateLimit("payments:mercado-pago:webhook"));

  if (limited) return limited;

  try {
    await parseJsonPayload(request, { maxBytes: 64 * 1024 });
  } catch (error) {
    if (error instanceof PayloadError) {
      return payloadErrorResponse(error);
    }

    throw error;
  }

  const env = getServerEnv();

  if (env.integrationsMode === "mock") {
    return NextResponse.json({ error: "webhook_disabled_in_mock_mode" }, { status: 503 });
  }
  if (!env.mercadoPagoWebhookSecret || !env.mercadoPagoAccessToken) {
    return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
  }

  const url = new URL(request.url);
  const dataId = url.searchParams.get("data.id") ?? "";
  const requestId = request.headers.get("x-request-id") ?? "";
  const signature = request.headers.get("x-signature") ?? "";

  if (
    !dataId ||
    !requestId ||
    !signature ||
    !verifyMercadoPagoWebhookSignature({
      dataId,
      requestId,
      signature,
      secret: env.mercadoPagoWebhookSecret,
    })
  ) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  try {
    const providerPayment = await getMercadoPagoPayment(dataId);

    if (providerPayment.status !== "approved") {
      return NextResponse.json({
        ok: true,
        processed: false,
        paymentId: providerPayment.id,
        status: providerPayment.status,
      });
    }

    const orderId = providerPayment.externalReference;

    if (
      !orderId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)
    ) {
      return NextResponse.json({ error: "invalid_external_reference" }, { status: 422 });
    }
    if (!Number.isFinite(providerPayment.amount) || providerPayment.amount <= 0) {
      return NextResponse.json({ error: "invalid_payment_amount" }, { status: 422 });
    }

    const client = getSupabaseAdmin();
    const orderResult = await client
      .from("orders")
      .select("id, unit_id, table_id, status, payment_status")
      .eq("id", orderId)
      .maybeSingle();

    if (orderResult.error) throw new Error("Pedido do pagamento indisponivel");
    if (!orderResult.data) {
      return NextResponse.json({ error: "order_not_found" }, { status: 404 });
    }
    if (orderResult.data.status === "cancelled") {
      return NextResponse.json({ error: "order_cancelled" }, { status: 409 });
    }

    const externalId = providerPayment.id;
    let existing = await client
      .from("payments")
      .select("id, order_id")
      .eq("external_id", externalId)
      .limit(1)
      .maybeSingle();

    if (existing.error) throw new Error("Consulta de idempotencia indisponivel");
    if (existing.data && existing.data.order_id !== orderId) {
      return NextResponse.json({ error: "payment_order_mismatch" }, { status: 409 });
    }

    if (!existing.data) {
      const beforePayment = await getOrderFinancialSnapshot(
        client,
        String(orderResult.data.unit_id),
        orderId,
      );

      if (Math.abs(beforePayment.due - providerPayment.amount) > 0.009) {
        return NextResponse.json({ error: "payment_amount_mismatch" }, { status: 409 });
      }

      const insert = await client.from("payments").insert({
        id: deterministicPaymentId(externalId),
        order_id: orderId,
        method: paymentMethod(providerPayment.paymentMethodId, providerPayment.paymentTypeId),
        amount: providerPayment.amount,
        external_id: externalId,
        received_at: providerPayment.approvedAt ?? new Date().toISOString(),
      });

      if (insert.error) {
        existing = await client
          .from("payments")
          .select("id, order_id")
          .eq("id", deterministicPaymentId(externalId))
          .maybeSingle();

        if (existing.error || existing.data?.order_id !== orderId) {
          throw new Error("Pagamento aprovado nao foi persistido");
        }
      }
    }

    const afterPayment = await getOrderFinancialSnapshot(
      client,
      String(orderResult.data.unit_id),
      orderId,
    );

    if (afterPayment.due > 0) {
      return NextResponse.json({ error: "order_balance_remaining" }, { status: 409 });
    }

    const orderWrite = await client
      .from("orders")
      .update({
        payment_status: "paid",
        status: ["ready", "delivered"].includes(orderResult.data.status)
          ? "paid"
          : orderResult.data.status,
        closed_at: ["ready", "delivered"].includes(orderResult.data.status)
          ? (providerPayment.approvedAt ?? new Date().toISOString())
          : null,
      })
      .eq("id", orderId);

    if (orderWrite.error) throw new Error("Pedido pago nao foi finalizado");

    if (orderResult.data.table_id && ["ready", "delivered"].includes(orderResult.data.status)) {
      const tableWrite = await client
        .from("dining_tables")
        .update({ status: "free" })
        .eq("id", String(orderResult.data.table_id))
        .eq("unit_id", String(orderResult.data.unit_id));

      if (tableWrite.error) throw new Error("Mesa do pedido nao foi liberada");
    }

    return NextResponse.json({
      ok: true,
      processed: true,
      duplicate: Boolean(existing.data),
      paymentId: externalId,
      orderId,
    });
  } catch (error) {
    console.error("Mercado Pago webhook failed", error);

    return NextResponse.json({ error: "webhook_processing_failed" }, { status: 500 });
  }
}
