import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { getDatabaseUrl, loadLocalEnv } from "./env.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const MIGRATION_LOCK_KEY = "74192837465";

export async function runMigrations(existingClient?: Client): Promise<string[]> {
  loadLocalEnv();
  const ownsClient = !existingClient;
  const client = existingClient ?? new Client({ connectionString: getDatabaseUrl() });

  if (ownsClient) {
    await client.connect();
  }

  let lockAcquired = false;
  try {
    await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);
    lockAcquired = true;

    await client.query(`
      create table if not exists schema_migrations (
        filename text primary key,
        applied_at timestamptz not null default now()
      )
    `);

    const migrationsDir = resolve(__dirname, "../../migrations");
    const files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    const appliedRes = await client.query<{ filename: string }>(
      "select filename from schema_migrations",
    );
    const applied = new Set(appliedRes.rows.map((r) => r.filename));

    const newlyApplied: string[] = [];
    for (const file of files) {
      if (applied.has(file)) {
        continue;
      }

      const sql = readFileSync(resolve(migrationsDir, file), "utf8");
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into schema_migrations (filename) values ($1)", [file]);
        await client.query("commit");
        newlyApplied.push(file);
      } catch (err) {
        await client.query("rollback");
        throw err;
      }
    }

    return newlyApplied;
  } finally {
    if (lockAcquired) {
      try {
        await client.query("select pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]);
      } catch {
        // Ignore unlock errors when the connection is already lost.
      }
    }
    if (ownsClient) {
      await client.end();
    }
  }
}

const isDirectRun =
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(__filename);

if (isDirectRun) {
  runMigrations()
    .then((applied) => {
      if (applied.length === 0) {
        console.log("db:migrate: no pending migrations.");
      } else {
        console.log(`db:migrate: applied ${applied.length} migration(s): ${applied.join(", ")}`);
      }
    })
    .catch((err: unknown) => {
      console.error("db:migrate failed:", err instanceof Error ? err.message : err);
      process.exitCode = 1;
    });
}
