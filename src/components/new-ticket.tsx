"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Plus,
  Minus,
  Search,
  Trash2,
  ReceiptText,
  ShoppingBag,
  RefreshCw,
} from "lucide-react";
import type { StockItem } from "@/lib/types";
import { gameNames } from "@/lib/types";
import { money } from "@/lib/format";
import { Alert, Busy, CardImage, Modal, adminRequest } from "./ui";
export function NewTicket({ items }: { items: StockItem[] }) {
  const [query, setQuery] = useState("");
  const [game, setGame] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customer, setCustomer] = useState("");
  const [notes, setNotes] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestKey = useRef<string | null>(null);
  const router = useRouter();
  const filtered = items
    .filter(
      (i) =>
        (!game || i.game === game) &&
        `${i.name} ${i.code} ${i.variant}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .slice(0, 40);
  const lines = Object.entries(cart).flatMap(([id, quantity]) => {
    const item = items.find((i) => i.id === id);
    return item ? [{ item, quantity }] : [];
  });
  const total = lines.reduce((n, l) => n + l.item.price * l.quantity, 0);
  const units = lines.reduce((n, l) => n + l.quantity, 0);
  function update(id: string, quantity: number) {
    if (busy) return;
    requestKey.current = null;
    setCart((previous) => {
      const next = { ...previous };
      if (quantity <= 0) delete next[id];
      else next[id] = quantity;
      return next;
    });
  }
  async function save() {
    setBusy(true);
    setError("");
    requestKey.current ??= crypto.randomUUID();
    try {
      const result = await adminRequest("create-ticket", {
        data: {
          requestKey: requestKey.current,
          customer,
          notes,
          lines: lines.map((l) => ({
            stockId: l.item.id,
            quantity: l.quantity,
            expectedPrice: l.item.price,
          })),
        },
      });
      router.push(`/admin/tickets/${result.id}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      setConfirm(false);
    }
  }
  return (
    <div className="sale-layout">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Cartas disponibles</h2>
            <p>Selecciona la variante, idioma y condición correctos.</p>
          </div>
          <button
            className="icon-button"
            title="Actualizar stock"
            aria-label="Actualizar stock"
            onClick={() => router.refresh()}
          >
            <RefreshCw size={18} />
          </button>
        </div>
        <div className="table-toolbar">
          <label className="search-field">
            <Search size={17} />
            <input
              aria-label="Buscar carta para vender"
              placeholder="Nombre o código…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            value={game}
            onChange={(e) => setGame(e.target.value)}
            aria-label="Juego"
          >
            <option value="">Todos los juegos</option>
            <option value="pokemon">Pokémon</option>
            <option value="one-piece">One Piece</option>
          </select>
        </div>
        <div className="sale-products">
          {filtered.map((i) => (
            <div key={i.id} className="sale-product">
              <CardImage src={i.imageUrl} name={i.name} />
              <div className="sale-product-info">
                <strong>{i.name}</strong>
                <span>
                  {i.code} · {gameNames[i.game]}
                </span>
                <small>
                  {i.variant} · {i.language} · {i.condition}
                </small>
                <b>{money(i.price)}</b>
              </div>
              <div className="sale-product-action">
                <small>{i.quantity} en stock</small>
                <button
                  className="button button-outline button-small"
                  disabled={busy || (cart[i.id] || 0) >= i.quantity}
                  onClick={() => update(i.id, (cart[i.id] || 0) + 1)}
                >
                  <Plus size={16} />
                  Agregar
                </button>
              </div>
            </div>
          ))}
          {!filtered.length && (
            <div className="empty-state compact">
              <ShoppingBag size={30} />
              <h3>
                {items.length
                  ? "Sin coincidencias"
                  : "No hay cartas disponibles"}
              </h3>
              <p>
                {items.length
                  ? "Prueba otra búsqueda."
                  : "Ingresa cartas al inventario antes de registrar una venta."}
              </p>
              {!items.length && (
                <Link
                  href="/admin/nueva-carta"
                  className="button button-outline"
                >
                  Agregar cartas
                </Link>
              )}
            </div>
          )}
          {filtered.length === 40 && (
            <p className="helper panel-body">
              Se muestran hasta 40 coincidencias. Usa el buscador para encontrar
              una carta específica.
            </p>
          )}
        </div>
      </section>
      <section className="panel ticket-cart">
        <div className="panel-heading">
          <div>
            <h2>
              <ReceiptText size={19} />
              Ticket de venta
            </h2>
            <p>
              {units}{" "}
              {units === 1 ? "unidad seleccionada" : "unidades seleccionadas"}
            </p>
          </div>
        </div>
        <div className="panel-body form-stack">
          {error && <Alert>{error}</Alert>}
          {lines.length ? (
            <div className="cart-lines">
              {lines.map(({ item, quantity }) => (
                <div key={item.id} className="cart-line">
                  <div className="cart-line-top">
                    <strong>{item.name}</strong>
                    <button
                      className="icon-button"
                      disabled={busy}
                      aria-label={`Quitar ${item.name}`}
                      onClick={() => update(item.id, 0)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <small>
                    {item.code} · {item.variant} · {item.language} ·{" "}
                    {item.condition}
                  </small>
                  <div className="cart-line-bottom">
                    <div className="quantity-control">
                      <button
                        aria-label={`Quitar una unidad de ${item.name}`}
                        disabled={busy}
                        onClick={() => update(item.id, quantity - 1)}
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        aria-label={`Cantidad de ${item.name}`}
                        min={1}
                        max={item.quantity}
                        step={1}
                        value={quantity}
                        disabled={busy}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (
                            Number.isInteger(value) &&
                            value > 0 &&
                            value <= item.quantity
                          )
                            update(item.id, value);
                        }}
                      />
                      <button
                        aria-label={`Agregar una unidad de ${item.name}`}
                        disabled={busy || quantity >= item.quantity}
                        onClick={() => update(item.id, quantity + 1)}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <strong>{money(item.price * quantity)}</strong>
                  </div>
                  {quantity > item.quantity && (
                    <span className="error-text">
                      El stock disponible cambió.
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="cart-empty">
              <ShoppingBag size={31} strokeWidth={1.3} />
              <p>
                Agrega las cartas que
                <br />
                llevará el cliente.
              </p>
            </div>
          )}
          <label>
            Cliente (opcional)
            <input
              maxLength={150}
              placeholder="Nombre o referencia"
              disabled={busy}
              value={customer}
              onChange={(e) => {
                setCustomer(e.target.value);
                requestKey.current = null;
              }}
            />
          </label>
          <label>
            Notas (opcional)
            <textarea
              rows={2}
              maxLength={1000}
              placeholder="Algún detalle de la venta…"
              disabled={busy}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                requestKey.current = null;
              }}
            />
          </label>
          <div className="ticket-total">
            <span>Total</span>
            <strong>{money(total)}</strong>
          </div>
          <button
            className="button button-primary full-width"
            disabled={
              busy ||
              !lines.length ||
              lines.some((l) => l.quantity > l.item.quantity)
            }
            onClick={() => setConfirm(true)}
          >
            {busy ? (
              <Busy />
            ) : (
              <>
                <CheckIcon />
                Confirmar venta
              </>
            )}
          </button>
          <p className="helper center">
            El stock se descuenta únicamente al confirmar.
          </p>
        </div>
      </section>
      {confirm && (
        <Modal
          title="Confirmar venta"
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <div className="modal-body form-stack">
            <p>
              Se generará un ticket por{" "}
              <strong>
                {units} {units === 1 ? "unidad" : "unidades"}
              </strong>{" "}
              y se
              {units === 1
                ? " descontará del inventario."
                : " descontarán del inventario."}
            </p>
            <div className="confirmation-total">
              <span>Total de la venta</span>
              <strong>{money(total)}</strong>
            </div>
            <p className="helper">
              El servidor validará el stock y los precios actuales antes de
              guardar. Si necesitas cancelar después, puedes anular el ticket.
            </p>
            <div className="form-actions">
              <button
                className="button button-outline"
                disabled={busy}
                onClick={() => setConfirm(false)}
              >
                Revisar
              </button>
              <button
                className="button button-primary"
                disabled={busy}
                onClick={save}
              >
                {busy ? <Busy /> : "Confirmar y generar ticket"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function CheckIcon() {
  return <ReceiptText size={18} />;
}
