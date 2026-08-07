import type { SupabaseClient } from "@supabase/supabase-js";
import { canAssignRole, hasPermission, type Permission } from "@/lib/access-control";
import { miseMutationSchema, type MiseMutation } from "@/lib/mise-mutations";
import {
  AccessError,
  canPerform,
  getAuthenticatedProfile,
  type AuthenticatedProfile,
} from "@/lib/supabase/access";
import { parseJsonPayload, PayloadError, payloadErrorResponse } from "@/lib/security/request";
import { apiRateLimit, enforceRateLimit } from "@/lib/security/rate-limit";
import { hasEnabledModule, hasPlanFeature, type PlanFeature } from "@/lib/commercial-plans";
import { buildPizzaDetails } from "@/lib/pizza-menu";
import { getOrderFinancialSnapshot } from "@/lib/supabase/order-finance";
import { buildAutomaticStockMovements } from "@/lib/supabase/order-stock";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type DbLot = {
  id: string;
  quantity: number | string;
};

function orderRow(order: MiseMutation & { type: "create_order" }) {
  return {
    id: order.order.id,
    unit_id: order.order.unitId,
    code: order.order.code,
    channel: order.order.channel,
    status: "new",
    table_id: order.order.tableId ?? null,
    customer_id: order.order.customerId ?? null,
    delivery_fee: order.order.channel === "delivery" ? order.order.deliveryFee : 0,
    discount: order.order.discount,
    fiscal_status: order.order.fiscalStatus,
    whatsapp_status: "not_sent",
    opened_at: new Date().toISOString(),
  };
}

async function orderItemRows(
  client: SupabaseClient,
  unitId: string,
  orderId: string,
  items: Extract<MiseMutation, { type: "append_order_items" }>["items"],
) {
  const productIds = [...new Set(items.map((item) => item.productId))];
  const products = (await must(
    "order item prices",
    client.from("products").select("id, name, price").eq("unit_id", unitId).in("id", productIds),
  )) as Array<{ id: string; name: string; price: number | string }>;
  const productById = new Map(products.map((product) => [product.id, product]));

  if (productById.size !== productIds.length) {
    throw new AccessError("Produto nao pertence a unidade do usuario", 403);
  }

  return items.map((item) => {
    const product = productById.get(item.productId);

    if (!product) {
      throw new AccessError("Produto nao pertence a unidade do usuario", 403);
    }

    if (item.configuration?.type === "pizza") {
      const details = buildPizzaDetails(item.configuration);

      if (!details || product.name !== details.baseProductName) {
        throw new AccessError("Configuracao de pizza invalida", 400);
      }

      return {
        id: item.id,
        order_id: orderId,
        product_id: item.productId,
        quantity: item.quantity,
        custom_name: details.name,
        unit_price: details.unitPrice,
        notes: details.notes,
      };
    }

    if (item.name !== undefined || item.unitPrice !== undefined) {
      throw new AccessError("Item personalizado precisa de configuracao valida", 400);
    }

    return {
      id: item.id,
      order_id: orderId,
      product_id: item.productId,
      quantity: item.quantity,
      custom_name: null,
      unit_price: Number(product.price),
      notes: item.notes ?? null,
    };
  });
}

function movementRows(movements: Extract<MiseMutation, { type: "create_order" }>["movements"]) {
  return movements.map((movement) => ({
    id: movement.id,
    unit_id: movement.unitId,
    ingredient_id: movement.ingredientId,
    order_id: movement.orderId ?? null,
    type: movement.type,
    quantity: movement.quantity,
    cost_impact: movement.costImpact,
    reason: movement.reason,
    created_at: movement.createdAt,
  }));
}

function paymentRow(
  payment: Extract<MiseMutation, { type: "pay_order" }>["payment"],
  orderId: string,
  receivedAt: string,
) {
  return {
    id: payment.id,
    order_id: orderId,
    method: payment.method,
    amount: payment.amount,
    external_id: null,
    received_at: receivedAt,
  };
}

function lotRow(lot: NonNullable<Extract<MiseMutation, { type: "stock_adjustment" }>["lot"]>) {
  return {
    id: lot.id,
    ingredient_id: lot.ingredientId,
    supplier: lot.supplier,
    batch_code: lot.batchCode,
    quantity: lot.quantity,
    expires_at: lot.expiresAt,
    received_at: lot.receivedAt,
  };
}

function organizationSettingsRow(
  organization: Extract<MiseMutation, { type: "update_unit_settings" }>["organization"],
) {
  return {
    name: organization.name,
  };
}

