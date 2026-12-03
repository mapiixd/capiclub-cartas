import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type Database } from "@/server/db";
import { privateTables } from "@/server/schema";
import { addStock, listStock } from "@/server/inventory";
let db: Database;
let stockId: string;
beforeAll(async () => {
  db = await createDatabase();
  const adminId = randomUUID();
  await db.query(
    "INSERT INTO admins(id,email,name,password_hash) VALUES($1,'security@example.test','Auditoría','unused')",
    [adminId],
  );
  stockId = await addStock(db, adminId, {
    game: "pokemon",
    source: "manual",
    externalId: "",
    name: "Carta de prueba",
    code: "001",
    setName: "Prueba",
    rarity: "",
    imageUrl: "",
    variant: "Normal",
    language: "Inglés",
    condition: "NM",
    price: 1000,
    quantity: 3,
  });
  await db.query("CREATE ROLE security_public_role");
  await db.query("GRANT USAGE ON SCHEMA public TO security_public_role");
  await db.query(
    "GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO security_public_role",
  );
});
afterAll(async () => {
  await db?.close();
});
describe("bloqueo explícito de acceso directo a la base", () => {
  it("todas las tablas mantienen RLS y una política restrictiva que siempre deniega", async () => {
    const rows = await db.query(
      "SELECT c.relname,c.relrowsecurity,p.permissive,p.cmd,p.qual,p.with_check FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_policies p ON p.schemaname=n.nspname AND p.tablename=c.relname WHERE n.nspname='public' AND p.policyname='block_direct_api'",
    );
    expect(rows).toHaveLength(privateTables.length);
    for (const row of rows)
      expect(row).toMatchObject({
        relrowsecurity: true,
        permissive: "RESTRICTIVE",
        cmd: "ALL",
        qual: "false",
        with_check: "false",
      });
    await db.transaction(async (tx) => {
      await tx.query("SET LOCAL ROLE security_public_role");
      for (const table of privateTables)
        expect(await tx.query(`SELECT * FROM ${table}`)).toHaveLength(0);
    });
    expect((await listStock(db, true))[0].quantity).toBe(3);
  });
  it("no expone datos aunque después se agregue por error una política permisiva", async () => {
    await db.query(
      "CREATE POLICY accidental_allow ON stock FOR ALL TO security_public_role USING (true) WITH CHECK (true)",
    );
    await db.transaction(async (tx) => {
      await tx.query("SET LOCAL ROLE security_public_role");
      expect(await tx.query("SELECT id FROM stock")).toHaveLength(0);
      expect(
        await tx.query("UPDATE stock SET quantity=0 WHERE id=$1 RETURNING id", [
          stockId,
        ]),
      ).toHaveLength(0);
      expect(
        await tx.query("DELETE FROM stock WHERE id=$1 RETURNING id", [stockId]),
      ).toHaveLength(0);
    });
    await expect(
      db.transaction(async (tx) => {
        await tx.query("SET LOCAL ROLE security_public_role");
        await tx.query(
          "INSERT INTO login_attempts(id,identifier) VALUES(100,'unauthorized')",
        );
      }),
    ).rejects.toThrow("row-level security");
    expect((await listStock(db, true))[0].quantity).toBe(3);
    await db.query("DROP POLICY accidental_allow ON stock");
  });
});
