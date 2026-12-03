"use client";
import Link from "next/link";
import { useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Reservation } from "@/lib/types";
import { dateTime, money, reservationNumber } from "@/lib/format";
export function ReservationsList({ items }: { items: Reservation[] }) {
  const [status, setStatus] = useState("pending"),
    [query, setQuery] = useState("");
  const router = useRouter();
  const rows = items.filter(
    (row) =>
      (!status || row.status === status) &&
      `${row.customer} ${row.phone} ${reservationNumber(row.number)}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Pedidos de clientes</h2>
          <p>
            {items.filter((r) => r.status === "pending").length} pendientes de
            retiro
          </p>
        </div>
        <button
          className="button button-outline"
          onClick={() => router.refresh()}
        >
          <RefreshCw size={16} />
          Actualizar
        </button>
      </div>
      <div className="table-toolbar">
        <label className="search-field">
          <Search size={18} />
          <input
            aria-label="Buscar reserva"
            placeholder="Código, cliente o teléfono…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Estado de la reserva"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="pending">Pendientes de retiro</option>
          <option value="completed">Retiradas</option>
          <option value="cancelled">Canceladas</option>
          <option value="">Todos los estados</option>
        </select>
      </div>
      {rows.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Teléfono</th>
                <th>Total</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link
                      className="table-link"
                      href={`/admin/reservas/${r.id}`}
                    >
                      {reservationNumber(r.number)}
                    </Link>
                  </td>
                  <td className="nowrap">{dateTime(r.created_at)}</td>
                  <td>{r.customer}</td>
                  <td>{r.phone}</td>
                  <td className="nowrap">
                    <strong>{money(r.total)}</strong>
                  </td>
                  <td>
                    <span
                      className={`badge ${r.status === "pending" ? "badge-orange" : r.status === "completed" ? "badge-green" : "badge-neutral"}`}
                    >
                      {r.status === "pending"
                        ? "Pendiente"
                        : r.status === "completed"
                          ? r.ticket_status === "cancelled"
                            ? "Venta anulada"
                            : "Retirado"
                          : "Cancelado"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <h3>No hay reservas con estos filtros</h3>
          <p>Los pedidos confirmados por los clientes aparecerán aquí.</p>
        </div>
      )}
    </section>
  );
}
