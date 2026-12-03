import Link from "next/link";
import { Plus, ReceiptText, Layers3, Boxes, Wallet } from "lucide-react";
import { Inventory } from "@/components/inventory";
import { getDb } from "@/server/db";
import { listStock } from "@/server/inventory";
import { money } from "@/lib/format";
import { requireAdminPage } from "@/server/auth";
export default async function AdminHome() {
  await requireAdminPage();
  const items = await listStock(await getDb(), true);
  const active = items.filter((i) => i.active);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow muted">ADMINISTRACIÓN</span>
          <h1>Tu carpeta, al día.</h1>
          <p>Administra las cartas disponibles y registra cada venta.</p>
        </div>
        <div className="heading-actions">
          <Link className="button button-outline" href="/admin/tickets/nuevo">
            <ReceiptText size={18} />
            Nueva venta
          </Link>
          <Link className="button button-primary" href="/admin/nueva-carta">
            <Plus size={19} />
            Agregar cartas
          </Link>
        </div>
      </div>
      <div className="stats-grid">
        <div className="stat-card">
          <span>
            <Layers3 size={19} />
            Cartas publicadas
          </span>
          <strong>
            {
              active.filter((i) => i.quantity > (i.reservedQuantity ?? 0))
                .length
            }
          </strong>
          <small>Variantes con stock disponible</small>
        </div>
        <div className="stat-card">
          <span>
            <Boxes size={19} />
            Unidades en stock
          </span>
          <strong>{active.reduce((n, i) => n + i.quantity, 0)}</strong>
          <small>
            Incluye {items.reduce((n, i) => n + (i.reservedQuantity ?? 0), 0)}{" "}
            unidades reservadas ·{" "}
            <Link href="/admin/reservas" className="table-link">
              Ver reservas
            </Link>
          </small>
        </div>
        <div className="stat-card">
          <span>
            <Wallet size={19} />
            Valor del inventario
          </span>
          <strong>
            {money(active.reduce((n, i) => n + i.quantity * i.price, 0))}
          </strong>
          <small>Según precios de venta actuales</small>
        </div>
      </div>
      <Inventory items={items} />
    </>
  );
}
