"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, Trash2, RefreshCw } from "lucide-react";
import type { StockItem } from "@/lib/types";
import { money, reservationNumber } from "@/lib/format";
import { Alert, Busy, CardImage } from "./ui";
import { useCart } from "./cart-provider";

export function CustomerCart({ items }: { items: StockItem[] }) {
  const cart = useCart();
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const inFlight = useRef(false);
  const [recoveryToken, setRecoveryToken] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem("capiclub-pending-reservation") ?? "null",
      );
      if (/^[a-f0-9]{64}$/.test(saved?.accessToken))
        setRecoveryToken(saved.accessToken);
    } catch {}
  }, []);
  async function recover() {
    if (busy || !recoveryToken) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/reservations/${recoveryToken}`, {
        cache: "no-store",
      });
      if (response.status === 404) {
        sessionStorage.removeItem("capiclub-pending-reservation");
        setRecoveryToken("");
        setError(
          "La solicitud anterior no generó una reserva. Revisa el carrito y vuelve a confirmar.",
        );
        return;
      }
      if (!response.ok)
        throw new Error(
          "No pudimos comprobar el pedido. Intenta de nuevo antes de crear otra reserva.",
        );
      const result = await response.json();
      cart.finish(recoveryToken, result.number);
      sessionStorage.removeItem("capiclub-pending-reservation");
      router.push(`/reservas/${recoveryToken}`);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No pudimos comprobar el pedido.",
      );
    } finally {
      setBusy(false);
    }
  }
  const total = cart.entries.reduce(
    (sum, row) => sum + row.quantity * row.expectedPrice,
    0,
  );
  const invalid = cart.entries.some((row) => {
    const item = items.find((i) => i.id === row.stockId);
    return (
      !item || row.quantity > item.quantity || row.expectedPrice !== item.price
    );
  });
  const changedPrices = cart.entries.some((row) => {
    const item = items.find((i) => i.id === row.stockId);
    return item && row.expectedPrice !== item.price;
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      customer: String(form.get("customer") ?? ""),
      phone: String(form.get("phone") ?? ""),
      notes: String(form.get("notes") ?? ""),
      lines: cart.entries.map((row) => ({
        stockId: row.stockId,
        quantity: row.quantity,
        expectedPrice: row.expectedPrice,
      })),
    };
    let attemptToken = "";
    let rejected = false;
    try {
      const fingerprint = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(JSON.stringify(payload)),
          ),
        ),
      )
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("");
      let identity:
        | { fingerprint: string; requestKey: string; accessToken: string }
        | undefined;
      try {
        const stored = JSON.parse(
          sessionStorage.getItem("capiclub-pending-reservation") ?? "null",
        );
        if (
          stored?.fingerprint === fingerprint &&
          /^[a-f0-9]{64}$/.test(stored.accessToken) &&
          typeof stored.requestKey === "string"
        )
          identity = stored;
      } catch {}
      identity ??= {
        fingerprint,
        requestKey: crypto.randomUUID(),
        accessToken: Array.from(crypto.getRandomValues(new Uint8Array(32)))
          .map((v) => v.toString(16).padStart(2, "0"))
          .join(""),
      };
      // A network retry reuses the same identity, avoiding duplicate reservations.
      sessionStorage.setItem(
        "capiclub-pending-reservation",
        JSON.stringify(identity),
      );
      attemptToken = identity.accessToken;
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          requestKey: identity.requestKey,
          accessToken: identity.accessToken,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        rejected = true;
        sessionStorage.removeItem("capiclub-pending-reservation");
        throw new Error(result.error ?? "No se pudo reservar el pedido.");
      }
      cart.finish(identity.accessToken, result.number);
      sessionStorage.removeItem("capiclub-pending-reservation");
      router.push(`/reservas/${identity.accessToken}`);
      router.refresh();
    } catch (e) {
      if (attemptToken && !rejected) setRecoveryToken(attemptToken);
      setError(
        e instanceof Error
          ? e.message
          : "No pudimos confirmar la reserva. Intenta nuevamente.",
      );
      router.refresh();
      setBusy(false);
      inFlight.current = false;
    }
  }
  return (
    <main className="public-main cart-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow muted">RETIRO EN TIENDA</span>
          <h1>Tu próxima colección.</h1>
          <p>Revisa las cartas y confirma tu reserva. Pagarás al retirarlas.</p>
        </div>
        <Link href="/" className="button button-outline">
          Seguir viendo cartas
        </Link>
      </div>
      {recoveryToken && (
        <section
          className="panel panel-padding recent-reservations"
          role="status"
        >
          <h2>Comprueba tu última solicitud</h2>
          <p>
            La confirmación anterior se interrumpió. Comprueba si el pedido se
            guardó antes de volver a reservar.
          </p>
          <button
            type="button"
            className="button button-outline"
            onClick={recover}
            disabled={busy}
          >
            {busy ? (
              <Busy>Comprobando…</Busy>
            ) : (
              "Comprobar y recuperar mi reserva"
            )}
          </button>
          {error && <Alert>{error}</Alert>}
        </section>
      )}
      {!cart.ready ? (
        <p role="status">Cargando tu carrito…</p>
      ) : !cart.entries.length ? (
        <section className="panel empty-state">
          <div className="empty-icon">
            <ShoppingBag size={30} />
          </div>
          <h2>Tu carrito está esperando su primera carta</h2>
          <p>Explora la carpeta y añade las cartas que quieras reservar.</p>
          <Link href="/" className="button button-primary">
            Explorar cartas
          </Link>
        </section>
      ) : (
        <div className="sale-layout customer-checkout">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Tu carrito</h2>
                <p>Las unidades quedan reservadas al confirmar.</p>
              </div>
              <button
                className="icon-button"
                aria-label="Actualizar disponibilidad"
                disabled={busy}
                onClick={() => router.refresh()}
              >
                <RefreshCw size={18} />
              </button>
            </div>
            <div className="customer-cart-lines">
              {cart.entries.map((row) => {
                const item = items.find((i) => i.id === row.stockId);
                return (
                  <div className="customer-cart-line" key={row.stockId}>
                    <CardImage src={row.imageUrl} name={row.name} />
                    <div className="customer-cart-description">
                      <strong>{row.name}</strong>
                      <small>
                        {row.code} · {row.setName}
                      </small>
                      <small>
                        {row.variant} · {row.language} · {row.condition}
                      </small>
                      <strong>{money(row.expectedPrice)}</strong>
                      {!item ? (
                        <p className="error-text">
                          Ya no está disponible. Retírala del carrito.
                        </p>
                      ) : (
                        <>
                          <small>{item.quantity} disponibles</small>
                          {row.quantity > item.quantity && (
                            <p className="error-text">
                              Reduce la cantidad para continuar.
                            </p>
                          )}
                          {item.price !== row.expectedPrice && (
                            <p className="error-text">
                              Precio actualizado: {money(item.price)}. Revisa y
                              acepta el cambio.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                    <div className="customer-cart-controls">
                      <label>
                        Cantidad
                        <input
                          aria-label={`Cantidad de ${row.name}`}
                          type="number"
                          min={1}
                          max={item?.quantity || row.quantity}
                          step={1}
                          value={row.quantity}
                          disabled={busy}
                          onChange={(e) => {
                            const value = Number(e.target.value);
                            if (Number.isFinite(value) && value >= 1)
                              cart.update(row.stockId, value);
                          }}
                        />
                      </label>
                      <button
                        className="icon-button danger-text"
                        aria-label={`Quitar ${row.name}`}
                        disabled={busy}
                        onClick={() => cart.update(row.stockId, 0)}
                      >
                        <Trash2 size={18} />
                      </button>
                      <strong>{money(row.expectedPrice * row.quantity)}</strong>
                    </div>
                  </div>
                );
              })}
            </div>
            {changedPrices && (
              <div className="panel-padding">
                <button
                  className="button button-outline"
                  disabled={busy}
                  onClick={() => cart.refreshPrices(items)}
                >
                  Aceptar precios actualizados
                </button>
              </div>
            )}
          </section>
          <section className="panel checkout-summary">
            <div className="panel-heading">
              <div>
                <h2>Reserva para retirar</h2>
                <p>Sin pago en línea ni cuenta de usuario.</p>
              </div>
            </div>
            <form className="form-stack panel-padding" onSubmit={submit}>
              {error && <Alert>{error}</Alert>}
              <label>
                Nombre del cliente
                <input
                  name="customer"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={150}
                  disabled={busy}
                />
              </label>
              <label>
                Teléfono de contacto
                <input
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  minLength={8}
                  maxLength={30}
                  placeholder="Ej.: +56 9 1234 5678"
                  disabled={busy}
                />
              </label>
              <label>
                Notas para la tienda (opcional)
                <textarea
                  name="notes"
                  rows={3}
                  maxLength={1000}
                  disabled={busy}
                />
              </label>
              <div className="ticket-total">
                <span>Total a pagar en tienda</span>
                <strong>{money(total)}</strong>
              </div>
              <p className="helper">
                Al confirmar, apartaremos las cartas a tu nombre. Recibirás un
                código y un ticket PDF para presentar al retirar. Para cancelar
                la reserva, contacta a la tienda.
              </p>
              <button
                className="button button-primary full-width"
                disabled={
                  busy || invalid || !cart.entries.length || !!recoveryToken
                }
              >
                {busy ? <Busy>Confirmando reserva…</Busy> : "Confirmar reserva"}
              </button>
              {invalid && (
                <p className="error-text" role="alert">
                  Revisa las cartas marcadas antes de confirmar.
                </p>
              )}
            </form>
          </section>
        </div>
      )}
      {cart.recent.length > 0 && (
        <section className="panel recent-reservations">
          <div className="panel-heading">
            <div>
              <h2>Tus reservas en este dispositivo</h2>
              <p>Guarda también el PDF o el enlace de cada pedido.</p>
            </div>
          </div>
          <ul>
            {cart.recent.map((row) => (
              <li key={row.token}>
                <Link className="table-link" href={`/reservas/${row.token}`}>
                  {reservationNumber(row.number)} · Consultar pedido
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
