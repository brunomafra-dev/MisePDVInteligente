import { GET as getMenu } from "@/app/api/delivery/pizza-e-cia/menu/route";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return getMenu(request);
}
