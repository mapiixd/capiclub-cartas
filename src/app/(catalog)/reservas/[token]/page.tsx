import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { getDb } from "@/server/db";
import { getReservation } from "@/server/reservations";
import { reservationNumber } from "@/lib/format";
import { ReservationReceipt } from "@/components/reservation-receipt";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Tu reserva",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function CustomerReservation({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();
  const detail = await getReservation(await getDb(), { token });
  if (!detail) notFound();
  const r = detail.reservation;
  return (
    <main className="public-main reservation-page">
      <Link className="back-link no-print" href="/carrito">
        Volver al carrito y mis reservas
      </Link>
      <div className="page-heading no-print">
        <div>
          <span className="eyebrow muted">TU PEDIDO</span>
          <h1>{reservationNumber(r.number)}</h1>
          <p>
            {r.status === "pending"
              ? "Reserva confirmada. Guarda el PDF o este enlace para retirar tus cartas."
              : "Consulta el detalle y el estado de tu pedido."}
          </p>
        </div>
        <a
          className="button button-primary"
          href={`/api/reservations/${token}/pdf`}
        >
          <Download size={18} />
          Descargar ticket PDF
        </a>
      </div>
      <ReservationReceipt detail={detail} />
      <p className="helper reservation-private-note no-print">
        Este enlace permite consultar tu pedido. Guárdalo para ti y presenta el
        código en la tienda.
      </p>
    </main>
  );
}
