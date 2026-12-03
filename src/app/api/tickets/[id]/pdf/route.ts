import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { getDb } from "@/server/db";
import { getTicket } from "@/server/inventory";
import { receiptPdf, pdfResponse } from "@/server/receipt-pdf";
import { ticketNumber } from "@/lib/format";
import { apiError } from "@/server/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const { id } = await params;
    if (!z.uuid().safeParse(id).success)
      return new Response("Ticket no encontrado.", { status: 404 });
    const detail = await getTicket(await getDb(), id);
    if (!detail) return new Response("Ticket no encontrado.", { status: 404 });
    const { ticket: t, lines } = detail;
    const number = ticketNumber(t.number);
    return pdfResponse(
      await receiptPdf({
        title: "Ticket de venta",
        number,
        status: t.status === "confirmed" ? "VENTA CONFIRMADA" : "VENTA ANULADA",
        customer: t.customer,
        date: t.created_at,
        total: t.total,
        notes: [t.notes, t.cancel_reason].filter(Boolean).join("\n"),
        footer: "Comprobante interno de venta. Gracias por tu compra.",
        lines,
      }),
      number,
    );
  } catch (error) {
    return apiError(error);
  }
}
