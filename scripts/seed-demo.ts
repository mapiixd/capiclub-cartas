import { createHash, randomUUID } from "node:crypto";
import { connect } from "node:net";
import { resolve } from "node:path";
import fixture from "../fixtures/requested-demo-cards.json";
import { stockSchema } from "../src/lib/validation";
import { createDatabase } from "../src/server/db";

if (!process.argv.includes("--confirm-local-demo")) {
  throw new Error(
    "Usa --confirm-local-demo para cargar explícitamente las cartas de prueba en la base local.",
  );
}
if (process.env.NODE_ENV === "production" || process.env.DATABASE_URL?.trim()) {
  throw new Error(
    "Esta carga solo permite la base local; nunca una conexión de producción.",
  );
}
const running = await new Promise<boolean>((resolveRunning) => {
  const socket = connect({ host: "127.0.0.1", port: 3100 });
  socket.once("connect", () => {
    socket.destroy();
    resolveRunning(true);
  });
  socket.once("error", () => {
    socket.destroy();
    resolveRunning(false);
  });
  socket.setTimeout(1000, () => {
    socket.destroy();
    resolveRunning(true);
  });
});
if (running)
  throw new Error(
    "Detén el servidor local antes de abrir la base PGlite desde este script.",
  );

const cards = stockSchema.array().length(20).parse(fixture.cards);
const db = await createDatabase(undefined, resolve(".data/postgres"));
try {
  const result = await db.transaction(async (tx) => {
    const [admin] = await tx.query(
      "SELECT id FROM admins ORDER BY created_at LIMIT 1",
    );
    let added = 0;
    let skipped = 0;
    for (const card of cards) {
      // Stable fixture IDs make retries harmless without resetting quantities or prices.
      const key = [
        card.game,
        card.name,
        card.code,
        card.setName,
        card.variant,
        card.language,
        card.condition,
      ].join("|");
      const hash = createHash("sha256")
        .update(`requested-demo-2026-12-02|${key}`)
        .digest("hex");
      const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
      const [existing] = await tx.query(
        `SELECT id FROM stock WHERE id=$1 OR
        (game=$2 AND source=$3 AND code=$4 AND set_name=$5 AND variant=$6 AND language=$7 AND condition=$8)
        LIMIT 1`,
        [
          id,
          card.game,
          card.source,
          card.code,
          card.setName,
          card.variant,
          card.language,
          card.condition,
        ],
      );
      if (existing) {
        skipped++;
        continue;
      }
      const inserted = await tx.query(
        `INSERT INTO stock(id,game,source,external_id,name,code,set_name,rarity,image_url,variant,language,condition,price,quantity)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT DO NOTHING RETURNING id`,
        [
          id,
          card.game,
          card.source,
          card.externalId,
          card.name,
          card.code,
          card.setName,
          card.rarity,
          card.imageUrl,
          card.variant,
          card.language,
          card.condition,
          card.price,
          card.quantity,
        ],
      );
      if (!inserted.length) {
        skipped++;
        continue;
      }
      if (admin) {
        await tx.query(
          `INSERT INTO stock_movements(id,stock_id,admin_id,kind,delta,previous_quantity,resulting_quantity,reason)
          VALUES($1,$2,$3,'entry',$4,0,$4,$5)`,
          [
            randomUUID(),
            id,
            admin.id,
            card.quantity,
            "Carga explícita de datos de prueba: precio ficticio de 1.000 CLP",
          ],
        );
      }
      added++;
    }
    return { added, skipped, administratorPending: !admin };
  });
  console.log(
    `Cartas agregadas: ${result.added}. Ya existentes: ${result.skipped}.`,
  );
  console.log(
    "Datos de prueba: 3 unidades por carta, 1.000 CLP por unidad, versión regular en inglés, condición NM.",
  );
  if (result.administratorPending)
    console.log(
      "La creación del administrador sigue disponible. Esta carga inicial no crea cuentas ni credenciales.",
    );
  console.log(
    await db.query(
      "SELECT game, COUNT(*)::int AS cartas, SUM(quantity)::int AS unidades FROM stock GROUP BY game ORDER BY game",
    ),
  );
} finally {
  await db.close();
}
