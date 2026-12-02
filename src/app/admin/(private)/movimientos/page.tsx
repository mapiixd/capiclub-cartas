import { History } from "lucide-react";
import { getDb } from "@/server/db";
import { listMovements } from "@/server/inventory";
import { dateTime, ticketNumber } from "@/lib/format";
import { requireAdminPage } from "@/server/auth";
export const metadata = { title: "Movimientos de stock" };
const labels: Record<string, string> = {
  entry: "Ingreso",
  adjustment: "Ajuste",
  sale: "Venta",
  cancellation: "Anulación",
};
export default async function Movements() {
  await requireAdminPage();
  const rows = await listMovements(await getDb());
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow muted">HISTORIAL</span>
          <h1>Cada movimiento cuenta.</h1>
          <p>Ingresos, ajustes, ventas y anulaciones en un solo lugar.</p>
        </div>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Movimientos de stock</h2>
            <p>Últimos 200 registros</p>
          </div>
        </div>
        {rows.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Carta</th>
                  <th>Movimiento</th>
                  <th>Cambio</th>
                  <th>Stock</th>
                  <th>Motivo</th>
                  <th>Responsable</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={String(row.id)}>
                    <td className="nowrap">
                      {dateTime(String(row.created_at))}
                    </td>
                    <td>
                      <div className="table-stacked">
                        <strong>{String(row.name)}</strong>
                        <small>
                          {String(row.code)} · {String(row.variant)}
                        </small>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-neutral">
                        {labels[String(row.kind)] || String(row.kind)}
                      </span>
                    </td>
                    <td>
                      <strong
                        className={
                          Number(row.delta) > 0
                            ? "positive-text"
                            : Number(row.delta) < 0
                              ? "danger-text"
                              : ""
                        }
                      >
                        {Number(row.delta) > 0 ? "+" : ""}
                        {String(row.delta)}
                      </strong>
                    </td>
                    <td className="nowrap">
                      {String(row.previous_quantity)} →{" "}
                      {String(row.resulting_quantity)}
                    </td>
                    <td>
                      <div className="table-stacked">
                        <span>{String(row.reason)}</span>
                        {row.ticket_number != null && (
                          <small>
                            {ticketNumber(Number(row.ticket_number))}
                          </small>
                        )}
                      </div>
                    </td>
                    <td>{String(row.admin_name)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon">
              <History size={32} />
            </div>
            <h3>Todo comienza con el primer ingreso</h3>
            <p>Aquí verás cómo cambia el stock de tu carpeta.</p>
          </div>
        )}
      </section>
    </>
  );
}
