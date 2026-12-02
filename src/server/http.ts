import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { DomainError } from "./inventory";

export function verifyOrigin(request: NextRequest) {
  const configured = process.env.APP_URL?.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production" && !configured)
    throw new DomainError(
      "Falta configurar el origen público de la aplicación.",
      503,
    );
  // Next's internal URL can use localhost even when the browser used 127.0.0.1.
  const expected =
    configured ||
    `${request.nextUrl.protocol}//${request.headers.get("host") ?? request.nextUrl.host}`;
  if (request.headers.get("origin") !== expected)
    throw new DomainError("La solicitud no proviene de este sitio.", 403);
}
export function apiError(error: unknown) {
  if (error instanceof ZodError)
    return NextResponse.json(
      { error: error.issues[0]?.message ?? "Revisa los datos ingresados." },
      { status: 400 },
    );
  if (error instanceof DomainError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  console.error(
    "Request failed:",
    error instanceof Error ? error.message : "Unknown error",
  );
  return NextResponse.json(
    { error: "No se pudo completar la operación. Intenta de nuevo." },
    { status: 500 },
  );
}
export async function readBody(request: NextRequest) {
  if (Number(request.headers.get("content-length") ?? 0) > 100_000)
    throw new DomainError("La solicitud es demasiado grande.", 413);
  const text = await request.text();
  if (text.length > 100_000)
    throw new DomainError("La solicitud es demasiado grande.", 413);
  try {
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error("Invalid body");
    return parsed;
  } catch {
    throw new DomainError("La solicitud no contiene datos válidos.");
  }
}
