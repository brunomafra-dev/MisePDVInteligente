import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  buildPizzaDeliveryName,
  calculatePizzaDeliveryPrice,
  deliveryStore,
  getDeliveryCatalogItem,
  getDeliveryZone,
  getPizzaFlavor,
  getPizzaSizeFromItemId,
  normalizeDeliveryPhone,
  pizzaDeliverySizes,
  type PizzaDeliverySizeId,
} from "@/features/delivery-proprio/catalog";
import {
  assertDeliveryItemsAvailable,
  resolveDeliveryUnit,
} from "@/features/delivery-proprio/server";
import { parseJsonPayload, PayloadError, payloadErrorResponse } from "@/lib/security/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { moneyField, optionalTextField, quantityField, textField } from "@/lib/security/sanitize";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const pizzaLineSchema = z.object({
  sizeId: z.enum(["brotinho", "grande"]),
  flavorIds: z.array(textField(60)).min(1).max(2),
});

const deliveryOrderSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            itemId: textField(80),
            quantity: quantityField(20).pipe(z.number().int().min(1).max(20)),
            note: optionalTextField(160),
            pizza: pizzaLineSchema.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(60),
    customer: z
      .object({
        name: textField(80, 2),
        phone: textField(30, 8),
        cpf: optionalTextField(20),
      })
      .strict(),
    fulfillment: z.enum(["delivery", "pickup"]),
    neighborhoodId: optionalTextField(60),
    address: z
      .object({
        street: optionalTextField(100),
        number: optionalTextField(20),
        complement: optionalTextField(80),
        reference: optionalTextField(120),
      })
      .strict()
      .optional(),
    paymentMethod: z.enum(["pix", "cash", "credit", "debit"]),
    changeFor: moneyField(10_000).optional(),
    ageConfirmed: z.boolean().default(false),
    whatsappOptIn: z.boolean().default(true),
    notes: optionalTextField(240),
  })
  .strict()
  .superRefine((value, ctx) => {
    const containsAlcohol = value.items.some(
      (item) => getDeliveryCatalogItem(item.itemId)?.alcoholic === true,
    );

    if (containsAlcohol && !value.ageConfirmed) {
      ctx.addIssue({
        code: "custom",
        path: ["ageConfirmed"],
        message: "A compra de bebida alcoolica exige confirmacao de maioridade",
      });
    }

    if (value.fulfillment !== "delivery") return;

    if (!value.neighborhoodId || !getDeliveryZone(value.neighborhoodId)) {
      ctx.addIssue({
        code: "custom",
        path: ["neighborhoodId"],
        message: "Bairro indisponivel para entrega",
      });
    }
    if (!value.address?.street) {
      ctx.addIssue({
        code: "custom",
        path: ["address", "street"],
        message: "Rua obrigatoria",
      });
    }
    if (!value.address?.number) {
      ctx.addIssue({
        code: "custom",
        path: ["address", "number"],
        message: "Numero obrigatorio",
      });
    }
  });

type DeliveryOrderInput = z.infer<typeof deliveryOrderSchema>;

type PricedLine = {
  productName: string;
  unitPrice: number;
  quantity: number;
  note?: string;
};

export const dynamic = "force-dynamic";

function responseIssue(message: string, status = 400) {
  return Response.json({ error: "delivery_order_error", message }, { status });
}

function phoneForDatabase(phone: string) {
  const normalized = normalizeDeliveryPhone(phone);

  return normalized.startsWith("+") ? normalized : `+${normalized}`;
}

function cpfDigits(cpf?: string) {
  const digits = cpf?.replace(/\D/g, "") ?? "";

  return digits.length > 0 ? digits : undefined;
}

