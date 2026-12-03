"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Pencil, PackagePlus, Plus } from "lucide-react";
import { gameNames, type StockItem } from "@/lib/types";
import { money } from "@/lib/format";
import { Alert, Busy, CardImage, Modal, adminRequest } from "./ui";
export function Inventory({ items }: { items: StockItem[] }) {
  const [query, setQuery] = useState("");
  const [game, setGame] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<StockItem | null>(null);
  const [visible, setVisible] = useState(30);
  const filtered = items.filter(
    (i) =>
      (!game || i.game === game) &&
      (!status ||
        (status === "available"
          ? i.active && i.quantity > (i.reservedQuantity ?? 0)
          : status === "empty"
            ? i.quantity === (i.reservedQuantity ?? 0)
            : !i.active)) &&
      `${i.name} ${i.code} ${i.variant}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Inventario de singles</h2>
          <p>{items.length} variantes registradas</p>
        </div>
      </div>
      <div className="table-toolbar">
        <label className="search-field">
          <Search size={18} />
          <input
            value={query}
            placeholder="Buscar por nombre o código…"
            aria-label="Buscar en inventario"
            onChange={(e) => {
              setQuery(e.target.value);
              setVisible(30);
            }}
          />
        </label>
        <select
          aria-label="Filtrar juego"
          value={game}
          onChange={(e) => {
            setGame(e.target.value);
            setVisible(30);
          }}
        >
          <option value="">Todos los juegos</option>
          <option value="pokemon">Pokémon</option>
          <option value="one-piece">One Piece</option>
        </select>
        <select
          aria-label="Filtrar estado"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setVisible(30);
          }}
        >
          <option value="">Todos los estados</option>
          <option value="available">Disponibles</option>
          <option value="empty">Sin unidades disponibles</option>
          <option value="hidden">Ocultas</option>
        </select>
      </div>
      {filtered.length ? (
        <>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Carta</th>
                  <th>Variante</th>
                  <th>Precio</th>
                  <th>Stock físico / disponible</th>
                  <th>Estado</th>
                  <th>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, visible).map((i) => (
                  <tr key={i.id}>
                    <td>
                      <div className="table-card">
                        <CardImage src={i.imageUrl} name={i.name} />
                        <div>
                          <strong>{i.name}</strong>
                          <span>
                            {gameNames[i.game]} · {i.code || "Sin código"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="table-stacked">
                        <span>{i.variant}</span>
                        <small>
                          {i.language} · {i.condition}
                        </small>
                      </div>
                    </td>
                    <td className="nowrap">
                      <strong>{money(i.price)}</strong>
                    </td>
                    <td>
                      <span
                        className={
                          i.quantity === 0 ? "stock-zero" : "stock-number"
                        }
                      >
                        {i.quantity}
                      </span>
                      <small className="stock-reserved-detail">
                        {i.reservedQuantity ?? 0} reservadas ·{" "}
                        {i.quantity - (i.reservedQuantity ?? 0)} disponibles
                      </small>
                    </td>
                    <td>
                      <span
                        className={`badge ${!i.active ? "badge-neutral" : i.quantity > (i.reservedQuantity ?? 0) ? "badge-green" : "badge-orange"}`}
                      >
                        {!i.active
                          ? "Oculta"
                          : i.quantity > (i.reservedQuantity ?? 0)
                            ? "Publicada"
                            : (i.reservedQuantity ?? 0) > 0
                              ? "Reservada"
                              : "Sin stock"}
                      </span>
                    </td>
                    <td>
                      <button
                        className="icon-button"
                        aria-label={`Editar ${i.name}`}
                        onClick={() => setEditing(i)}
                      >
                        <Pencil size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visible < filtered.length && (
            <div className="load-more">
              <button
                className="button button-outline"
                onClick={() => setVisible(visible + 30)}
              >
                Ver más cartas
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">
            <PackagePlus size={31} />
          </div>
          <h3>
            {items.length
              ? "No hay cartas con esos filtros"
              : "Tu carpeta comienza con una carta"}
          </h3>
          <p>
            {items.length
              ? "Prueba otro término o cambia los filtros."
              : "Busca una carta en el catálogo o agrégala manualmente para registrar tu primer ingreso."}
          </p>
          {!items.length && (
            <Link href="/admin/nueva-carta" className="button button-primary">
              <Plus size={18} />
              Agregar mi primera carta
            </Link>
          )}
        </div>
      )}
      {editing && (
        <EditStock
          key={editing.id}
          item={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
function EditStock({
  item,
  onClose,
}: {
  item: StockItem;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await adminRequest("edit-stock", {
        id: item.id,
        data: {
          price: Number(form.get("price")),
          quantity: Number(form.get("quantity")),
          expectedQuantity: item.quantity,
          active: form.get("active") === "on",
          reason: form.get("reason"),
        },
      });
      onClose();
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal title="Editar stock" onClose={onClose}>
      <form onSubmit={submit} className="form-stack modal-body">
        <div className="selected-card-mini">
          <CardImage src={item.imageUrl} name={item.name} />
          <div>
            <strong>{item.name}</strong>
            <p>
              {item.code} · {item.variant} · {item.language} · {item.condition}
            </p>
          </div>
        </div>
        {error && <Alert>{error}</Alert>}
        <div className="form-grid">
          <label>
            Precio de venta (CLP)
            <input
              name="price"
              type="number"
              min={0}
              max={100000000}
              step={1}
              defaultValue={item.price}
              required
            />
          </label>
          <label>
            Stock total actual
            <input
              name="quantity"
              type="number"
              min={item.reservedQuantity ?? 0}
              max={1000000}
              step={1}
              defaultValue={item.quantity}
              required
            />
          </label>
        </div>
        <label>
          Motivo del cambio
          <input
            name="reason"
            minLength={3}
            maxLength={300}
            required
            placeholder="Ej.: ajuste por conteo físico"
          />
        </label>
        <label className="checkbox-label">
          <input name="active" type="checkbox" defaultChecked={item.active} />
          Publicar en el catálogo cuando tenga stock
        </label>
        <p className="helper">
          El stock físico incluye {item.reservedQuantity ?? 0} unidades
          reservadas. Los cambios quedan registrados en el historial de
          movimientos.
        </p>
        <div className="form-actions">
          <button
            type="button"
            className="button button-outline"
            onClick={onClose}
          >
            Cancelar
          </button>
          <button className="button button-primary" disabled={busy}>
            {busy ? <Busy /> : "Guardar cambios"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
