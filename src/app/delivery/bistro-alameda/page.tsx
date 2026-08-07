import type { Metadata } from "next";
import { DeliverySite } from "@/features/delivery-proprio/delivery-site";
import { deliveryStore } from "@/features/delivery-proprio/catalog";

export const metadata: Metadata = {
  title: `${deliveryStore.name} | Delivery proprio`,
  description: "Cardapio digital demonstrativo integrado ao Mise.",
};

export default function BistroAlamedaDeliveryPage() {
  return <DeliverySite />;
}
