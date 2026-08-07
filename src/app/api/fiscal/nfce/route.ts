import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/access-control";
import { hasEnabledModule } from "@/lib/commercial-plans";
import { getFiscalProvider } from "@/lib/integrations/focus-nfe";
import {
  IntegrationUnavailableError,
  issueNfceSchema,
} from "@/lib/integrations/contracts";
import {
  parseJsonPayload,
  PayloadError,
  payloadErrorResponse,
} from "@/lib/security/request";
import { apiRateLimit, enforceRateLimit } from "@/lib/security/rate-limit";
import { AccessError, getAuthenticatedProfile } from "@/lib/supabase/access";
import { getOrderFinancialSnapshot } from "@/lib/supabase/order-finance";
import { getSupabaseAdmin } from "@/lib/supabase/server";

function money(value: number) {
  return Number(value.toFixed(2));
}

function itemKey(item: { sku: string; name: string; quantity: number; unitPrice: number }) {
  return `${item.sku}|${item.name}|${item.quantity}|${money(item.unitPrice)}`;
}

function paymentKey(payment: { method: string; amount: number }) {
  return `${payment.method}|${money(payment.amount)}`;
}

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, apiRateLimit("fiscal:nfce"));

  if (limited) return limited;

  let payload: unknown;

  try {
    payload = await parseJsonPayload(request, { maxBytes: 64 * 1024 });
  } catch (error) {
    if (error instanceof PayloadError) {
      return payloadErrorResponse(error);
    }

    throw error;
  }

  const parsed = issueNfceSchema.safeParse(payload);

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
      throw new AccessError("Perfil sem permissao para emitir NFC-e", 403);
    }
    if (parsed.data.unitId !== profile.unitId) {
      throw new AccessError("Pedido fora da unidade do usuario", 403);
    }

    const unit = await client
      .from("restaurant_units")
      .select("id, organization_id, fiscal_enabled")
      .eq("id", profile.unitId)
      .maybeSingle();

    if (unit.error) throw new Error("Configuracao fiscal indisponivel");
    if (!unit.data?.fiscal_enabled) {
      throw new AccessError("NFC-e nao esta habilitada para esta unidade", 403);
    }

    const organization = await client
      .from("organizations")
      .select("enabled_modules")
      .eq("id", String(unit.data.organization_id))
      .maybeSingle();
    const enabledModules = Array.isArray(organization.data?.enabled_modules)
      ? organization.data.enabled_modules.filter(
          (module): module is string => typeof module === "string",
        )
      : [];

    if (organization.error || !hasEnabledModule(enabledModules, "fiscal_nfce")) {
      throw new AccessError("Modulo fiscal nao contratado para esta organizacao", 403);
    }

    const order = await getOrderFinancialSnapshot(client, profile.unitId, parsed.data.orderId);

    if (order.status === "cancelled") {
      throw new AccessError("Pedido cancelado nao pode emitir NFC-e", 409);
    }
    if (Math.abs(order.total - parsed.data.total) > 0.009 || order.paid < order.total) {
      throw new AccessError("Total fiscal nao corresponde a um pedido quitado", 400);
    }

    const expectedItems = order.items
      .map((item) =>
        itemKey({
          sku: item.productId,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        }),
      )
      .sort();
    const receivedItems = parsed.data.items.map(itemKey).sort();
    const expectedPayments = order.payments
      .map((payment) => paymentKey(payment))
      .sort();
    const receivedPayments = parsed.data.payments.map(paymentKey).sort();

    if (
      JSON.stringify(expectedItems) !== JSON.stringify(receivedItems) ||
      JSON.stringify(expectedPayments) !== JSON.stringify(receivedPayments)
    ) {
      throw new AccessError("Itens ou pagamentos fiscais divergem do pedido", 400);
    }

    const reference = order.id;
    const existing = await client
      .from("fiscal_documents")
      .select("provider, status, reference, access_key, pdf_url, xml_url")
      .eq("order_id", order.id)
      .eq("reference", reference)
      .eq("status", "authorized")
      .limit(1)
      .maybeSingle();

    if (existing.error) throw new Error("Consulta fiscal indisponivel");
    if (existing.data) {
      return NextResponse.json({
        provider: existing.data.provider,
        status: existing.data.status,
        reference: existing.data.reference,
        accessKey: existing.data.access_key ?? undefined,
        pdfUrl: existing.data.pdf_url ?? undefined,
        xmlUrl: existing.data.xml_url ?? undefined,
      });
    }

    const result = await getFiscalProvider().issueNfce({
      ...parsed.data,
      unitId: profile.unitId,
      orderId: order.id,
      reference,
      customer: undefined,
      delivery: order.channel === "delivery",
      total: order.total,
    });
    const fiscalStatus = result.status === "queued" ? "pending" : result.status;
    const [documentWrite, orderWrite] = await Promise.all([
      client.from("fiscal_documents").insert({
        id: randomUUID(),
        order_id: order.id,
        provider: result.provider,
        status: fiscalStatus,
        reference,
        access_key: result.accessKey ?? null,
        pdf_url: result.pdfUrl ?? null,
        xml_url: result.xmlUrl ?? null,
        rejection_reason: result.rejectionReason ?? null,
      }),
      client.from("orders").update({ fiscal_status: fiscalStatus }).eq("id", order.id),
    ]);

    if (documentWrite.error || orderWrite.error) {
      throw new Error("Resultado fiscal nao foi persistido");
    }

    return NextResponse.json(result, {
      status: result.status === "rejected" ? 422 : 201,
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
            : "Nao foi possivel emitir a NFC-e",
      },
      { status },
    );
  }
}
