import { createHash, randomUUID } from "node:crypto";
import type { z } from "zod";
import type { Game, StockItem, Ticket, TicketLine } from "@/lib/types";
import { catalogGames } from "@/lib/catalog-games";
import { editStockSchema, saleSchema, stockSchema } from "@/lib/validation";
import type { Database, Queryable } from "./db";

export class DomainError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export const stockColumns = `id, game, source, external_id AS "externalId", name, code,
 set_name AS "setName", rarity, image_url AS "imageUrl", variant, language, condition, price, quantity, active`;

export async function listStock(
  db: Queryable,
  admin = false,
): Promise<StockItem[]> {
  if (!admin) return listAvailableStock(db, catalogGames);
  return (await db.query(
    `SELECT ${stockColumns}, reserved_quantity AS "reservedQuantity"
     FROM stock ORDER BY updated_at DESC, id LIMIT 10000`,
  )) as unknown as StockItem[];
}

export async function listAvailableStock(
  db: Queryable,
  games: readonly Game[],
): Promise<StockItem[]> {
  const columns = stockColumns.replace(
    "price, quantity, active",
    "price, (quantity-reserved_quantity) AS quantity, active",
  );
  return (await db.query(
    `SELECT ${columns} FROM stock
     WHERE active AND quantity > reserved_quantity AND game = ANY($1::text[])
     ORDER BY updated_at DESC, id LIMIT 10000`,
    [games],
  )) as unknown as StockItem[];
}

export async function movement(
  tx: Queryable,
  stockId: string,
  adminId: string,
  kind: string,
  before: number,
  after: number,
  reason: string,
  ticketId: string | null = null,
) {
  await tx.query(
    `INSERT INTO stock_movements(id,stock_id,admin_id,ticket_id,kind,delta,previous_quantity,resulting_quantity,reason)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      randomUUID(),
      stockId,
      adminId,
      ticketId,
      kind,
      after - before,
      before,
      after,
      reason,
    ],
  );
}

export async function addStock(
  db: Database,
  adminId: string,
  input: z.infer<typeof stockSchema>,
) {
  const data = stockSchema.parse(input);
  const externalId = data.source === "manual" ? "" : data.externalId;
  if (data.source !== "manual" && !externalId)
    throw new DomainError("Falta el identificador de la carta.");
  return db.transaction(async (tx) => {
    const rows = await tx.query(
      `INSERT INTO stock(id,game,source,external_id,name,code,set_name,rarity,image_url,variant,language,condition,price,quantity)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      ON CONFLICT(game,source,external_id,variant,language,condition) WHERE external_id <> ''
      DO UPDATE SET quantity=stock.quantity+EXCLUDED.quantity, price=EXCLUDED.price, active=TRUE, updated_at=NOW()
      RETURNING id, quantity`,
      [
        randomUUID(),
        data.game,
        data.source,
        externalId,
        data.name,
        data.code,
        data.setName,
        data.rarity,
        data.imageUrl,
        data.variant,
        data.language,
        data.condition,
        data.price,
        data.quantity,
      ],
    );
    const row = rows[0];
    await movement(
      tx,
      row.id as string,
      adminId,
      "entry",
      Number(row.quantity) - data.quantity,
      Number(row.quantity),
      "Ingreso de cartas",
    );
    return row.id as string;
  });
}

export async function editStock(
  db: Database,
  adminId: string,
  id: string,
  input: z.infer<typeof editStockSchema>,
) {
  const data = editStockSchema.parse(input);
  return db.transaction(async (tx) => {
    const [current] = await tx.query(
      "SELECT quantity,reserved_quantity FROM stock WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!current) throw new DomainError("No se encontró la carta.", 404);
    if (Number(current.quantity) !== data.expectedQuantity)
      throw new DomainError(
        "El stock cambió mientras editabas. Recarga e intenta nuevamente.",
        409,
      );
    if (data.quantity < Number(current.reserved_quantity))
      throw new DomainError(
        "El stock físico no puede ser menor que las unidades reservadas. Cancela primero las reservas correspondientes.",
        409,
      );
    await tx.query(
      "UPDATE stock SET price=$1, quantity=$2, active=$3, updated_at=NOW() WHERE id=$4",
      [data.price, data.quantity, data.active, id],
    );
    await movement(
      tx,
      id,
      adminId,
      "adjustment",
      Number(current.quantity),
      data.quantity,
      data.reason,
    );
  });
}

export async function createTicket(
  db: Database,
  adminId: string,
  input: z.infer<typeof saleSchema>,
) {
  const data = saleSchema.parse(input);
  const sorted = [...data.lines].sort((a, b) =>
    a.stockId.localeCompare(b.stockId),
  );
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        customer: data.customer,
        notes: data.notes,
        lines: sorted,
      }),
    )
    .digest("hex");
  return db.transaction(async (tx) => {
    // Serialize identical request keys. Retrying a request never creates a second sale.
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      data.requestKey,
    ]);
    const [existing] = await tx.query(
      "SELECT id,request_hash FROM tickets WHERE request_key=$1",
      [data.requestKey],
    );
    if (existing) {
      if (existing.request_hash !== fingerprint)
        throw new DomainError(
          "Esta solicitud ya fue utilizada para otro ticket.",
          409,
        );
      return existing.id as string;
    }
    const ticketId = randomUUID();
    await tx.query(
      "INSERT INTO tickets(id,request_key,request_hash,customer,notes,admin_id) VALUES($1,$2,$3,$4,$5,$6)",
      [
        ticketId,
        data.requestKey,
        fingerprint,
        data.customer,
        data.notes,
        adminId,
      ],
    );
    let total = 0;
    for (const line of sorted) {
      const [current] = await tx.query(
        "SELECT price FROM stock WHERE id=$1 FOR UPDATE",
        [line.stockId],
      );
      if (current && Number(current.price) !== line.expectedPrice)
        throw new DomainError(
          "El precio de una carta cambió. Actualiza la lista y revisa el total antes de confirmar.",
          409,
        );
      const [item] = await tx.query(
        `UPDATE stock SET quantity=quantity-$1, updated_at=NOW()
        WHERE id=$2 AND active AND quantity-reserved_quantity >= $1 RETURNING ${stockColumns}`,
        [line.quantity, line.stockId],
      );
      if (!item)
        throw new DomainError(
          "Una de las cartas ya no tiene stock suficiente. Actualiza la lista antes de confirmar.",
          409,
        );
      const subtotal = Number(item.price) * line.quantity;
      total += subtotal;
      if (!Number.isSafeInteger(total) || total > 2_000_000_000)
        throw new DomainError(
          "El total del ticket supera el máximo permitido.",
        );
      await tx.query(
        `INSERT INTO ticket_lines(id,ticket_id,stock_id,name,code,game,variant,language,condition,quantity,unit_price,subtotal)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          randomUUID(),
          ticketId,
          line.stockId,
          item.name,
          item.code,
          item.game,
          item.variant,
          item.language,
          item.condition,
          line.quantity,
          item.price,
          subtotal,
        ],
      );
      await movement(
        tx,
        line.stockId,
        adminId,
        "sale",
        Number(item.quantity) + line.quantity,
        Number(item.quantity),
        "Venta confirmada",
        ticketId,
      );
    }
    await tx.query("UPDATE tickets SET total=$1 WHERE id=$2", [
      total,
      ticketId,
    ]);
    return ticketId;
  });
}