function unitSettingsRow(unit: Extract<MiseMutation, { type: "update_unit_settings" }>["unit"]) {
  return {
    name: unit.name,
    city: unit.city,
    neighborhood: unit.neighborhood,
  };
}

function ingredientRow(
  ingredient: Extract<MiseMutation, { type: "create_ingredient" }>["ingredient"],
) {
  return {
    id: ingredient.id,
    unit_id: ingredient.unitId,
    name: ingredient.name,
    measure: ingredient.measure,
    average_cost: ingredient.averageCost,
    minimum_stock: ingredient.minimumStock,
  };
}

function userProfileRow(
  profile: Extract<MiseMutation, { type: "create_user_profile" }>["profile"],
  authUserId: string,
) {
  return {
    id: profile.id,
    auth_user_id: authUserId,
    unit_id: profile.unitId,
    name: profile.name,
    role: profile.role,
  };
}

function deliveryAvailabilityRow(
  availability: Extract<
    MiseMutation,
    { type: "update_delivery_item_availability" }
  >["availability"],
) {
  return {
    id: availability.id,
    unit_id: availability.unitId,
    item_id: availability.itemId,
    available: availability.available,
    updated_at: availability.updatedAt,
  };
}

async function must<T>(label: string, query: PromiseLike<{ data: T; error: unknown }>) {
  const { data, error } = await query;

  if (error) {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === "object" && error && "message" in error
          ? String(error.message)
          : "erro desconhecido";

    throw new Error(`${label}: ${message}`);
  }

  return data;
}

function ensureUnit(unitId: string, profile: AuthenticatedProfile) {
  if (unitId !== profile.unitId) {
    throw new AccessError("Operacao fora da unidade do usuario", 403);
  }
}

function channelPermission(channel: string): Permission {
  if (channel === "table") return "manage_table_orders";
  if (channel === "delivery") return "manage_delivery_orders";

  return "manage_counter_orders";
}

function requireChannelAccess(profile: AuthenticatedProfile, channel: string) {
  if (!hasPermission(profile.role, channelPermission(channel))) {
    throw new AccessError("Perfil sem permissao para este canal de venda", 403);
  }
}

const allowedOrderTransitions: Record<string, readonly string[]> = {
  pending_confirmation: ["new", "cancelled"],
  new: ["preparing"],
  preparing: ["ready"],
  ready: ["delivered"],
  delivered: [],
  paid: [],
  cancelled: [],
};

function assertOrderTransition(
  currentStatus: string,
  nextStatus: string,
  profile: AuthenticatedProfile,
) {
  if (currentStatus === nextStatus) return;

  if (nextStatus === "paid") {
    throw new AccessError("Use o recebimento para marcar um pedido como pago", 409);
  }

  if (!(allowedOrderTransitions[currentStatus] ?? []).includes(nextStatus)) {
    throw new AccessError(`Transicao de pedido invalida: ${currentStatus} -> ${nextStatus}`, 409);
  }

  if (
    profile.role === "kitchen" &&
    !(
      (currentStatus === "new" && nextStatus === "preparing") ||
      (currentStatus === "preparing" && nextStatus === "ready")
    )
  ) {
    throw new AccessError("Cozinha so pode avancar o fluxo de producao", 403);
  }
}

async function assertRows(
  client: SupabaseClient,
  label: string,
  table: string,
  column: string,
  ids: string[],
  profile: AuthenticatedProfile,
) {
  const uniqueIds = [...new Set(ids)];

  if (uniqueIds.length === 0) return;

  const rows = (await must(
    label,
    client.from(table).select("id").in(column, uniqueIds).eq("unit_id", profile.unitId),
  )) as Array<{ id: string }>;

  if (rows.length !== uniqueIds.length) {
    throw new AccessError("Registro nao pertence a unidade do usuario", 403);
  }
}

async function assertOrderAccess(
  client: SupabaseClient,
  orderId: string,
  profile: AuthenticatedProfile,
) {
  const rows = (await must(
    "orders access",
    client
      .from("orders")
      .select("id, channel, status, table_id, code")
      .eq("id", orderId)
      .eq("unit_id", profile.unitId),
  )) as Array<{
    id: string;
    channel: string;
    status: string;
    table_id: string | null;
    code: string;
  }>;

  if (rows.length !== 1) {
    throw new AccessError("Pedido nao pertence a unidade do usuario", 403);
  }

  return rows[0];
}

