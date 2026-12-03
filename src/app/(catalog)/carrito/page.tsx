import { CustomerCart } from "@/components/customer-cart";
import { getDb } from "@/server/db";
import { listStock } from "@/server/inventory";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Tu carrito",
  robots: { index: false, follow: false },
};
export default async function CartPage() {
  return <CustomerCart items={await listStock(await getDb())} />;
}
