"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Ban, Check, Download } from "lucide-react";
import { money } from "@/lib/format";
import { Alert, Busy, Modal, adminRequest } from "./ui";
export function ReservationActions({
  id,
  pending,
  total,
}: {
  id: string;
  pending: boolean;
  total: number;
}) {
  const [action, setAction] = useState<"complete" | "cancel" | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await adminRequest(
        action === "complete" ? "complete-reservation" : "cancel-reservation",
        { id, reason: String(form.get("reason") ?? "") },
      );
      setAction(null);
      if (result.ticketId) router.push(`/admin/tickets/${result.ticketId}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="heading-actions">
        {pending && (
          <>
            <button
              className="button button-outline danger-text"
              onClick={() => {
                setError("");
                setAction("cancel");
              }}
            >
              <Ban size={17} />
              Cancelar reserva
            </button>
            <button
              className="button button-primary"
              onClick={() => {
                setError("");
                setAction("complete");
              }}
            >
              <Check size={18} />
              Efectuar compra
            </button>
          </>
        )}
        <a
          className="button button-outline"
          href={`/api/admin/reservations/${id}/pdf`}
        >
          <Download size={18} />
          Ticket PDF
        </a>
      </div>
      {action && (
        <Modal
          title={
            action === "complete"
              ? "Confirmar pago y retiro"
              : "Cancelar reserva"
          }
          onClose={() => {
            if (!busy) setAction(null);
          }}
        >
          <form className="modal-body form-stack" onSubmit={submit}>
            {error && <Alert>{error}</Alert>}
            {action === "complete" ? (
              <>
                <p>
                  Confirma cuando el cliente haya pagado y retire las cartas. Se
                  registrará la venta al precio reservado y se generará su
                  ticket.
                </p>
                <div className="confirmation-total">
                  <span>Total a cobrar</span>
                  <strong>{money(total)}</strong>
                </div>
              </>
            ) : (
              <>
                <p>
                  Se liberarán todas las unidades de este pedido para que
                  vuelvan a estar disponibles. Se conservará el historial.
                </p>
                <label>
                  Motivo de cancelación
                  <textarea
                    name="reason"
                    required
                    minLength={3}
                    maxLength={300}
                    rows={3}
                    disabled={busy}
                  />
                </label>
              </>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="button button-outline"
                disabled={busy}
                onClick={() => setAction(null)}
              >
                Volver
              </button>
              <button
                className={`button ${action === "complete" ? "button-primary" : "button-danger"}`}
                disabled={busy}
              >
                {busy ? (
                  <Busy />
                ) : action === "complete" ? (
                  "Confirmar pago y generar venta"
                ) : (
                  "Cancelar y liberar stock"
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
