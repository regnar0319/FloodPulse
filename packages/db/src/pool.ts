import { Pool } from "pg";

const globalForPg = globalThis as unknown as {
  __floodshieldPool?: Pool;
};

/**
 * Returns a reused PostgreSQL connection pool for server-side queries.
 * Reads `DATABASE_URL` lazily at runtime so Next.js builds do not require it.
 */
export function getDbPool(): Pool {
  if (!globalForPg.__floodshieldPool) {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }
    const pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
    pool.on("error", (err) => {
      console.error("[db] idle client error:", err instanceof Error ? err.message : err);
    });
    globalForPg.__floodshieldPool = pool;
  }
  return globalForPg.__floodshieldPool;
}

export async function closeDbPool(): Promise<void> {
  if (globalForPg.__floodshieldPool) {
    await globalForPg.__floodshieldPool.end();
    delete globalForPg.__floodshieldPool;
  }
}
