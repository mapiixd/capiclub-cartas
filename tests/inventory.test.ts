import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type Database } from "@/server/db";
import {
  addStock,
  cancelTicket,
  createTicket,
  editStock,
  getTicket,
  listStock,
} from "@/server/inventory";
import type { CardReference } from "@/lib/types";

let db: Database;
const adminId = randomUUID();
const reference: CardReference = {
  game: "one-piece",
  source: "optcg",
  externalId: "OP01-001",
  name: "Roronoa Zoro",
  code: "OP01-001",
  setName: "Romance Dawn",
  rarity: "L",
  imageUrl: "",
};
async function stock(quantity = 3, externalId = reference.externalId) {
  return addStock(db, adminId, {
    ...reference,
    externalId,
    variant: "Normal",
    language: "Inglés",
    condition: "NM",
    price: 2500,
    quantity,
  });
}
const sale = (stockId: string, quantity = 1, requestKey = randomUUID()) => ({
  requestKey,
  customer: "Cliente de prueba",
  notes: "",
  lines: [{ stockId, quantity, expectedPrice: 2500 }],
});

beforeAll(async () => {
  db = await createDatabase();
  await db.query(
    "INSERT INTO admins(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
    [adminId, "test@example.test", "Admin de prueba", "unused"],
  );
});
beforeEach(async () => {
  await db.query(
    "TRUNCATE stock_movements,ticket_lines,tickets,stock RESTART IDENTITY CASCADE",
  );
});
afterAll(async () => {
  await db?.close();
});

