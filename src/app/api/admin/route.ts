import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  editStockSchema,
  loginSchema,
  saleSchema,
  setupSchema,
  stockSchema,
} from "@/lib/validation";
import { login, logout, requireAdmin, setupAdmin } from "@/server/auth";
import { getDb } from "@/server/db";
import {
  addStock,
  cancelTicket,
  createTicket,
  DomainError,
  editStock,
} from "@/server/inventory";
import { apiError, readBody, verifyOrigin } from "@/server/http";
import { resolveReservation } from "@/server/reservations";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    verifyOrigin(request);
    const body = await readBody(request);
    if (body.action === "login") {
      const data = loginSchema.parse(body);
      await login(data.email, data.password);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "setup") {
      const data = setupSchema.parse(body);
      await setupAdmin(data.name, data.email, data.password, data.token);
      return NextResponse.json({ ok: true });
    }
    const admin = await requireAdmin();
    if (body.action === "logout") {
      await logout();
      return NextResponse.json({ ok: true });
    }
    const db = await getDb();
    if (
      body.action === "complete-reservation" ||
      body.action === "cancel-reservation"
    ) {
      const result = await resolveReservation(
        db,
        admin.id,
        z.uuid().parse(body.id),
        body.action === "complete-reservation" ? "complete" : "cancel",
        body.action === "cancel-reservation"
          ? z.string().parse(body.reason)
          : "",
      );
      return NextResponse.json({ ok: true, ...result });
    }
    if (body.action === "add-stock") {
      const id = await addStock(db, admin.id, stockSchema.parse(body.data));
      return NextResponse.json({ ok: true, id });
    }
    if (body.action === "edit-stock") {
      await editStock(
        db,
        admin.id,
        z.uuid().parse(body.id),
        editStockSchema.parse(body.data),
      );
      return NextResponse.json({ ok: true });
    }
    if (body.action === "create-ticket") {
      const id = await createTicket(db, admin.id, saleSchema.parse(body.data));
      return NextResponse.json({ ok: true, id });
    }
    if (body.action === "cancel-ticket") {
      await cancelTicket(
        db,
        admin.id,
        z.uuid().parse(body.id),
        z.string().parse(body.reason),
      );
      return NextResponse.json({ ok: true });
    }
    throw new DomainError("Operación desconocida.");
  } catch (error) {
    return apiError(error);
  }
}
