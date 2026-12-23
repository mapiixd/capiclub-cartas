import { randomBytes, randomUUID } from "node:crypto";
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
import {
  createReservation,
  getReservation,
  hashToken,
  resolveReservation,
} from "@/server/reservations";

let db: Database;
const adminId = randomUUID();
beforeAll(async () => {
  db = await createDatabase();
  await db.query(
    "INSERT INTO admins(id,email,name,password_hash) VALUES($1,'reservations@example.test','Administrador','unused')",
    [adminId],
  );
});
afterAll(async () => {
  await db?.close();
});
beforeEach(async () => {
  await db.query(
    "TRUNCATE reservation_requests,reservation_events,reservation_lines,reservations,stock_movements,ticket_lines,tickets,stock RESTART IDENTITY CASCADE",
  );
});
const stock = (
  quantity = 3,
  name = "Budew",
  game: "pokemon" | "one-piece" = "pokemon",
) =>
  addStock(db, adminId, {
    game,
    source: "manual",
    externalId: "",
    name,
    code: "016",
    setName: "Prismatic Evolutions",
    rarity: "Common",
    imageUrl: "",
    variant: "Normal",
    language: "Inglés",
    condition: "NM",
    price: 2500,
    quantity,
  });
const input = (stockId: string, quantity = 1) => ({
  requestKey: randomUUID(),
  accessToken: randomBytes(32).toString("hex"),
  customer: "Cliente de reserva",
  phone: "+56 9 1234 5678",
  notes: "Retiro en tienda",
  lines: [{ stockId, quantity, expectedPrice: 2500 }],
});
const sale = (stockId: string, quantity = 1) => ({
  requestKey: randomUUID(),
  customer: "Venta directa",
  notes: "",
  lines: [{ stockId, quantity, expectedPrice: 2500 }],
});

