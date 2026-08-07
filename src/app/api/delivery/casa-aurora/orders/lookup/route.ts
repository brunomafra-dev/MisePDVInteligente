import { POST as lookupOrders } from "@/app/api/delivery/pizza-e-cia/orders/lookup/route";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return lookupOrders(request);
}
