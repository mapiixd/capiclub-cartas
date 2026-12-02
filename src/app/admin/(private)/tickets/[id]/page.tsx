import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/server/db";
import { getTicket } from "@/server/inventory";
import { money, dateTime, ticketNumber } from "@/lib/format";
import { gameNames } from "@/lib/types";
import { TicketActions } from "@/components/ticket-actions";
import { storeName } from "@/components/header";
import { requireAdminPage } from "@/server/auth";
export const metadata = { title: "Detalle del ticket" };
export default async function TicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const result = await getTicket(await getDb(), id);
  if (!result) notFound();
  const { ticket, lines } = result;
  return (
    <>
      <Link href="/admin/tickets" className="back-link no-print">
        Volver a tickets
      </Link>
      <div className="page-heading no-print">
        <div>
          <span className="eyebrow muted">VENTA REGISTRADA</span>
          <h1>{ticketNumber(ticket.number)}</h1>
          <p>
            {ticket.status === "confirmed"
              ? "El ticket fue guardado y el stock descontado."
              : "Venta anulada. Las unidades fueron devueltas al stock."}
          </p>
        </div>
        <TicketActions
          id={ticket.id}
          cancelled={ticket.status === "cancelled"}
        />
      </div>
      <article className="ticket-paper">
        <div className="receipt-header">
          <div>
            <span className="eyebrow">{storeName}</span>
            <h2>Ticket de venta</h2>
            <span className="receipt-number">
              {ticketNumber(ticket.number)}
            </span>
          </div>
          <span
            className={`badge ${ticket.status === "confirmed" ? "badge-green" : "badge-neutral"}`}
          >
            {ticket.status === "confirmed" ? "Confirmado" : "Anulado"}
          </span>
        </div>
        <div className="receipt-details">
          <div>
            <span>Fecha</span>
            <strong>{dateTime(ticket.created_at)}</strong>
          </div>
          <div>
            <span>Cliente</span>
            <strong>{ticket.customer || "Venta en tienda"}</strong>
          </div>
          <div>
            <span>Responsable</span>
            <strong>{ticket.created_by}</strong>
          </div>
        </div>
        <div className="table-scroll">
          <table className="receipt-table">
            <thead>
              <tr>
                <th>Detalle</th>
                <th>Cant.</th>
                <th>Precio unit.</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id}>
                  <td>
                    <strong>{line.name}</strong>
                    <small>
                      {gameNames[line.game]} · {line.code}
                      <br />
                      {line.variant} · {line.language} · {line.condition}
                    </small>
                  </td>
                  <td>{line.quantity}</td>
                  <td className="nowrap">{money(line.unit_price)}</td>
                  <td className="nowrap">
                    <strong>{money(line.subtotal)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="receipt-bottom">
          <div>
            {ticket.notes && (
              <>
                <span className="muted">Notas</span>
                <p className="preserve-lines">{ticket.notes}</p>
              </>
            )}
            {ticket.status === "cancelled" && (
              <div className="cancellation-note">
                <strong>Venta anulada</strong>
                <p>{ticket.cancel_reason}</p>
                {ticket.cancelled_at && (
                  <small>{dateTime(ticket.cancelled_at)}</small>
                )}
              </div>
            )}
          </div>
          <div className="receipt-total">
            <span>Total</span>
            <strong>{money(ticket.total)}</strong>
          </div>
        </div>
        <div className="receipt-footer">
          <strong>¡Gracias por tu compra!</strong>
          <p>Comprobante interno de venta.</p>
        </div>
      </article>
    </>
  );
}