describe("reservas y stock transaccional", () => {
  it("respeta la publicación de One Piece en el catálogo y al reservar carritos antiguos", async () => {
    const pokemon = await stock();
    const onePiece = await stock(2, "Zoro", "one-piece");
    if (process.env.NEXT_PUBLIC_ENABLE_ONE_PIECE === "true") {
      expect(await listStock(db)).toHaveLength(2);
      await createReservation(db, input(onePiece), "enabled");
      expect(
        (await listStock(db)).find((row) => row.id === onePiece)?.quantity,
      ).toBe(1);
      return;
    }
    expect((await listStock(db)).map((row) => row.id)).toEqual([pokemon]);
    const order = input(pokemon);
    order.lines.push(...input(onePiece).lines);
    await expect(createReservation(db, order, "mixed")).rejects.toMatchObject({
      status: 409,
    });
    expect(await db.query("SELECT id FROM reservations")).toHaveLength(0);
    expect(await listStock(db, true)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: onePiece,
          active: true,
          quantity: 2,
          reservedQuantity: 0,
        }),
        expect.objectContaining({
          id: pokemon,
          quantity: 3,
          reservedQuantity: 0,
        }),
      ]),
    );
  });
  it("aparta unidades sin registrar una venta ni cambiar el stock físico y guarda el detalle original", async () => {
    const id = await stock();
    const data = input(id, 2);
    const result = await createReservation(db, data, "client-a");
    expect((await listStock(db))[0].quantity).toBe(1);
    expect((await listStock(db, true))[0]).toMatchObject({
      quantity: 3,
      reservedQuantity: 2,
    });
    const detail = await getReservation(db, { token: data.accessToken });
    expect(detail?.reservation).toMatchObject({
      id: result.id,
      status: "pending",
      phone: "56912345678",
      total: 5000,
    });
    expect(detail?.lines[0]).toMatchObject({
      set_name: "Prismatic Evolutions",
      unit_price: 2500,
      quantity: 2,
    });
    expect(
      (await db.query("SELECT COUNT(*)::int AS n FROM tickets"))[0].n,
    ).toBe(0);
    const [stored] = await db.query(
      "SELECT token_hash FROM reservations WHERE id=$1",
      [result.id],
    );
    expect(stored.token_hash).toBe(hashToken(data.accessToken));
  });
  it("reintentar el mismo pedido lo reserva una sola vez y exige su token privado", async () => {
    const id = await stock();
    const data = input(id);
    const first = await createReservation(db, data, "a");
    expect(await createReservation(db, data, "a")).toEqual(first);
    await expect(
      createReservation(
        db,
        { ...data, accessToken: randomBytes(32).toString("hex") },
        "a",
      ),
    ).rejects.toThrow("otro pedido");
    await expect(
      createReservation(
        db,
        { ...data, lines: [{ ...data.lines[0], quantity: 2 }] },
        "a",
      ),
    ).rejects.toThrow("otro pedido");
    expect((await listStock(db, true))[0].reservedQuantity).toBe(1);
    expect(
      (await db.query("SELECT COUNT(*)::int AS n FROM reservation_events"))[0]
        .n,
    ).toBe(1);
  });
  it("revierte todas las líneas si falta stock o cambió un precio", async () => {
    const a = await stock(3),
      b = await stock(1, "Mew ex");
    const data = input(a, 2);
    await expect(
      createReservation(
        db,
        {
          ...data,
          lines: [
            ...data.lines,
            { stockId: b, quantity: 2, expectedPrice: 2500 },
          ],
        },
        "a",
      ),
    ).rejects.toThrow("disponibles suficientes");
    await expect(
      createReservation(
        db,
        { ...input(a), lines: [{ stockId: a, quantity: 1, expectedPrice: 1 }] },
        "a",
      ),
    ).rejects.toThrow("precio de una carta cambió");
    expect(
      (await listStock(db, true)).every((row) => row.reservedQuantity === 0),
    ).toBe(true);
    expect(
      (await db.query("SELECT COUNT(*)::int AS n FROM reservations"))[0].n,
    ).toBe(0);
  });
  it("solo un cliente consigue la última unidad y la venta directa tampoco puede tomarla", async () => {
    const id = await stock(1);
    const results = await Promise.allSettled([
      createReservation(db, input(id), "a"),
      createReservation(db, { ...input(id), phone: "56987654321" }, "b"),
      createTicket(db, adminId, sale(id)),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const [row] = await listStock(db, true);
    expect(row.quantity - (row.reservedQuantity ?? 0)).toBe(0);
    expect(await listStock(db)).toHaveLength(0);
  });
  it("permite vender únicamente las unidades libres y bloquea ajustes inferiores a lo reservado", async () => {
    const id = await stock(3);
    await createReservation(db, input(id, 2), "a");
    await expect(createTicket(db, adminId, sale(id, 2))).rejects.toThrow(
      "stock suficiente",
    );
    await expect(
      editStock(db, adminId, id, {
        price: 2500,
        quantity: 1,
        expectedQuantity: 3,
        active: true,
        reason: "Conteo físico",
      }),
    ).rejects.toThrow("unidades reservadas");
    await createTicket(db, adminId, sale(id));
    expect((await listStock(db, true))[0]).toMatchObject({
      quantity: 2,
      reservedQuantity: 2,
    });
  });
  it("completa el retiro al precio reservado y descuenta el stock físico una sola vez", async () => {
    const id = await stock(3);
    const data = input(id, 2);
    const reservation = await createReservation(db, data, "a");
    await editStock(db, adminId, id, {
      price: 4000,
      quantity: 3,
      expectedQuantity: 3,
      active: false,
      reason: "Cambio de precio",
    });
    const result = await resolveReservation(
      db,
      adminId,
      reservation.id,
      "complete",
    );
    expect(
      await resolveReservation(db, adminId, reservation.id, "complete"),
    ).toEqual(result);
    expect((await listStock(db, true))[0]).toMatchObject({
      quantity: 1,
      reservedQuantity: 0,
      price: 4000,
    });
    const ticket = await getTicket(db, result.ticketId!);
    expect(ticket?.ticket.total).toBe(5000);
    expect(ticket?.lines[0].unit_price).toBe(2500);
    const moves = await db.query(
      "SELECT delta,admin_id FROM stock_movements WHERE kind='sale'",
    );
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ delta: -2, admin_id: adminId });
    expect(
      (await getReservation(db, { token: data.accessToken }))?.reservation
        .status,
    ).toBe("completed");
    await expect(
      resolveReservation(
        db,
        adminId,
        reservation.id,
        "cancel",
        "Cliente desistió",
      ),
    ).rejects.toThrow("ya fue resuelta");
  });
  it("cancelar libera las unidades una sola vez sin generar una venta ni devolver stock físico extra", async () => {
    const id = await stock(3);
    const r = await createReservation(db, input(id, 3), "a");
    await resolveReservation(db, adminId, r.id, "cancel", "Cliente desistió");
    await resolveReservation(db, adminId, r.id, "cancel", "Reintento");
    expect((await listStock(db, true))[0]).toMatchObject({
      quantity: 3,
      reservedQuantity: 0,
    });
    expect((await listStock(db))[0].quantity).toBe(3);
    const events = await db.query(
      "SELECT * FROM reservation_events WHERE action='cancelled'",
    );
    expect(events).toHaveLength(1);
    expect(events[0].admin_id).toBe(adminId);
    expect(
      (await db.query("SELECT COUNT(*)::int AS n FROM tickets"))[0].n,
    ).toBe(0);
    await expect(
      resolveReservation(db, adminId, r.id, "complete"),
    ).rejects.toThrow("ya fue resuelta");
  });
  it("un retiro y una cancelación simultáneos no pueden resolver el mismo pedido dos veces", async () => {
    const id = await stock(1);
    const r = await createReservation(db, input(id), "a");
    const results = await Promise.allSettled([
      resolveReservation(db, adminId, r.id, "complete"),
      resolveReservation(db, adminId, r.id, "cancel", "Cliente desistió"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await listStock(db, true))[0].reservedQuantity).toBe(0);
    expect(
      (
        await db.query(
          "SELECT COUNT(*)::int AS n FROM reservation_events WHERE action<>'pending'",
        )
      )[0].n,
    ).toBe(1);
  });
  it("anular la venta de un retiro conserva la reserva resuelta y repone stock una vez", async () => {
    const id = await stock(2);
    const r = await createReservation(db, input(id), "a");
    const result = await resolveReservation(db, adminId, r.id, "complete");
    await cancelTicket(db, adminId, result.ticketId!, "Devolución del cliente");
    await cancelTicket(db, adminId, result.ticketId!, "Reintento");
    expect((await listStock(db, true))[0]).toMatchObject({
      quantity: 2,
      reservedQuantity: 0,
    });
    expect((await getReservation(db, { id: r.id }))?.reservation).toMatchObject(
      { status: "completed", ticket_status: "cancelled" },
    );
  });
  it("no permite consultar un pedido usando su número o un token ajeno", async () => {
    const id = await stock();
    const data = input(id);
    await createReservation(db, data, "a");
    expect(await getReservation(db, { token: "RES-000001" })).toBeNull();
    expect(
      await getReservation(db, { token: randomBytes(32).toString("hex") }),
    ).toBeNull();
    expect(
      (await getReservation(db, { token: data.accessToken }))?.reservation
        .customer,
    ).toBe(data.customer);
  });
  it("limita reservas pendientes por teléfono normalizado y permite volver a reservar al cancelar", async () => {
    const id = await stock(10);
    const reservations = [];
    for (let i = 0; i < 3; i++)
      reservations.push(await createReservation(db, input(id), `client-${i}`));
    await expect(
      createReservation(db, { ...input(id), phone: "56912345678" }, "other"),
    ).rejects.toThrow("varias reservas");
    await resolveReservation(
      db,
      adminId,
      reservations[0].id,
      "cancel",
      "No retirará",
    );
    await expect(
      createReservation(db, input(id), "other"),
    ).resolves.toBeDefined();
  });
  it("limita solicitudes por cliente en una hora, también si cancela los pedidos anteriores", async () => {
    const id = await stock();
    for (let i = 0; i < 10; i++) {
      const r = await createReservation(db, input(id), "same-client");
      await resolveReservation(db, adminId, r.id, "cancel", "No retirará");
    }
    await expect(
      createReservation(db, input(id), "same-client"),
    ).rejects.toThrow("varias reservas");
  });
  it("rechaza cartas ocultas, cantidades inválidas y líneas duplicadas", async () => {
    const id = await stock();
    await editStock(db, adminId, id, {
      price: 2500,
      quantity: 3,
      expectedQuantity: 3,
      active: false,
      reason: "Ocultar carta",
    });
    await expect(createReservation(db, input(id), "a")).rejects.toThrow(
      "disponibles suficientes",
    );
    await expect(createReservation(db, input(id, -1), "a")).rejects.toThrow();
    const data = input(id);
    await expect(
      createReservation(
        db,
        { ...data, lines: [...data.lines, ...data.lines] },
        "a",
      ),
    ).rejects.toThrow();
  });
  it("las tablas de reservas no son legibles por roles públicos aunque tengan permisos SELECT", async () => {
    const id = await stock();
    await createReservation(db, input(id), "a");
    await db.query("CREATE ROLE reservation_anon");
    await db.query("GRANT USAGE ON SCHEMA public TO reservation_anon");
    await db.query(
      "GRANT SELECT ON reservations,reservation_lines,reservation_events,reservation_requests TO reservation_anon",
    );
    await db.transaction(async (tx) => {
      await tx.query("SET LOCAL ROLE reservation_anon");
      for (const table of [
        "reservations",
        "reservation_lines",
        "reservation_events",
        "reservation_requests",
      ])
        expect(await tx.query(`SELECT * FROM ${table}`)).toHaveLength(0);
    });
  });
});
