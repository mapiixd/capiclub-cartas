import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { syncTcgcsv } from "@/server/tcgcsv";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const result = await syncTcgcsv(await getDb());
    console.info("TCGCSV sync", result);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error(
      "TCGCSV sync failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return NextResponse.json(
      {
        error:
          "No se pudo completar la descarga. La copia anterior sigue disponible.",
      },
      { status: 503 },
    );
  }
}
