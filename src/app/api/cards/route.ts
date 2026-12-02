import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { cardDetail, searchCards } from "@/server/cards";
import { apiError } from "@/server/http";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const query = request.nextUrl.searchParams;
    const game = z.enum(["pokemon", "one-piece"]).parse(query.get("game"));
    const language = query.get("language") ?? "en";
    const id = query.get("id");
    if (id && game === "pokemon")
      return NextResponse.json({ card: await cardDetail(id, language) });
    return NextResponse.json(
      await searchCards(game, (query.get("q") ?? "").trim(), language),
    );
  } catch (error) {
    return apiError(error);
  }
}
