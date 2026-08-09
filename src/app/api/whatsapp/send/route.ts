import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/access-control";
import { hasEnabledModule } from "@/lib/commercial-plans";
import {
  IntegrationUnavailableError,
  whatsappOrderEventSchema,
} from "@/lib/integrations/contracts";
import { getWhatsAppProvider } from "@/lib/integrations/whatsapp";
import { normalizeDeliveryPhone } from "@/features/delivery-proprio/catalog";
import { parseJsonPayload, PayloadError, payloadErrorResponse } from "@/lib/security/request";
import { apiRateLimit, enforceRateLimit } from "@/lib/security/rate-limit";
import { AccessError, getAuthenticatedProfile } from "@/lib/supabase/access";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const eventLabel: Record<string, string> = {
  pending_confirmation: "Recebido",
  new: "Confirmado",
  preparing: "Em preparo",
  ready: "Pronto",
  delivered: "Entregue",
  paid: "Pagamento confirmado",
  cancelled: "Cancelado",
};

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, apiRateLimit("whatsapp:send"));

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

  const parsed = whatsappOrderEventSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_payload", issues: parsed.error.flatten() },
      { status: 422 },
    );
  }

  try {
    const client = getSupabaseAdmin();
    const profile = await getAuthenticatedProfile(request, client);

    if (profile.unitId !== parsed.data.unitId) {
      throw new AccessError("Usuario sem acesso a esta unidade", 403);
    }
    if (!hasPermission(profile.role, "manage_delivery_orders")) {
      throw new AccessError("Perfil sem permissao para enviar mensagens de delivery", 403);
    }

    const unit = await client
      .from("restaurant_units")
      .select("organization_id")
      .eq("id", profile.unitId)
      .maybeSingle();
    const organization = unit.data
      ? await client
          .from("organizations")
          .select("enabled_modules")
          .eq("id", String(unit.data.organization_id))
          .maybeSingle()
      : null;
    const enabledModules = Array.isArray(organization?.data?.enabled_modules)
      ? organization.data.enabled_modules.filter(
          (module): module is string => typeof module === "string",
        )
      : [];

    if (unit.error || organization?.error || !hasEnabledModule(enabledModules, "whatsapp_status")) {
      throw new AccessError("Modulo WhatsApp nao contratado para esta organizacao", 403);
    }

    const order = await client
      .from("orders")
      .select("id, code, channel, status")
      .eq("id", parsed.data.orderId)
      .eq("unit_id", profile.unitId)
      .maybeSingle();

    if (order.error || !order.data) {
      throw new AccessError("Pedido de delivery nao encontrado", 404);
    }
    if (order.data.channel !== "delivery") {
      throw new AccessError("WhatsApp de status e exclusivo para delivery", 400);
    }
    if (
      order.data.status !== parsed.data.event &&
      !(parsed.data.event === "delivered" && order.data.status === "paid")
    ) {
      throw new AccessError("Status do pedido mudou; atualize a tela antes de enviar", 409);
    }

    const detail = await client
      .from("delivery_order_details")
      .select("phone, whatsapp_opt_in")
      .eq("order_id", order.data.id)
      .maybeSingle();

    if (detail.error || !detail.data) {
      throw new AccessError("Contato do delivery nao encontrado", 404);
    }
    if (!detail.data.whatsapp_opt_in) {
      throw new AccessError("Cliente nao autorizou avisos por WhatsApp", 403);
    }

    const recipient = normalizeDeliveryPhone(String(detail.data.phone));

    if (!/^55\d{10,11}$/.test(recipient)) {
      throw new AccessError("WhatsApp do cliente possui formato invalido", 400);
    }

    const templateName = "pedido_status_delivery";
    const template = await client
      .from("whatsapp_templates")
      .select("id, category")
      .eq("unit_id", profile.unitId)
      .eq("name", templateName)
      .eq("status", "approved")
      .maybeSingle();

    if (template.error || !template.data || template.data.category !== "utility") {
      throw new AccessError("Template utilitario nao aprovado para esta unidade", 403);
    }

    const result = await getWhatsAppProvider().sendTemplate({
      unitId: profile.unitId,
      to: recipient,
      templateName,
      parameters: {
        codigo: String(order.data.code),
        status: eventLabel[parsed.data.event],
      },
    });

    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    const status =
      error instanceof AccessError
        ? error.status
        : error instanceof IntegrationUnavailableError
          ? 503
          : 500;

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Nao foi possivel enviar WhatsApp",
      },
      { status },
    );
  }
}
