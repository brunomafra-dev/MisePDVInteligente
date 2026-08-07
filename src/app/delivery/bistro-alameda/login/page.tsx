import type { Metadata } from "next";
import { deliveryStore } from "@/features/delivery-proprio/catalog";
import { DeliveryLoginPage } from "@/features/delivery-proprio/login-page";

export const metadata: Metadata = {
  title: `Dados salvos | ${deliveryStore.name}`,
  description: "Dados salvos neste aparelho para agilizar o delivery proprio.",
};

export default function BistroAlamedaDeliveryLoginPage() {
  return <DeliveryLoginPage />;
}
