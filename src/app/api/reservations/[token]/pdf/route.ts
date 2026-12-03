import { getDb } from "@/server/db";
import { getReservation } from "@/server/reservations";
import {
  receiptPdf,
  pdfResponse,
  reservationReceiptData,
} from "@/server/receipt-pdf";
import { apiError } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    const detail = await getReservation(await getDb(), { token });
    if (!detail)
      return new Response("Pedido no encontrado.", {
        status: 404,
        headers: { "Cache-Control": "private, no-store" },
      });
    const data = reservationReceiptData(detail);
    return pdfResponse(await receiptPdf(data), data.number);
  } catch (error) {
    return apiError(error);
  }
}