async function getCommercialState(client: SupabaseClient, unitId: string) {
  const units = (await must(
    "unit commercial state",
    client.from("restaurant_units").select("id, organization_id, fiscal_enabled").eq("id", unitId),
  )) as Array<{
    id: string;
    organization_id: string;
    fiscal_enabled: boolean | null;
  }>;

  if (units.length !== 1) {
    throw new AccessError("Unidade comercial indisponivel", 403);
  }

  const organizations = (await must(
    "organization commercial state",
    client.from("organizations").select("id, plan_code").eq("id", units[0].organization_id),
  )) as Array<{ id: string; plan_code: string | null }>;

  if (organizations.length !== 1) {
    throw new AccessError("Plano comercial indisponivel", 403);
  }

  const planCode = organizations[0].plan_code === "operation" ? "operation" : "essential";
  const { data: modulesRow } = await client
    .from("organizations")
    .select("enabled_modules")
    .eq("id", units[0].organization_id)
    .maybeSingle();
  const enabledModules =
    modulesRow &&
    typeof modulesRow === "object" &&
    "enabled_modules" in modulesRow &&
    Array.isArray(modulesRow.enabled_modules)
      ? modulesRow.enabled_modules.filter((item): item is string => typeof item === "string")
      : [];

  return {
    fiscalEnabled: Boolean(units[0].fiscal_enabled),
    enabledModules,
    planCode,
  };
}

function requirePlanFeature(planCode: string, feature: PlanFeature, message: string) {
  if (!hasPlanFeature(planCode, feature)) {
    throw new AccessError(message, 403);
  }
}

function requireDeliveryAccess(commercialState: { planCode: string; enabledModules: string[] }) {
  if (
    !hasPlanFeature(commercialState.planCode, "internalDelivery") &&
    !hasEnabledModule(commercialState.enabledModules, "delivery_site")
  ) {
    throw new AccessError("Delivery proprio nao esta liberado neste plano", 403);
  }
}

async function requireOpenCash(client: SupabaseClient, unitId: string) {
  const sessions = (await must(
    "open cash session",
    client.from("cash_sessions").select("id").eq("unit_id", unitId).eq("status", "open").limit(1),
  )) as Array<{ id: string }>;

  if (sessions.length !== 1) {
    throw new AccessError("Abra o caixa antes de vender ou receber", 409);
  }
}

async function requireAvailableTable(
  client: SupabaseClient,
  tableId: string,
  profile: AuthenticatedProfile,
) {
  const table = (await must(
    "table availability",
    client
      .from("dining_tables")
      .select("id, status")
      .eq("id", tableId)
      .eq("unit_id", profile.unitId)
      .maybeSingle(),
  )) as { id: string; status: string } | null;

  if (!table) {
    throw new AccessError("Mesa nao pertence a unidade do usuario", 403);
  }
  if (table.status !== "free") {
    throw new AccessError("Mesa ja esta ocupada", 409);
  }

  const activeOrders = (await must(
    "table active orders",
    client
      .from("orders")
      .select("id")
      .eq("unit_id", profile.unitId)
      .eq("table_id", tableId)
      .in("status", ["pending_confirmation", "new", "preparing", "ready", "delivered"])
      .limit(1),
  )) as Array<{ id: string }>;

  if (activeOrders.length > 0) {
    throw new AccessError("Mesa ja possui uma comanda ativa", 409);
  }
}

async function assertRecipeAccess(
  client: SupabaseClient,
  mutation: Extract<MiseMutation, { type: "create_recipe_item" }>,
  profile: AuthenticatedProfile,
) {
  await assertRows(
    client,
    "recipe product access",
    "products",
    "id",
    [mutation.recipeItem.productId],
    profile,
  );
  await assertRows(
    client,
    "recipe ingredient access",
    "ingredients",
    "id",
    [mutation.recipeItem.ingredientId],
    profile,
  );
}

