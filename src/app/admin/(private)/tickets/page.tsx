import Link from "next/link";
import { Plus, ReceiptText } from "lucide-react";
import { getDb } from "@/server/db";
import { listTickets } from "@/server/inventory";
import { money, dateTime, ticketNumber } from "@/lib/format";
import { requireAdminPage } from "@/server/auth";
export const metadata = { title: "Tickets de venta" };
export default async function Tickets() {
  await requireAdminPage();
  const tickets = await listTickets(await getDb());
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow muted">VENTAS</span>
          <h1>Cada venta, en su lugar.</h1>
          <p>Consulta tus tickets y el detalle de las cartas vendidas.</p>
        </div>
        <Link className="button button-primary" href="/admin/tickets/nuevo">
          <Plus size={18} />
          Nueva venta
        </Link>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Tickets de venta</h2>
            <p>Últimos 200 registros</p>
          </div>
        </div>
        {tickets.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Responsable</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link
                        className="table-link"
                        href={`/admin/tickets/${t.id}`}
                      >
                        {ticketNumber(t.number)}
                      </Link>
                    </td>
                    <td className="nowrap">{dateTime(t.created_at)}</td>
                    <td>{t.customer || "Venta en tienda"}</td>
                    <td className="nowrap">
                      <strong>{money(t.total)}</strong>
                    </td>
                    <td>
                      <span
                        className={`badge ${t.status === "confirmed" ? "badge-green" : "badge-neutral"}`}
                      >
                        {t.status === "confirmed" ? "Confirmado" : "Anulado"}
                      </span>
                    </td>
                    <td>{t.created_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon">
              <ReceiptText size={31} />
            </div>
            <h3>El primer ticket está por llegar</h3>
            <p>
              Cuando confirmes una venta, aparecerá aquí y se descontará del
              stock.
            </p>
            <Link href="/admin/tickets/nuevo" className="button button-primary">
              <Plus size={18} />
              Registrar una venta
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
