import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { getDb } from "@/server/db";
import { getReservation } from "@/server/reservations";
import {
  receiptPdf,
  pdfResponse,
  reservationReceiptData,
} from "@/server/receipt-pdf";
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
      return new Response("Pedido no encontrado.", { status: 404 });
    const detail = await getReservation(await getDb(), { id });
    if (!detail) return new Response("Pedido no encontrado.", { status: 404 });
    const data = reservationReceiptData(detail);
    return pdfResponse(await receiptPdf(data), data.number);
  } catch (error) {
    return apiError(error);
  }
}
