import { resolve } from "node:path";
import { migrations } from "./schema";

export interface Queryable {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
}
export interface Database extends Queryable {
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export async function createDatabase(
  url?: string,
  localPath?: string,
): Promise<Database> {
  let db: Database;
  if (url) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(url, {
      prepare: false,
      max: 3,
      idle_timeout: 20,
      connect_timeout: 15,
    });
    const wrap = (client: { unsafe: (...args: any[]) => any }): Queryable => ({
      async query<T extends Record<string, unknown>>(
        query: string,
        params: unknown[] = [],
      ) {
        return (await client.unsafe(query, params)) as T[];
      },
    });
    db = {
      ...wrap(sql),
      transaction: async (fn) =>
        (await sql.begin(async (tx) => fn(wrap(tx)))) as never,
      close: () => sql.end(),
    };
  } else {
    if (process.env.NODE_ENV === "production")
      throw new Error("Configura DATABASE_URL para ejecutar en producción.");
    const { openLocalDatabase } = await import("./db-local");
    db = await openLocalDatabase(localPath);
  }
  await db.transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(72190312)");
    await tx.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    );
    for (const migration of migrations) {
      const [applied] = await tx.query(
        "SELECT version FROM schema_migrations WHERE version=$1",
        [migration.version],
      );
      if (applied) continue;
      for (const statement of migration.sql
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean))
        await tx.query(statement);
      await tx.query("INSERT INTO schema_migrations(version) VALUES($1)", [
        migration.version,
      ]);
    }
  });
  return db;
}

const globalDb = globalThis as unknown as { cardsDb?: Promise<Database> };
export function getDb() {
  if (!globalDb.cardsDb) {
    const url = process.env.DATABASE_URL?.trim();
    if (!url && process.env.NODE_ENV === "production")
      throw new Error("Configura DATABASE_URL para ejecutar en producción.");
    globalDb.cardsDb = createDatabase(
      url,
      process.env.NODE_ENV !== "production"
        ? resolve(
            process.cwd(),
            ".data",
            process.env.CARDS_LOCAL_DATA_DIR === "qa" ? "qa" : "postgres",
          )
        : undefined,
    ).catch((error) => {
      globalDb.cardsDb = undefined;
      throw error;
    });
  }
  return globalDb.cardsDb;
}