async function authorizeMutation(
  client: SupabaseClient,
  mutation: MiseMutation,
  profile: AuthenticatedProfile,
) {
  if (!canPerform(profile.role, mutation.type)) {
    throw new AccessError("Perfil sem permissao para esta operacao", 403);
  }

  const commercialState = await getCommercialState(client, profile.unitId);

  switch (mutation.type) {
    case "create_order": {
      ensureUnit(mutation.order.unitId, profile);
      requireChannelAccess(profile, mutation.order.channel);
      if (mutation.order.status !== "new" || mutation.order.payments.length > 0) {
        throw new AccessError("Novo pedido deve iniciar aberto e sem pagamentos", 400);
      }
      if (mutation.order.discount > 0 && profile.role !== "owner" && profile.role !== "manager") {
        throw new AccessError("Desconto exige perfil de gerente ou dono", 403);
      }
      if (mutation.order.fiscalStatus !== "disabled" && mutation.order.fiscalStatus !== "pending") {
        throw new AccessError("Novo pedido nao pode iniciar com status fiscal concluido", 400);
      }
      if (mutation.order.channel === "table") {
        if (!mutation.order.tableId) {
          throw new AccessError("Pedido de mesa exige uma mesa", 400);
        }

        await requireAvailableTable(client, mutation.order.tableId, profile);
      } else if (mutation.order.tableId) {
        throw new AccessError("Somente pedido de mesa pode informar mesa", 400);
      }
      if (mutation.order.channel !== "delivery" && mutation.order.deliveryFee !== 0) {
        throw new AccessError("Taxa de entrega so pode ser usada no delivery", 400);
      }
      if (mutation.order.channel === "delivery") {
        requireDeliveryAccess(commercialState);
      } else {
        await requireOpenCash(client, profile.unitId);
      }
      if (mutation.order.fiscalStatus !== "disabled" && !commercialState.fiscalEnabled) {
        throw new AccessError("Fiscal NFC-e nao esta habilitado para esta unidade", 403);
      }
      await assertRows(
        client,
        "order product access",
        "products",
        "id",
        mutation.order.items.map((item) => item.productId),
        profile,
      );
      if (mutation.order.tableId) {
        await assertRows(
          client,
          "order table access",
          "dining_tables",
          "id",
          [mutation.order.tableId],
          profile,
        );
      }
      if (mutation.order.customerId) {
        await assertRows(
          client,
          "order customer access",
          "customers",
          "id",
          [mutation.order.customerId],
          profile,
        );
      }
      break;
    }
    case "append_order_items": {
      const order = await assertOrderAccess(client, mutation.orderId, profile);
      requireChannelAccess(profile, order.channel);
      if (!(order.status === "new" || order.status === "preparing")) {
        throw new AccessError("Pedido encerrado nao aceita novos itens", 409);
      }
      if (order.channel === "delivery") {
        requireDeliveryAccess(commercialState);
      } else {
        await requireOpenCash(client, profile.unitId);
      }
      await assertRows(
        client,
        "append product access",
        "products",
        "id",
        mutation.items.map((item) => item.productId),
        profile,
      );
      break;
    }
    case "update_order_status": {
      const order = await assertOrderAccess(client, mutation.orderId, profile);

      if (!hasPermission(profile.role, "manage_kitchen")) {
        requireChannelAccess(profile, order.channel);
      }

      if (mutation.status === "paid") {
        if (!hasPermission(profile.role, "manage_cash")) {
          throw new AccessError("Somente o caixa pode encerrar um pedido sem saldo", 403);
        }
        if (order.status === "paid" || order.status === "cancelled") {
          throw new AccessError("Pedido ja esta encerrado", 409);
        }

        await requireOpenCash(client, profile.unitId);
        const financial = await getOrderFinancialSnapshot(client, profile.unitId, mutation.orderId);

        if (financial.due > 0.009) {
          throw new AccessError("Use o recebimento para encerrar um pedido com saldo", 409);
        }

        break;
      }

      if (
        order.channel !== "delivery" &&
        (mutation.status === "preparing" || mutation.status === "ready")
      ) {
        requirePlanFeature(
          commercialState.planCode,
          "kds",
          "KDS/cozinha nao esta liberado neste plano",
        );
      }
      assertOrderTransition(order.status, mutation.status, profile);
      break;
    }
    case "update_whatsapp_status": {
      const order = await assertOrderAccess(client, mutation.orderId, profile);
      if (order.channel !== "delivery") {
        throw new AccessError("WhatsApp de status e exclusivo para pedidos delivery", 400);
      }
      requireChannelAccess(profile, order.channel);
      requireDeliveryAccess(commercialState);
      break;
    }
    case "update_delivery_item_availability": {
      ensureUnit(mutation.availability.unitId, profile);
      requireDeliveryAccess(commercialState);
      break;
    }
    case "pay_order": {
      const order = await assertOrderAccess(client, mutation.orderId, profile);
      requireChannelAccess(profile, order.channel);
      await requireOpenCash(client, profile.unitId);
      if (order.channel === "delivery" && order.status !== "delivered") {
        throw new AccessError(
          "Recebimento manual do delivery so pode ser registrado depois da entrega",
          409,
        );
      }
      const existingPayment = (await must(
        "payment idempotency",
        client
          .from("payments")
          .select("id, order_id, amount, method")
          .eq("id", mutation.payment.id)
          .maybeSingle(),
      )) as { id: string; order_id: string; amount: number | string; method: string } | null;

      if (existingPayment) {
        if (
          existingPayment.order_id !== mutation.orderId ||
          Math.abs(Number(existingPayment.amount) - mutation.payment.amount) > 0.009 ||
          existingPayment.method !== mutation.payment.method
        ) {
          throw new AccessError("Identificador de pagamento ja utilizado", 409);
        }
      } else {
        const financial = await getOrderFinancialSnapshot(client, profile.unitId, mutation.orderId);

        if (order.status === "cancelled" || order.status === "paid") {
          throw new AccessError("Pedido encerrado nao pode receber pagamento", 409);
        }
        if (financial.due <= 0) {
          throw new AccessError("Pedido nao possui saldo pendente", 409);
        }
        if (Math.abs(financial.due - mutation.payment.amount) > 0.009) {
          throw new AccessError(
            `Pagamento deve quitar o saldo de R$ ${financial.due.toFixed(2)}`,
            400,
          );
        }
      }

      if ((order.table_id ?? undefined) !== mutation.tableId) {
        throw new AccessError("Mesa informada nao corresponde ao pedido", 400);
      }
      if (mutation.tableId) {
        await assertRows(
          client,
          "payment table access",
          "dining_tables",
          "id",
          [mutation.tableId],
          profile,
        );
      }
      break;
    }
    case "open_cash": {
      ensureUnit(mutation.cashSession.unitId, profile);
      const sessions = (await must(
        "cash session opening",
        client
          .from("cash_sessions")
          .select("id")
          .eq("unit_id", profile.unitId)
          .eq("status", "open")
          .limit(1),
      )) as Array<{ id: string }>;

      if (sessions.length > 0) {
        throw new AccessError("Ja existe um caixa aberto nesta unidade", 409);
      }
      break;
    }
    case "close_cash": {
      const rows = (await must(
        "cash session access",
        client
          .from("cash_sessions")
          .select("id, status")
          .eq("id", mutation.cashSessionId)
          .eq("unit_id", profile.unitId),
      )) as Array<{ id: string; status: string }>;

      if (rows.length !== 1) {
        throw new AccessError("Caixa nao pertence a unidade do usuario", 403);
      }
      if (rows[0].status !== "open") {
        throw new AccessError("Caixa ja esta fechado", 409);
      }
      break;
    }
    case "create_product": {
      ensureUnit(mutation.product.unitId, profile);
      break;
    }
    case "create_recipe_item": {
      requirePlanFeature(
        commercialState.planCode,
        "recipes",
        "Ficha tecnica nao esta liberada neste plano",
      );
      await assertRecipeAccess(client, mutation, profile);
      break;
    }
    case "create_table": {
      ensureUnit(mutation.table.unitId, profile);
      break;
    }
    case "stock_adjustment": {
      ensureUnit(mutation.movement.unitId, profile);
      if (mutation.movement.orderId) {
        throw new AccessError("Ajuste manual nao pode ser vinculado a pedido", 400);
      }
      await assertRows(
        client,
        "stock ingredient access",
        "ingredients",
        "id",
        [mutation.movement.ingredientId],
        profile,
      );
      if (mutation.lot) {
        if (mutation.lot.ingredientId !== mutation.movement.ingredientId) {
          throw new AccessError("Lote e movimento precisam usar o mesmo insumo", 400);
        }
        if (
          mutation.movement.type !== "receipt" ||
          mutation.movement.quantity <= 0 ||
          Math.abs(mutation.lot.quantity - mutation.movement.quantity) > 0.0001
        ) {
          throw new AccessError("Entrada de lote precisa corresponder ao movimento", 400);
        }
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(mutation.lot.expiresAt) ||
          mutation.lot.expiresAt < new Date().toISOString().slice(0, 10)
        ) {
          throw new AccessError("Lote recebido nao pode estar vencido", 400);
        }
        await assertRows(
          client,
          "stock lot ingredient access",
          "ingredients",
          "id",
          [mutation.lot.ingredientId],
          profile,
        );
      } else if (mutation.movement.quantity > 0) {
        throw new AccessError("Entrada de estoque precisa informar o lote", 400);
      }
      break;
    }
    case "update_unit_settings": {
      ensureUnit(mutation.unit.id, profile);
      const rows = (await must(
        "unit settings access",
        client
          .from("restaurant_units")
          .select("id, organization_id")
          .eq("id", profile.unitId)
          .eq("organization_id", mutation.organization.id),
      )) as Array<{ id: string; organization_id: string }>;

      if (rows.length !== 1 || mutation.unit.organizationId !== mutation.organization.id) {
        throw new AccessError("Configuracao nao pertence a unidade do usuario", 403);
      }
      if (profile.role !== "owner") {
        const organization = (await must(
          "organization settings access",
          client.from("organizations").select("name").eq("id", mutation.organization.id).single(),
        )) as { name: string };

        if (organization.name !== mutation.organization.name) {
          throw new AccessError("Somente o dono pode alterar o nome da organizacao", 403);
        }
      }
      break;
    }
    case "create_ingredient": {
      ensureUnit(mutation.ingredient.unitId, profile);
      break;
    }
    case "create_user_profile": {
      if (!canAssignRole(profile.role, mutation.profile.role)) {
        throw new AccessError("Voce nao pode criar um usuario com este cargo", 403);
      }
      if (mutation.profile.role === "kitchen") {
        requirePlanFeature(
          commercialState.planCode,
          "kds",
          "Usuario de cozinha depende do modulo KDS",
        );
      }
      ensureUnit(mutation.profile.unitId, profile);
      break;
    }
  }

  return commercialState;
}