function buildPricedLine(input: DeliveryOrderInput["items"][number]): PricedLine {
  const catalogItem = getDeliveryCatalogItem(input.itemId);

  if (!catalogItem) {
    throw new Error(`Item indisponivel: ${input.itemId}`);
  }

  if (catalogItem.kind === "pizza") {
    const sizeId = getPizzaSizeFromItemId(input.itemId);

    if (!sizeId || !input.pizza || input.pizza.sizeId !== sizeId) {
      throw new Error("Pizza invalida");
    }

    const flavors = input.pizza.flavorIds.map((flavorId) => getPizzaFlavor(flavorId));

    if (flavors.some((flavor) => !flavor)) {
      throw new Error("Sabor de pizza indisponivel");
    }

    const unitPrice = calculatePizzaDeliveryPrice(
      input.pizza.sizeId as PizzaDeliverySizeId,
      input.pizza.flavorIds,
    );
    const size = pizzaDeliverySizes[input.pizza.sizeId];
    const note = [size.slices, input.note].filter(Boolean).join(". ");

    return {
      productName: buildPizzaDeliveryName(input.pizza.sizeId, input.pizza.flavorIds),
      unitPrice,
      quantity: input.quantity,
      note: note || undefined,
    };
  }

  if (input.pizza) {
    throw new Error("Item comum nao aceita configuracao de pizza");
  }

  return {
    productName: catalogItem.name,
    unitPrice: catalogItem.price,
    quantity: input.quantity,
    note:
      [catalogItem.alcoholic ? "Venda 18+: conferir documento na entrega" : undefined, input.note]
        .filter(Boolean)
        .join(". ") || undefined,
  };
}

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, {
    scope: "delivery:bistro-alameda:orders",
    limit: 30,
    windowMs: 60_000,
  });

  if (limited) return limited;

  let payload: unknown;

  try {
    payload = await parseJsonPayload(request, { maxBytes: 96 * 1024 });
  } catch (error) {
    if (error instanceof PayloadError) {
      return payloadErrorResponse(error);
    }

    throw error;
  }

  const parsed = deliveryOrderSchema.safeParse(payload);

  if (!parsed.success) {
    return Response.json(
      { error: "invalid_payload", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  let pricedLines: PricedLine[];

  try {
    pricedLines = parsed.data.items.map(buildPricedLine);
  } catch (error) {
    return responseIssue(error instanceof Error ? error.message : "Item invalido");
  }

  const subtotal = pricedLines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  if (subtotal < deliveryStore.minOrder) {
    return responseIssue(`Pedido minimo de R$${deliveryStore.minOrder.toFixed(2)}`);
  }

  const zone = getDeliveryZone(parsed.data.neighborhoodId ?? "");
  const deliveryFee = parsed.data.fulfillment === "delivery" ? (zone?.fee ?? 0) : 0;
  const etaMin =
    parsed.data.fulfillment === "delivery" ? (zone?.etaMin ?? deliveryStore.defaultEtaMin) : 20;
  const etaMax =
    parsed.data.fulfillment === "delivery" ? (zone?.etaMax ?? deliveryStore.defaultEtaMax) : 30;
  const total = subtotal + deliveryFee;
  try {
    const client = getSupabaseAdmin();
    const unit = await resolveDeliveryUnit(client);
    await assertDeliveryItemsAvailable(
      client,
      unit.id,
      parsed.data.items.map((item) => item.itemId),
    );
    const orderId = randomUUID();
    const whatsappStatus = parsed.data.whatsappOptIn ? "queued" : "not_sent";
    const phone = phoneForDatabase(parsed.data.customer.phone);
    const { data: transactionData, error: transactionError } = await client.rpc(
      "create_delivery_order_atomic",
      {
        p_unit_id: unit.id,
        p_order: {
          id: orderId,
          delivery_fee: deliveryFee,
          age_confirmed: parsed.data.ageConfirmed,
          whatsapp_opt_in: parsed.data.whatsappOptIn,
        },
        p_customer: {
          id: randomUUID(),
          name: parsed.data.customer.name,
          phone,
          neighborhood: parsed.data.fulfillment === "delivery" ? (zone?.label ?? "") : "Retirada",
        },
        p_items: pricedLines.map((line) => ({
          id: randomUUID(),
          quantity: line.quantity,
          custom_name: line.productName,
          unit_price: line.unitPrice,
          notes: [line.note, parsed.data.notes].filter(Boolean).join(" | ") || null,
        })),
        p_detail: {
          id: randomUUID(),
          fulfillment: parsed.data.fulfillment,
          phone,
          cpf: cpfDigits(parsed.data.customer.cpf),
          neighborhood: parsed.data.fulfillment === "delivery" ? (zone?.label ?? "") : "Retirada",
          street: parsed.data.address?.street,
          number: parsed.data.address?.number,
          complement: parsed.data.address?.complement,
          reference: parsed.data.address?.reference,
          payment_method: parsed.data.paymentMethod,
          change_for: parsed.data.paymentMethod === "cash" ? (parsed.data.changeFor ?? null) : null,
          whatsapp_opt_in: parsed.data.whatsappOptIn,
          eta_min: etaMin,
          eta_max: etaMax,
        },
      },
    );

    if (transactionError) {
      if (transactionError.code === "PGRST202" || transactionError.code === "42883") {
        return responseIssue(
          "O delivery esta em manutencao enquanto o banco recebe uma atualizacao",
          503,
        );
      }

      throw new Error(`delivery order transaction: ${transactionError.message}`);
    }

    const result = transactionData as { id: string; code: string } | null;

    if (!result || result.id !== orderId || !/^\d+$/.test(result.code)) {
      throw new Error("Transacao do delivery retornou um pedido invalido");
    }

    return Response.json({
      ok: true,
      order: {
        id: orderId,
        code: result.code,
        subtotal,
        deliveryFee,
        total,
        etaMin,
        etaMax,
        status: "pending_confirmation",
        whatsappStatus,
      },
    });
  } catch (error) {
    console.error("Public delivery order failed", error);
    return responseIssue("Nao foi possivel registrar o pedido", 500);
  }
}
