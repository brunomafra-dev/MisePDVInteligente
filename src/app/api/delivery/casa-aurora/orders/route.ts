import { POST as createOrder } from "@/app/api/delivery/pizza-e-cia/orders/route";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return createOrder(request);
}