describe("inventario y tickets en PostgreSQL", () => {
  it("las políticas RLS bloquean la lectura de un rol sin privilegios", async () => {
    await stock(3);
    await db.query("CREATE ROLE cards_anon");
    await db.query("GRANT USAGE ON SCHEMA public TO cards_anon");
    await db.query("GRANT SELECT ON ALL TABLES IN SCHEMA public TO cards_anon");
    await db.transaction(async (tx) => {
      await tx.query("SET LOCAL ROLE cards_anon");
      expect(await tx.query("SELECT id FROM admins")).toHaveLength(0);
      expect(await tx.query("SELECT id FROM stock")).toHaveLength(0);
    });
    expect(await listStock(db, true)).toHaveLength(1);
  });
  it("suma ingresos de una misma variante y separa las artes alternativas", async () => {
    const id = await stock(3);
    expect(await stock(2)).toBe(id);
    await stock(1, "OP01-001_p1");
    const rows = await listStock(db, true);
    expect(rows).toHaveLength(2);
    expect(rows.find((i) => i.id === id)?.quantity).toBe(5);
  });
  it("confirma la venta, guarda precios históricos y descuenta exactamente una vez", async () => {
    const id = await stock();
    const input = sale(id, 2);
    const ticketId = await createTicket(db, adminId, input);
    expect(await createTicket(db, adminId, input)).toBe(ticketId);
    expect((await listStock(db, true))[0].quantity).toBe(1);
    const detail = await getTicket(db, ticketId);
    expect(detail?.ticket.total).toBe(5000);
    expect(detail?.lines[0].unit_price).toBe(2500);
    await editStock(db, adminId, id, {
      quantity: 1,
      expectedQuantity: 1,
      price: 4000,
      active: true,
      reason: "Cambio de precio",
    });
    expect((await getTicket(db, ticketId))?.lines[0].unit_price).toBe(2500);
  });
  it("rechaza reutilizar una clave de venta con otras cantidades", async () => {
    const id = await stock();
    const key = randomUUID();
    await createTicket(db, adminId, sale(id, 1, key));
    await expect(createTicket(db, adminId, sale(id, 2, key))).rejects.toThrow(
      "otro ticket",
    );
    expect((await listStock(db, true))[0].quantity).toBe(2);
  });
  it("revierte el ticket completo si una línea no tiene stock", async () => {
    const first = await stock(4);
    const second = await stock(1, "OP01-025");
    await expect(
      createTicket(db, adminId, {
        ...sale(first, 2),
        lines: [
          { stockId: first, quantity: 2, expectedPrice: 2500 },
          { stockId: second, quantity: 2, expectedPrice: 2500 },
        ],
      }),
    ).rejects.toThrow("stock suficiente");
    const rows = await listStock(db, true);
    expect(rows.find((i) => i.id === first)?.quantity).toBe(4);
    expect(rows.find((i) => i.id === second)?.quantity).toBe(1);
    expect(
      (await db.query("SELECT COUNT(*)::int AS count FROM tickets"))[0].count,
    ).toBe(0);
    expect(
      (
        await db.query(
          "SELECT COUNT(*)::int AS count FROM stock_movements WHERE kind='sale'",
        )
      )[0].count,
    ).toBe(0);
  });
  it("solo permite vender una vez la última unidad aunque lleguen dos ventas juntas", async () => {
    const id = await stock(1);
    const results = await Promise.allSettled([
      createTicket(db, adminId, sale(id)),
      createTicket(db, adminId, sale(id)),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect((await listStock(db, true))[0].quantity).toBe(0);
  });
  it("al anular repone stock una vez, conserva el ticket y registra el responsable", async () => {
    const id = await stock(3);
    const ticketId = await createTicket(db, adminId, sale(id, 2));
    await cancelTicket(db, adminId, ticketId, "Cliente desistió");
    await cancelTicket(db, adminId, ticketId, "Reintento de anulación");
    expect((await listStock(db, true))[0].quantity).toBe(3);
    expect((await getTicket(db, ticketId))?.ticket.status).toBe("cancelled");
    const moves = await db.query(
      "SELECT admin_id,delta FROM stock_movements WHERE kind='cancellation'",
    );
    expect(moves).toHaveLength(1);
    expect(moves[0].admin_id).toBe(adminId);
    expect(moves[0].delta).toBe(2);
  });
  it("impide que un ajuste desactualizado sobrescriba una venta reciente", async () => {
    const id = await stock(3);
    await createTicket(db, adminId, sale(id));
    await expect(
      editStock(db, adminId, id, {
        quantity: 5,
        expectedQuantity: 3,
        price: 2500,
        active: true,
        reason: "Conteo manual",
      }),
    ).rejects.toThrow("stock cambió");
    expect((await listStock(db, true))[0].quantity).toBe(2);
  });
  it("oculta cartas agotadas e inactivas y no permite vender cartas ocultas", async () => {
    const id = await stock();
    await editStock(db, adminId, id, {
      quantity: 3,
      expectedQuantity: 3,
      price: 2500,
      active: false,
      reason: "Retiro de exhibición",
    });
    expect(await listStock(db)).toHaveLength(0);
    await expect(createTicket(db, adminId, sale(id))).rejects.toThrow(
      "stock suficiente",
    );
    expect(await listStock(db, true)).toHaveLength(1);
  });
  it("rechaza cantidades negativas y cartas duplicadas antes de modificar el inventario", async () => {
    const id = await stock();
    await expect(createTicket(db, adminId, sale(id, -1))).rejects.toThrow();
    await expect(
      createTicket(db, adminId, {
        ...sale(id),
        lines: [
          { stockId: id, quantity: 1, expectedPrice: 2500 },
          { stockId: id, quantity: 1, expectedPrice: 2500 },
        ],
      }),
    ).rejects.toThrow();
    expect((await listStock(db, true))[0].quantity).toBe(3);
  });
  it("no confirma una venta con un precio distinto del revisado por el administrador", async () => {
    const id = await stock(3);
    await editStock(db, adminId, id, {
      quantity: 3,
      expectedQuantity: 3,
      price: 3500,
      active: true,
      reason: "Cambio de precio",
    });
    await expect(createTicket(db, adminId, sale(id))).rejects.toThrow(
      "precio de una carta cambió",
    );
    expect((await listStock(db, true))[0].quantity).toBe(3);
    expect(
      (await db.query("SELECT COUNT(*)::int AS count FROM tickets"))[0].count,
    ).toBe(0);
  });
});
