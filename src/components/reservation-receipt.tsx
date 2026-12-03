import type { ReservationDetail } from "@/lib/types";
import { gameNames } from "@/lib/types";
import { dateTime, money, reservationNumber, ticketNumber } from "@/lib/format";

export function ReservationReceipt({ detail }: { detail: ReservationDetail }) {
  const { reservation: r, lines } = detail;
  return (
    <article className="ticket-paper">
      <div className="receipt-header">
        <div>
          <span className="eyebrow">CapiClub Cartas</span>
          <h2>Ticket de reserva</h2>
          <span className="receipt-number">{reservationNumber(r.number)}</span>
        </div>
        <span
          className={`badge ${r.status === "pending" ? "badge-orange" : r.status === "completed" && r.ticket_status !== "cancelled" ? "badge-green" : "badge-neutral"}`}
        >
          {r.status === "pending"
            ? "Pendiente de retiro"
            : r.status === "cancelled"
              ? "Reserva cancelada"
              : r.ticket_status === "cancelled"
                ? "Venta anulada"
                : "Retirado"}
        </span>
      </div>
      <div className="receipt-details">
        <div>
          <span>Fecha de reserva</span>
          <strong>{dateTime(r.created_at)}</strong>
        </div>
        <div>
          <span>Cliente</span>
          <strong>{r.customer}</strong>
        </div>
        <div>
          <span>Teléfono de contacto</span>
          <strong>{r.phone}</strong>
        </div>
      </div>
      <div className="table-scroll">
        <table className="receipt-table">
          <thead>
            <tr>
              <th>Carta y edición</th>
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
                    {line.set_name}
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
          {r.notes && (
            <>
              <span className="muted">Notas del pedido</span>
              <p className="preserve-lines">{r.notes}</p>
            </>
          )}
          {r.cancel_reason && (
            <div className="cancellation-note">
              <strong>Reserva cancelada</strong>
              <p>{r.cancel_reason}</p>
            </div>
          )}
          {r.resolved_at && (
            <p className="helper">
              {r.status === "completed"
                ? "Retiro registrado"
                : "Cancelación registrada"}
              : {dateTime(r.resolved_at)}
              {r.ticket_number ? ` · ${ticketNumber(r.ticket_number)}` : ""}
            </p>
          )}
        </div>
        <div className="receipt-total">
          <span>
            {r.status === "pending"
              ? "Total a pagar en tienda"
              : "Total del pedido"}
          </span>
          <strong>{money(r.total)}</strong>
        </div>
      </div>
      <div className="receipt-footer">
        <strong>
          {r.status === "pending"
            ? "Tus cartas están apartadas."
            : r.status === "cancelled"
              ? "Las unidades fueron liberadas."
              : r.ticket_status === "cancelled"
                ? "La venta fue anulada."
                : "¡Gracias por tu compra!"}
        </strong>
        <p>
          {r.status === "pending"
            ? "Presenta el código o el PDF al retirar y pagar. Si deseas cancelar, contacta a la tienda. Este comprobante no acredita un pago."
            : "Este documento conserva el detalle original del pedido."}
        </p>
      </div>
    </article>
  );
}
