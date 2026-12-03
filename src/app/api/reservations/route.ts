import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { createReservation } from "@/server/reservations";
import { apiError, readBody, verifyOrigin } from "@/server/http";
import { reservationSchema } from "@/lib/validation";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    verifyOrigin(request);
    const data = reservationSchema.parse(await readBody(request));
    const identifier =
      request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "local";
    const result = await createReservation(await getDb(), data, identifier);
    return NextResponse.json(
      { number: result.number, url: `/reservas/${data.accessToken}` },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
