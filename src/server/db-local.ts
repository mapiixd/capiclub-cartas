import { mkdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Database, Queryable } from "./db";

/** Development and test driver. This module is unreachable in production. */
export async function openLocalDatabase(localPath?: string): Promise<Database> {
  if (localPath) await mkdir(localPath, { recursive: true });
  const pg = new PGlite(localPath);
  await pg.waitReady;
  const wrap = (client: {
    query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
  }): Queryable => ({
    async query<T extends Record<string, unknown>>(
      sql: string,
      params: unknown[] = [],
    ) {
      return (await client.query<T>(sql, params)).rows;
    },
  });
  return {
    ...wrap(pg),
    transaction: (fn) => pg.transaction((tx) => fn(wrap(tx))),
    close: () => pg.close(),
  };
}
