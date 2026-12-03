import { getDb } from "@/server/db";
import { getReservation } from "@/server/reservations";
import { apiError } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const headers = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
  };
  try {
    const { token } = await params;
    if (!/^[a-f0-9]{64}$/.test(token))
      return Response.json(
        { error: "Pedido no encontrado." },
        { status: 404, headers },
      );
    const detail = await getReservation(await getDb(), { token });
    if (!detail)
      return Response.json(
        { error: "Pedido no encontrado." },
        { status: 404, headers },
      );
    return Response.json(
      { number: detail.reservation.number, status: detail.reservation.status },
      { headers },
    );
  } catch (error) {
    return apiError(error);
  }
}
