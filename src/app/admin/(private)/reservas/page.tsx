import { requireAdminPage } from "@/server/auth";
import { getDb } from "@/server/db";
import { listReservations } from "@/server/reservations";
import { ReservationsList } from "@/components/reservations-list";
export const metadata = { title: "Reservas de clientes" };
export default async function ReservationsPage() {
  await requireAdminPage();
  const items = await listReservations(await getDb());
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow muted">RETIRO EN TIENDA</span>
          <h1>Sus próximas cartas, apartadas.</h1>
          <p>
            Completa la compra cuando el cliente retire o cancela para liberar
            las unidades. Se muestran hasta 500 pedidos, con los pendientes
            primero.
          </p>
        </div>
      </div>
      <ReservationsList items={items} />
    </>
  );
}