async function insertMovements(
  client: SupabaseClient,
  movements: Extract<MiseMutation, { type: "create_order" }>["movements"],
) {
  if (movements.length === 0) return;

  await assertSufficientLots(client, movements);
  await must(
    "inventory_movements",
    client.from("inventory_movements").insert(movementRows(movements)),
  );
  await deductLotsForMovements(client, movements);
}

async function assertSufficientLots(
  client: SupabaseClient,
  movements: Extract<MiseMutation, { type: "create_order" }>["movements"],
) {
  const today = new Date().toISOString().slice(0, 10);

  for (const movement of movements) {
    if (movement.quantity >= 0) continue;

    const lots = (await must(
      "inventory_lots availability",
      client
        .from("inventory_lots")
        .select("quantity")
        .eq("ingredient_id", movement.ingredientId)
        .gt("quantity", 0)
        .gte("expires_at", today),
    )) as Array<{ quantity: number | string }>;
    const available = lots.reduce((sum, lot) => sum + Number(lot.quantity), 0);

    if (available + 0.0001 < Math.abs(movement.quantity)) {
      throw new AccessError("Estoque insuficiente para concluir a operacao", 409);
    }
  }
}

async function deductLotsForMovements(
  client: SupabaseClient,
  movements: Extract<MiseMutation, { type: "create_order" }>["movements"],
) {
  const today = new Date().toISOString().slice(0, 10);

  for (const movement of movements) {
    if (movement.quantity >= 0) continue;

    let remaining = Math.abs(movement.quantity);
    const lots = (await must(
      "inventory_lots select",
      client
        .from("inventory_lots")
        .select("id, quantity")
        .eq("ingredient_id", movement.ingredientId)
        .gt("quantity", 0)
        .gte("expires_at", today)
        .order("expires_at", { ascending: true }),
    )) as DbLot[];

    for (const lot of lots) {
      if (remaining <= 0) break;

      const currentQuantity = Number(lot.quantity);
      const consumed = Math.min(currentQuantity, remaining);
      const nextQuantity = Number((currentQuantity - consumed).toFixed(3));
      remaining = Number((remaining - consumed).toFixed(3));

      await must(
        "inventory_lots update",
        client
          .from("inventory_lots")
          .update({ quantity: nextQuantity })
          .eq("id", lot.id)
          .eq("ingredient_id", movement.ingredientId),
      );
    }

    if (remaining > 0.0001) {
      throw new Error("Estoque mudou durante a baixa; tente novamente");
    }
  }
}

