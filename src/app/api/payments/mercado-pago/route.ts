import { NextResponse } from "next/server";
import {
  createPaymentSchema,
  IntegrationUnavailableError,
} from "@/lib/integrations/contracts";
import { getPaymentProvider } from "@/lib/integrations/mercado-pago";
import {
  parseJsonPayload,
  PayloadError,
  payloadErrorResponse,
} from "@/lib/security/request";
import { apiRateLimit, enforceRateLimit } from "@/lib/security/rate-limit";
import { hasPermission } from "@/lib/access-control";
import { AccessError, getAuthenticatedProfile } from "@/lib/supabase/access";
import { getOrderFinancialSnapshot } from "@/lib/supabase/order-finance";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, apiRateLimit("payments:mercado-pago"));

  if (limited) return limited;

  let payload: unknown;

  try {
    payload = await parseJsonPayload(request, { maxBytes: 16 * 1024 });
  } catch (error) {
    if (error instanceof PayloadError) {
      return payloadErrorResponse(error);
    }

    throw error;
  }

  const parsed = createPaymentSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_payload", issues: parsed.error.flatten() },
      { status: 422 },
    );
  }

  try {
    const client = getSupabaseAdmin();
    const profile = await getAuthenticatedProfile(request, client);

    if (!hasPermission(profile.role, "manage_cash")) {
      throw new AccessError("Perfil sem permissao para criar cobrancas", 403);
    }
    if (parsed.data.unitId !== profile.unitId) {
      throw new AccessError("Pedido fora da unidade do usuario", 403);
    }

    const order = await getOrderFinancialSnapshot(client, profile.unitId, parsed.data.orderId);

    if (order.status === "cancelled" || order.status === "paid") {
      throw new AccessError("Pedido encerrado nao pode receber cobranca", 409);
    }
    if (order.due <= 0 || Math.abs(order.due - parsed.data.amount) > 0.009) {
      throw new AccessError(
        `Cobranca deve quitar o saldo de R$ ${order.due.toFixed(2)}`,
        400,
      );
    }

    const result = await getPaymentProvider().createPayment({
      ...parsed.data,
      unitId: profile.unitId,
      amount: order.due,
    });

    return NextResponse.json(result, {
      status: result.status === "rejected" ? 502 : 201,
    });
  } catch (error) {
    const status =
      error instanceof AccessError
        ? error.status
        : error instanceof IntegrationUnavailableError
          ? 503
          : 500;

    return NextResponse.json(
      {
        error:
          error instanceof AccessError || error instanceof IntegrationUnavailableError
            ? error.message
            : "Nao foi possivel criar a cobranca",
      },
      { status },
    );
  }
}
