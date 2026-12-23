import { createHash, randomUUID } from "node:crypto";
import type { z } from "zod";
import type {
  Reservation,
  ReservationDetail,
  ReservationLine,
} from "@/lib/types";
import { reservationSchema } from "@/lib/validation";
import { catalogGames } from "@/lib/catalog-games";
import { reservationNumber } from "@/lib/format";
import type { Database, Queryable } from "./db";
import { DomainError, movement, stockColumns } from "./inventory";

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const columns = `r.id,r.number,r.status,r.customer,r.phone,r.notes,r.total,r.created_at,
 r.resolved_at,r.cancel_reason,r.ticket_id,a.name AS resolved_by_name,
 t.number AS ticket_number,t.status AS ticket_status`;
const joins =
  "LEFT JOIN admins a ON a.id=r.resolved_by LEFT JOIN tickets t ON t.id=r.ticket_id";

export async function createReservation(
  db: Database,
  input: z.input<typeof reservationSchema>,
  identifier: string,
) {
  const data = reservationSchema.parse(input);
  const lines = [...data.lines].sort((a, b) =>
    a.stockId.localeCompare(b.stockId),
  );
  const fingerprint = hashToken(
    JSON.stringify({
      customer: data.customer,
      phone: data.phone,
      notes: data.notes,
      lines,
    }),
  );
  const tokenHash = hashToken(data.accessToken);
  return db.transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `reservation:${data.requestKey}`,
    ]);
    const [existing] = await tx.query(
      "SELECT id,number,request_hash,token_hash FROM reservations WHERE request_key=$1",
      [data.requestKey],
    );
    if (existing) {
      if (
        existing.request_hash !== fingerprint ||
        existing.token_hash !== tokenHash
      )
        throw new DomainError(
          "Esta solicitud ya fue utilizada para otro pedido.",
          409,
        );
      return { id: String(existing.id), number: Number(existing.number) };
    }
    // Shared database limits work across serverless instances. Lock in a consistent order.
    const rateKey = hashToken(identifier || "unknown");
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `reservation-rate:${rateKey}`,
    ]);
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `reservation-phone:${data.phone}`,
    ]);
    const [requests] = await tx.query(
      "SELECT COUNT(*)::int AS count FROM reservation_requests WHERE identifier=$1 AND created_at>NOW()-INTERVAL '1 hour'",
      [rateKey],
    );
    const [pending] = await tx.query(
      "SELECT COUNT(*)::int AS count FROM reservations WHERE phone=$1 AND status='pending'",
      [data.phone],
    );
    if (Number(requests.count) >= 10 || Number(pending.count) >= 3)
      throw new DomainError(
        "Ya hay varias reservas recientes. Contacta a la tienda para continuar.",
        429,
      );
    const id = randomUUID();
    const [reservation] = await tx.query(
      "INSERT INTO reservations(id,request_key,request_hash,token_hash,customer,phone,notes,total) VALUES($1,$2,$3,$4,$5,$6,$7,0) RETURNING number",
      [
        id,
        data.requestKey,
        fingerprint,
        tokenHash,
        data.customer,
        data.phone,
        data.notes,
      ],
    );
    let total = 0;
    for (const line of lines) {
      const [current] = await tx.query(
        "SELECT price FROM stock WHERE id=$1 FOR UPDATE",
        [line.stockId],
      );
      if (current && Number(current.price) !== line.expectedPrice)
        throw new DomainError(
          "El precio de una carta cambió. Actualiza el carrito y revisa el total antes de reservar.",
          409,
        );
      const [item] = await tx.query(
        `UPDATE stock SET reserved_quantity=reserved_quantity+$1,updated_at=NOW()
        WHERE id=$2 AND active AND game = ANY($3::text[]) AND quantity-reserved_quantity >= $1 RETURNING ${stockColumns}`,
        [line.quantity, line.stockId, catalogGames],
      );
      if (!item)
        throw new DomainError(
          "Una carta ya no tiene unidades disponibles suficientes. Actualiza el carrito antes de reservar.",
          409,
        );
      const subtotal = Number(item.price) * line.quantity;
      total += subtotal;
      if (!Number.isSafeInteger(total) || total > 2_000_000_000)
        throw new DomainError(
          "El total del pedido supera el máximo permitido.",
        );
      await tx.query(
        `INSERT INTO reservation_lines(id,reservation_id,stock_id,name,code,set_name,game,variant,language,condition,quantity,unit_price,subtotal)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          randomUUID(),
          id,
          line.stockId,
          item.name,
          item.code,
          item.setName,
          item.game,
          item.variant,
          item.language,
          item.condition,
          line.quantity,
          item.price,
          subtotal,
        ],
      );
    }
    await tx.query("UPDATE reservations SET total=$1 WHERE id=$2", [total, id]);
    await tx.query(
      "INSERT INTO reservation_events(id,reservation_id,action,reason) VALUES($1,$2,'pending','Reserva confirmada por el cliente')",
      [randomUUID(), id],
    );
    await tx.query(
      "DELETE FROM reservation_requests WHERE created_at<NOW()-INTERVAL '2 days'",
    );
    await tx.query("INSERT INTO reservation_requests(identifier) VALUES($1)", [
      rateKey,
    ]);
    return { id, number: Number(reservation.number) };
  });
}

export async function listReservations(db: Queryable): Promise<Reservation[]> {
  return (await db.query(`SELECT ${columns} FROM reservations r ${joins}
    ORDER BY (r.status='pending') DESC,r.created_at DESC LIMIT 500`)) as unknown as Reservation[];
}
export async function getReservation(
  db: Queryable,
  lookup: { id: string } | { token: string },
): Promise<ReservationDetail | null> {
  if ("token" in lookup && !/^[a-f0-9]{64}$/.test(lookup.token)) return null;
  const [reservation] = await db.query(
    `SELECT ${columns} FROM reservations r ${joins} WHERE ${"id" in lookup ? "r.id" : "r.token_hash"}=$1`,
    ["id" in lookup ? lookup.id : hashToken(lookup.token)],
  );
  if (!reservation) return null;
  const lines = await db.query(
    "SELECT * FROM reservation_lines WHERE reservation_id=$1 ORDER BY name,id",
    [reservation.id],
  );
  return {
    reservation: reservation as unknown as Reservation,
    lines: lines as unknown as ReservationLine[],
  };
}

export async function resolveReservation(
  db: Database,
  adminId: string,
  id: string,
  action: "complete" | "cancel",
  reason = "",
) {
  if (action === "cancel" && (reason.trim().length < 3 || reason.length > 300))
    throw new DomainError(
      "Indica un motivo de cancelación entre 3 y 300 caracteres.",
    );
  return db.transaction(async (tx) => {
    const [reservation] = await tx.query(
      "SELECT * FROM reservations WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!reservation) throw new DomainError("No se encontró la reserva.", 404);
    const target = action === "complete" ? "completed" : "cancelled";
    if (reservation.status === target)
      return { ticketId: reservation.ticket_id as string | null };
    if (reservation.status !== "pending")
      throw new DomainError(
        "Esta reserva ya fue resuelta. Actualiza la página.",
        409,
      );
    const lines = await tx.query(
      "SELECT * FROM reservation_lines WHERE reservation_id=$1 ORDER BY stock_id",
      [id],
    );
    let ticketId: string | null = null;
    if (action === "complete") {
      ticketId = randomUUID();
      await tx.query(
        "INSERT INTO tickets(id,request_key,request_hash,customer,notes,total,admin_id) VALUES($1,$2,$3,$4,$5,$6,$7)",
        [
          ticketId,
          randomUUID(),
          hashToken(`reservation:${id}`),
          reservation.customer,
          `${reservationNumber(Number(reservation.number))}\n${reservation.notes}`,
          reservation.total,
          adminId,
        ],
      );
    }
    for (const line of lines) {
      const quantity = Number(line.quantity);
      const [stock] = await tx.query(
        `UPDATE stock SET reserved_quantity=reserved_quantity-$1,
        quantity=quantity-$2,updated_at=NOW() WHERE id=$3 AND reserved_quantity >= $1 RETURNING quantity`,
        [quantity, action === "complete" ? quantity : 0, line.stock_id],
      );
      if (!stock)
        throw new DomainError(
          "El stock reservado requiere revisión. No se modificó el pedido.",
          409,
        );
      if (ticketId) {
        await tx.query(
          `INSERT INTO ticket_lines(id,ticket_id,stock_id,name,code,game,variant,language,condition,quantity,unit_price,subtotal)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            randomUUID(),
            ticketId,
            line.stock_id,
            line.name,
            line.code,
            line.game,
            line.variant,
            line.language,
            line.condition,
            quantity,
            line.unit_price,
            line.subtotal,
          ],
        );
        await movement(
          tx,
          String(line.stock_id),
          adminId,
          "sale",
          Number(stock.quantity) + quantity,
          Number(stock.quantity),
          `Retiro de ${reservationNumber(Number(reservation.number))}`,
          ticketId,
        );
      }
    }
    await tx.query(
      "UPDATE reservations SET status=$1,resolved_at=NOW(),resolved_by=$2,cancel_reason=$3,ticket_id=$4 WHERE id=$5",
      [
        target,
        adminId,
        action === "cancel" ? reason.trim() : null,
        ticketId,
        id,
      ],
    );
    await tx.query(
      "INSERT INTO reservation_events(id,reservation_id,action,admin_id,reason) VALUES($1,$2,$3,$4,$5)",
      [
        randomUUID(),
        id,
        target,
        adminId,
        action === "cancel"
          ? reason.trim()
          : "Venta completada y pedido retirado",
      ],
    );
    return { ticketId };
  });
}
