import { Pool, type PoolClient } from "pg";
import type { Database, Queryable } from "./db";

export function openRemoteDatabase(url: string): Database {
  const pool = new Pool({
    connectionString: url,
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
