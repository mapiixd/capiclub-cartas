import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdminPage } from "@/server/auth";
import { getDb } from "@/server/db";
import { getReservation } from "@/server/reservations";
import { reservationNumber, ticketNumber } from "@/lib/format";
import { ReservationReceipt } from "@/components/reservation-receipt";
import { ReservationActions } from "@/components/reservation-actions";
export const metadata = { title: "Detalle de reserva" };
export default async function AdminReservation({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const detail = await getReservation(await getDb(), { id });
  if (!detail) notFound();
  const r = detail.reservation;
  return (
    <>
      <Link href="/admin/reservas" className="back-link no-print">
        Volver a reservas
      </Link>
      <div className="page-heading no-print">
        <div>
          <span className="eyebrow muted">PEDIDO DE CLIENTE</span>
          <h1>{reservationNumber(r.number)}</h1>
          <p>
            {r.status === "pending"
              ? "Estas unidades están apartadas y no se pueden vender a otro cliente."
              : r.status === "completed"
                ? "El retiro fue registrado."
                : "Reserva cancelada y unidades liberadas."}
          </p>
        </div>
        <ReservationActions
          id={id}
          pending={r.status === "pending"}
          total={r.total}
        />
      </div>
      {r.ticket_id && (
        <p className="reservation-ticket-link no-print">
          <Link className="table-link" href={`/admin/tickets/${r.ticket_id}`}>
            Ver venta {ticketNumber(r.ticket_number!)}
            {r.ticket_status === "cancelled" ? " (anulada)" : ""}
          </Link>
        </p>
      )}
      <ReservationReceipt detail={detail} />
      {r.resolved_by_name && (
        <p className="helper reservation-private-note">
          Responsable: {r.resolved_by_name}
        </p>
      )}
    </>
  );
}
