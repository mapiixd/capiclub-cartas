import Link from "next/link";
import { NewTicket } from "@/components/new-ticket";
import { getDb } from "@/server/db";
import { games } from "@/lib/types";
import { listAvailableStock } from "@/server/inventory";
import { requireAdminPage } from "@/server/auth";
export const metadata = { title: "Nueva venta" };
export default async function NewSale() {
  await requireAdminPage();
  return (
    <>
      <Link href="/admin/tickets" className="back-link">
        Volver a tickets
      </Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow muted">TICKET DE VENTA</span>
          <h1>Una carta más en buenas manos.</h1>
          <p>
            Agrega las cartas del cliente y confirma para descontarlas del
            stock.
          </p>
        </div>
      </div>
      <NewTicket items={await listAvailableStock(await getDb(), games)} />
    </>
  );
}
