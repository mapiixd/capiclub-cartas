// Creates an isolated, disposable database. Never touches .data/postgres or DATABASE_URL.
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { resolve } from "node:path";
import { createDatabase } from "../src/server/db";
import { addStock } from "../src/server/inventory";

const db = await createDatabase(undefined, resolve(".data/qa"));
const adminId = randomUUID();
const salt = randomBytes(16).toString("hex");
const passwordHash = `${salt}:${scryptSync("QA-Only-local-2026", salt, 64).toString("hex")}`;
const [existing] = await db.query(
  "SELECT id FROM admins WHERE email='qa@local.test'",
);
if (!existing) {
  await db.query(
    "INSERT INTO admins(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
    [adminId, "qa@local.test", "Pruebas locales", passwordHash],
  );
  const response = await fetch(
    "https://www.optcgapi.com/api/sets/filtered/?card_name=luffy",
    { signal: AbortSignal.timeout(15000) },
  );
  if (!response.ok)
    throw new Error("No se pudieron cargar las cartas de prueba.");
  const cards = (await response.json()).slice(0, 6);
  for (const card of cards) {
    await addStock(db, adminId, {
      game: "one-piece",
      source: "optcg",
      externalId: String(card.card_image_id),
      name: card.card_name,
      code: card.card_set_id,
      setName: card.set_name,
      rarity: card.rarity,
      imageUrl: card.card_image,
      variant: String(card.card_image_id).includes("_p")
        ? "Arte alternativo"
        : "Normal",
      language: "Inglés",
      condition: "NM",
      price: 3500,
      quantity: 4,
    });
  }
}
console.log(
  "Base de QA preparada en .data/qa. Datos exclusivamente de prueba.",
);
await db.close();
