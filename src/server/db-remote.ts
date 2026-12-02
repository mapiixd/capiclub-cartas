import { Pool, type PoolClient } from "pg";
import type { Database, Queryable } from "./db";

export function openRemoteDatabase(
  url: string,
  ca = process.env.DATABASE_SSL_CA?.trim(),
): Database {
  let connectionString = url;
  if (ca) {
    const parsed = new URL(url);
    // pg replaces the explicit ssl object when these URI options are present.
    for (const option of [
      "ssl",
      "sslmode",
      "sslcert",
      "sslkey",
      "sslrootcert",
      "uselibpqcompat",
    ])
      parsed.searchParams.delete(option);
    connectionString = parsed.toString();
  }
  const pool = new Pool({
    connectionString,
    ...(ca
      ? { ssl: { ca: ca.replace(/\\n/g, "\n"), rejectUnauthorized: true } }
      : {}),
    max: 1,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
  });
  // Idle connection failures must not become unhandled EventEmitter errors.
  pool.on("error", () => {
    console.error(
      "Se cerró una conexión PostgreSQL inactiva; se reconectará al consultar.",
    );
  });
  const wrap = (client: Pool | PoolClient): Queryable => ({
    async query<T extends Record<string, unknown>>(
      query: string,
      params: unknown[] = [],
    ) {
      // Unnamed, parameterized queries work with Supabase's transaction pooler.
      return (await client.query<T>(query, params)).rows;
    },
  });
  return {
    ...wrap(pool),
    async transaction(fn) {
      const client = await pool.connect();
      let discard = false;
      try {
        await client.query("BEGIN");
        const result = await fn(wrap(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          discard = true;
        }
        throw error;
      } finally {
        client.release(discard);
      }
    },
    close: () => pool.end(),
  };
}