export async function cancelTicket(
  db: Database,
  adminId: string,
  ticketId: string,
  reason: string,
) {
  if (reason.trim().length < 3 || reason.length > 300)
    throw new DomainError(
      "Indica un motivo de anulación entre 3 y 300 caracteres.",
    );
  return db.transaction(async (tx) => {
    const [ticket] = await tx.query(
      "SELECT status FROM tickets WHERE id=$1 FOR UPDATE",
      [ticketId],
    );
    if (!ticket) throw new DomainError("No se encontró el ticket.", 404);
    if (ticket.status === "cancelled") return;
    const lines = await tx.query(
      "SELECT stock_id,quantity FROM ticket_lines WHERE ticket_id=$1 ORDER BY stock_id",
      [ticketId],
    );
    for (const line of lines) {
      const [stock] = await tx.query(
        "UPDATE stock SET quantity=quantity+$1, updated_at=NOW() WHERE id=$2 RETURNING quantity",
        [line.quantity, line.stock_id],
      );
      await movement(
        tx,
        line.stock_id as string,
        adminId,
        "cancellation",
        Number(stock.quantity) - Number(line.quantity),
        Number(stock.quantity),
        reason.trim(),
        ticketId,
      );
    }
    await tx.query(
      "UPDATE tickets SET status='cancelled',cancelled_at=NOW(),cancel_reason=$1 WHERE id=$2",
      [reason.trim(), ticketId],
    );
  });
}

export async function listTickets(db: Queryable): Promise<Ticket[]> {
  return (await db.query(`SELECT t.id,t.number,t.status,t.customer,t.notes,t.total,t.created_at,t.cancelled_at,a.name AS created_by
    FROM tickets t JOIN admins a ON a.id=t.admin_id ORDER BY t.created_at DESC LIMIT 200`)) as unknown as Ticket[];
}
export async function getTicket(db: Queryable, id: string) {
  const [ticket] = await db.query(
    `SELECT t.*,a.name AS created_by FROM tickets t JOIN admins a ON a.id=t.admin_id WHERE t.id=$1`,
    [id],
  );
  if (!ticket) return null;
  const lines = await db.query(
    "SELECT * FROM ticket_lines WHERE ticket_id=$1 ORDER BY name,id",
    [id],
  );
  return {
    ticket: ticket as unknown as Ticket & { cancel_reason: string },
    lines: lines as unknown as TicketLine[],
  };
}
export async function listMovements(db: Queryable) {
  return db.query(`SELECT m.id,m.kind,m.delta,m.previous_quantity,m.resulting_quantity,m.reason,m.created_at,
    s.name,s.code,s.variant,a.name AS admin_name,t.number AS ticket_number
    FROM stock_movements m JOIN stock s ON s.id=m.stock_id JOIN admins a ON a.id=m.admin_id
    LEFT JOIN tickets t ON t.id=m.ticket_id ORDER BY m.created_at DESC,m.id DESC LIMIT 200`);
}
