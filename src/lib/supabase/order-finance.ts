import type { SupabaseClient } from "@supabase/supabase-js";
import { AccessError } from "@/lib/supabase/access";

type OrderRow = {
  id: string;
  unit_id: string;
  channel: string;
  status: string;
  payment_status: string;
  table_id: string | null;
  delivery_fee: number | string;
  discount: number | string;
  fiscal_status: string;
};

type OrderItemRow = {
  id: string;
  product_id: string;
  quantity: number | string;
  custom_name: string | null;
  unit_price: number | string | null;
  products:
    | { id: string; name: string; price: number | string }
    | Array<{ id: string; name: string; price: number | string }>
    | null;
};

type PaymentRow = {
  id: string;
  method: string;
  amount: number | string;
  external_id: string | null;
  received_at: string;
};

function money(value: number) {
  return Number(value.toFixed(2));
}

async function must<T>(label: string, query: PromiseLike<{ data: T; error: unknown }>) {
  const { data, error } = await query;

  if (error) {
    const message =
      typeof error === "object" && error && "message" in error
        ? String(error.message)
        : "erro desconhecido";

    throw new Error(`${label}: ${message}`);
  }

  return data;
}

export async function getOrderFinancialSnapshot(
  client: SupabaseClient,
  unitId: string,
  orderId: string,
) {
  const order = (await must(
    "order financial access",
    client
      .from("orders")
      .select(
        "id, unit_id, channel, status, payment_status, table_id, delivery_fee, discount, fiscal_status",
      )
      .eq("id", orderId)
      .eq("unit_id", unitId)
      .maybeSingle(),
  )) as OrderRow | null;

  if (!order) {
    throw new AccessError("Pedido nao pertence a unidade do usuario", 403);
  }

  const [rawItemRows, rawPaymentRows] = await Promise.all([
    must(
      "order financial items",
      client
        .from("order_items")
        .select("id, product_id, quantity, custom_name, unit_price, products(id, name, price)")
        .eq("order_id", orderId),
    ),
    must(
      "order financial payments",
      client
        .from("payments")
        .select("id, method, amount, external_id, received_at")
        .eq("order_id", orderId),
    ),
  ]);
  const itemRows = (rawItemRows ?? []) as unknown as OrderItemRow[];
  const paymentRows = (rawPaymentRows ?? []) as unknown as PaymentRow[];

  const items = itemRows.map((item) => {
    const product = Array.isArray(item.products) ? item.products[0] : item.products;

    if (!product) {
      throw new Error("Produto do pedido nao encontrado");
    }

    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unit_price ?? product.price);

    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice)) {
      throw new Error("Item do pedido possui quantidade ou preco invalido");
    }

    return {
      id: item.id,
      productId: item.product_id,
      name: item.custom_name ?? product.name,
      quantity,
      unitPrice: money(unitPrice),
    };
  });
  const payments = paymentRows.map((payment) => ({
    id: payment.id,
    method: payment.method,
    amount: money(Number(payment.amount)),
    externalId: payment.external_id ?? undefined,
    receivedAt: payment.received_at,
  }));
  const subtotal = money(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
  const total = money(Math.max(0, subtotal + Number(order.delivery_fee) - Number(order.discount)));
  const paid = money(payments.reduce((sum, payment) => sum + payment.amount, 0));

  return {
    id: order.id,
    unitId: order.unit_id,
    channel: order.channel,
    status: order.status,
    paymentStatus: order.payment_status,
    tableId: order.table_id ?? undefined,
    fiscalStatus: order.fiscal_status,
    deliveryFee: money(Number(order.delivery_fee)),
    discount: money(Number(order.discount)),
    items,
    payments,
    subtotal,
    total,
    paid,
    due: money(Math.max(0, total - paid)),
  };
}