async function handleMutation(
  client: SupabaseClient,
  mutation: MiseMutation,
  profile: AuthenticatedProfile,
  commercialState: Awaited<ReturnType<typeof getCommercialState>>,
) {
  switch (mutation.type) {
    case "create_order": {
      const items = await orderItemRows(
        client,
        profile.unitId,
        mutation.order.id,
        mutation.order.items,
      );
      const subtotal = items.reduce(
        (sum, item) => sum + item.quantity * Number(item.unit_price),
        0,
      );

      if (mutation.order.discount > subtotal + 0.009) {
        throw new AccessError("Desconto nao pode ultrapassar o subtotal do pedido", 400);
      }
      const movements = hasPlanFeature(commercialState.planCode, "autoStock")
        ? await buildAutomaticStockMovements({
            client,
            unitId: profile.unitId,
            orderId: mutation.order.id,
            orderCode: mutation.order.code,
            items: mutation.order.items,
          })
        : [];

      await assertSufficientLots(client, movements);
      await must("orders", client.from("orders").insert(orderRow(mutation)));
      await must("order_items", client.from("order_items").insert(items));
      if (movements.length > 0) {
        await insertMovements(client, movements);
      }

      if (mutation.order.tableId) {
        await must(
          "dining_tables",
          client
            .from("dining_tables")
            .update({ status: "open" })
            .eq("id", mutation.order.tableId)
            .eq("unit_id", profile.unitId)
            .eq("status", "free"),
        );
      }
      break;
    }
    case "append_order_items": {
      const order = (await must(
        "append order",
        client
          .from("orders")
          .select("code")
          .eq("id", mutation.orderId)
          .eq("unit_id", profile.unitId)
          .single(),
      )) as { code: string };
      const items = await orderItemRows(client, profile.unitId, mutation.orderId, mutation.items);
      const movements = hasPlanFeature(commercialState.planCode, "autoStock")
        ? await buildAutomaticStockMovements({
            client,
            unitId: profile.unitId,
            orderId: mutation.orderId,
            orderCode: order.code,
            items: mutation.items,
          })
        : [];

      await assertSufficientLots(client, movements);
      await must("order_items", client.from("order_items").insert(items));
      if (movements.length > 0) {
        await insertMovements(client, movements);
      }
      break;
    }
    case "update_order_status": {
      if (mutation.status === "paid") {
        const financial = await getOrderFinancialSnapshot(client, profile.unitId, mutation.orderId);
        const closedAt = new Date().toISOString();

        await must(
          "orders",
          client
            .from("orders")
            .update({ status: "paid", closed_at: closedAt })
            .eq("id", mutation.orderId)
            .eq("unit_id", profile.unitId),
        );
        if (financial.tableId) {
          await must(
            "dining_tables",
            client
              .from("dining_tables")
              .update({ status: "free" })
              .eq("id", financial.tableId)
              .eq("unit_id", profile.unitId),
          );
        }
      } else {
        await must(
          "orders",
          client
            .from("orders")
            .update({ status: mutation.status })
            .eq("id", mutation.orderId)
            .eq("unit_id", profile.unitId),
        );
      }
      break;
    }
    case "pay_order": {
      const existingPayment = (await must(
        "payment timestamp",
        client.from("payments").select("received_at").eq("id", mutation.payment.id).maybeSingle(),
      )) as { received_at: string } | null;
      const receivedAt = existingPayment?.received_at ?? new Date().toISOString();

      await must(
        "payments",
        client.from("payments").upsert(paymentRow(mutation.payment, mutation.orderId, receivedAt), {
          onConflict: "id",
          ignoreDuplicates: true,
        }),
      );
      await must(
        "orders",
        client
          .from("orders")
          .update({ status: "paid", closed_at: receivedAt })
          .eq("id", mutation.orderId)
          .eq("unit_id", profile.unitId),
      );

      if (mutation.tableId) {
        await must(
          "dining_tables",
          client
            .from("dining_tables")
            .update({ status: "free" })
            .eq("id", mutation.tableId)
            .eq("unit_id", profile.unitId),
        );
      }
      break;
    }
    case "update_whatsapp_status": {
      await must(
        "orders",
        client
          .from("orders")
          .update({ whatsapp_status: mutation.whatsappStatus })
          .eq("id", mutation.orderId),
      );
      break;
    }
    case "update_delivery_item_availability": {
      await must(
        "delivery_catalog_availability",
        client
          .from("delivery_catalog_availability")
          .upsert(deliveryAvailabilityRow(mutation.availability), {
            onConflict: "unit_id,item_id",
          }),
      );
      break;
    }
    case "open_cash": {
      const openedAt = new Date().toISOString();

      const { error } = await client.from("cash_sessions").insert({
        id: mutation.cashSession.id,
        unit_id: profile.unitId,
        opened_by: profile.id,
        opened_at: openedAt,
        opening_amount: mutation.cashSession.openingAmount,
        expected_amount: mutation.cashSession.openingAmount,
        status: "open",
      });

      if (error) {
        if (error.code === "23505") {
          throw new AccessError("Ja existe um caixa aberto nesta unidade", 409);
        }

        throw new Error(`cash_sessions: ${error.message}`);
      }
      break;
    }
    case "close_cash": {
      const session = (await must(
        "cash session closing",
        client
          .from("cash_sessions")
          .select("opening_amount, opened_at")
          .eq("id", mutation.cashSessionId)
          .eq("unit_id", profile.unitId)
          .single(),
      )) as { opening_amount: number | string; opened_at: string };
      const payments = (await must(
        "cash payments closing",
        client
          .from("payments")
          .select("amount, orders!inner(unit_id)")
          .eq("method", "cash")
          .eq("orders.unit_id", profile.unitId)
          .gte("received_at", session.opened_at),
      )) as Array<{ amount: number | string }>;
      const expectedAmount =
        Number(session.opening_amount) +
        payments.reduce((sum, payment) => sum + Number(payment.amount), 0);

      await must(
        "cash_sessions",
        client
          .from("cash_sessions")
          .update({
            status: "closed",
            expected_amount: Number(expectedAmount.toFixed(2)),
            closed_at: new Date().toISOString(),
          })
          .eq("id", mutation.cashSessionId),
      );
      break;
    }
    case "create_product": {
      await must(
        "products",
        client.from("products").insert({
          id: mutation.product.id,
          unit_id: mutation.product.unitId,
          name: mutation.product.name,
          category: mutation.product.category,
          price: mutation.product.price,
          active: mutation.product.active,
          preparation_area: mutation.product.preparationArea,
        }),
      );
      break;
    }
    case "create_recipe_item": {
      await must(
        "recipe_items",
        client.from("recipe_items").insert({
          id: mutation.recipeItem.id,
          product_id: mutation.recipeItem.productId,
          ingredient_id: mutation.recipeItem.ingredientId,
          quantity: mutation.recipeItem.quantity,
        }),
      );
      break;
    }
    case "create_table": {
      await must(
        "dining_tables",
        client.from("dining_tables").insert({
          id: mutation.table.id,
          unit_id: mutation.table.unitId,
          label: mutation.table.label,
          seats: mutation.table.seats,
          status: mutation.table.status,
        }),
      );
      break;
    }
    case "stock_adjustment": {
      const ingredient = (await must(
        "stock adjustment ingredient",
        client
          .from("ingredients")
          .select("average_cost")
          .eq("id", mutation.movement.ingredientId)
          .eq("unit_id", profile.unitId)
          .single(),
      )) as { average_cost: number | string };
      const createdAt = new Date().toISOString();
      const canonicalMovement = {
        ...mutation.movement,
        orderId: undefined,
        type: mutation.movement.quantity > 0 ? ("receipt" as const) : ("manual_exit" as const),
        costImpact: Number(
          (Math.abs(mutation.movement.quantity) * Number(ingredient.average_cost)).toFixed(2),
        ),
        createdAt,
      };

      if (mutation.lot) {
        await must(
          "inventory_lots",
          client.from("inventory_lots").insert(
            lotRow({
              ...mutation.lot,
              quantity: mutation.movement.quantity,
              receivedAt: createdAt.slice(0, 10),
            }),
          ),
        );
      }

      await insertMovements(client, [canonicalMovement]);
      break;
    }
    case "update_unit_settings": {
      if (profile.role === "owner") {
        await must(
          "organizations",
          client
            .from("organizations")
            .update(organizationSettingsRow(mutation.organization))
            .eq("id", mutation.organization.id),
        );
      }
      await must(
        "restaurant_units",
        client
          .from("restaurant_units")
          .update(unitSettingsRow(mutation.unit))
          .eq("id", mutation.unit.id),
      );
      break;
    }
    case "create_ingredient": {
      await must(
        "ingredients",
        client.from("ingredients").insert(ingredientRow(mutation.ingredient)),
      );
      break;
    }
    case "create_user_profile": {
      const { data: authData, error: authError } = await client.auth.admin.createUser({
        email: mutation.email,
        password: mutation.password,
        email_confirm: true,
        user_metadata: {
          name: mutation.profile.name,
          role: mutation.profile.role,
        },
      });

      if (authError) {
        throw new Error(`auth user: ${authError.message}`);
      }

      const authUserId = authData.user?.id;

      if (!authUserId) {
        throw new Error("auth user: usuario nao retornado");
      }

      try {
        await must(
          "user_profiles",
          client.from("user_profiles").insert(userProfileRow(mutation.profile, authUserId)),
        );
      } catch (error) {
        await client.auth.admin.deleteUser(authUserId).catch(() => undefined);
        throw error;
      }
      break;
    }
  }
}

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, apiRateLimit("mise:mutations"));

  if (limited) return limited;

  let payload: unknown;

  try {
    payload = await parseJsonPayload(request, { maxBytes: 128 * 1024 });
  } catch (error) {
    if (error instanceof PayloadError) {
      return payloadErrorResponse(error);
    }

    throw error;
  }

  const parsed = miseMutationSchema.safeParse(payload);

  if (!parsed.success) {
    return Response.json(
      { error: "Payload invalido", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const client = getSupabaseAdmin();
    const profile = await getAuthenticatedProfile(request, client);

    const commercialState = await authorizeMutation(client, parsed.data, profile);
    await handleMutation(client, parsed.data, profile, commercialState);

    return Response.json({ ok: true });
  } catch (error) {
    console.error("Mise mutation failed", error);
    const status = error instanceof AccessError ? error.status : 500;

    return Response.json(
      {
        error: error instanceof Error ? error.message : "Nao foi possivel persistir a operacao",
      },
      { status },
    );
  }
}
