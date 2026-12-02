import { Catalog } from "@/components/catalog";
import { getDb } from "@/server/db";
import { listStock } from "@/server/inventory";
export const dynamic = "force-dynamic";
export default async function Home() {
  return (
    <Catalog
      items={await listStock(await getDb())}
      whatsapp={process.env.NEXT_PUBLIC_WHATSAPP ?? ""}
    />
  );
}
