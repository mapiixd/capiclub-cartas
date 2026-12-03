"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Printer, Ban, Download } from "lucide-react";
import { Alert, Busy, Modal, adminRequest } from "./ui";
export function TicketActions({
  id,
  cancelled,
}: {
  id: string;
  cancelled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await adminRequest("cancel-ticket", { id, reason: form.get("reason") });
      setOpen(false);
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
        {!cancelled && (
          <button
            className="button button-outline danger-text"
            onClick={() => setOpen(true)}
          >
            <Ban size={17} />
            Anular venta
          </button>
        )}
        <a className="button button-primary" href={`/api/tickets/${id}/pdf`}>
          <Download size={18} />
          Descargar PDF
        </a>
        <button
          className="button button-primary"
          onClick={() => window.print()}
        >
          <Printer size={18} />
          Imprimir
        </button>
      </div>
      {open && (
        <Modal
          title="Anular esta venta"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <form onSubmit={submit} className="modal-body form-stack">
            <p>
              Se devolverán al stock todas las unidades de este ticket. La venta
              y su historial se conservarán.
            </p>
            {error && <Alert>{error}</Alert>}
            <label>
              Motivo de anulación
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={300}
                rows={3}
                placeholder="Ej.: el cliente canceló la compra"
              />
            </label>
            <div className="form-actions">
              <button
                type="button"
                className="button button-outline"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Mantener venta
              </button>
              <button className="button button-danger" disabled={busy}>
                {busy ? <Busy /> : "Anular y devolver stock"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
