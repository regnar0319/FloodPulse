import { createHash } from "node:crypto";
import { Client } from "pg";

function quoteIdent(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function canonicalize(value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === "object") {
    const out = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = canonicalize((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function hashRows(rows: unknown[]): string {
  const serialized = rows.map((row) => JSON.stringify(canonicalize(row))).sort();
  return createHash("sha256").update(serialized.join("\n")).digest("hex").slice(0, 16);
}

async function main(): Promise<void> {
  // Intentionally do NOT call loadLocalEnv() so this script never falls back to .env.local.
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error(
      "ERROR: DATABASE_URL is not set in the shell. Refusing to fall back to .env.local.",
    );
    process.exitCode = 1;
    return;
  }

  let targetHost: string;
  try {
    targetHost = new URL(databaseUrl).hostname;
  } catch {
    console.error("ERROR: DATABASE_URL is not a valid URL.");
    process.exitCode = 1;
    return;
  }

  console.log("target_host:", targetHost);

  const expectedHost = process.env.EXPECTED_DB_HOST?.trim();
  if (expectedHost && targetHost !== expectedHost) {
    console.error(
      `ERROR: target_host (${targetHost}) does not match EXPECTED_DB_HOST (${expectedHost}).`,
    );
    process.exitCode = 1;
    return;
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query("begin isolation level repeatable read read only");
    try {
      const tablesRes = await client.query<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = 'public' order by tablename asc",
      );

      const summary: Array<{ table: string; count: number; hash: string }> = [];

      for (const { tablename } of tablesRes.rows) {
        const res = await client.query<{ row_data: unknown }>(
          `select to_jsonb(t) as row_data from public.${quoteIdent(tablename)} t`,
        );
        const rows = res.rows.map((r) => r.row_data);
        const hash = hashRows(rows);
        summary.push({ table: tablename, count: rows.length, hash });
        console.log(`${tablename}: count=${rows.length} hash=${hash}`);
      }

      const overallHash = createHash("sha256")
        .update(JSON.stringify(summary))
        .digest("hex")
        .slice(0, 16);
      console.log("overall_hash:", overallHash);

      await client.query("commit");
    } catch (err) {
      await client.query("rollback");
      throw err;
    }
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error("fingerprint failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
