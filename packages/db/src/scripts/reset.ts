import { Client } from "pg";
import { getDatabaseUrl, isSimulationModeEnv, loadLocalEnv } from "./env.ts";
import { runMigrations } from "./migrate.ts";
import { runSeed, SEEDED_TABLES } from "./seed.ts";

async function runReset(): Promise<void> {
  loadLocalEnv();

  if (!isSimulationModeEnv()) {
    throw new Error(
      "Refusing to run db:reset because SIMULATION_MODE is not explicitly set to true.",
    );
  }

  const client = new Client({ connectionString: getDatabaseUrl() });
  await client.connect();

  try {
    await runMigrations(client);

    const truncateList = [...SEEDED_TABLES].reverse().join(", ");
    let counts: Record<string, number>;
    await client.query("begin");
    try {
      await client.query(`truncate table ${truncateList} restart identity cascade`);
      await client.query("alter sequence citizen_report_code_seq restart with 15");
      await client.query("alter sequence alert_code_seq restart with 9");
      counts = await runSeed(client);
      await client.query("commit");
    } catch (err) {
      await client.query("rollback");
      throw err;
    }
    const rainTotalRes = await client.query<{ total_mm: string }>(
      "select coalesce(sum(rain_mm_hr), 0)::text as total_mm from weather_readings where kind = 'observed'",
    );
    const highRiskRes = await client.query<{ count: string }>(
      "select count(*)::text as count from localities where risk_level = 'high'",
    );
    const pendingReportsRes = await client.query<{ count: string }>(
      "select count(*)::text as count from citizen_reports where status = 'pending'",
    );

    console.log("db:reset complete");
    console.log("row counts:", JSON.stringify(counts));
    console.log("observed_rain_total_mm:", Number(rainTotalRes.rows[0]?.total_mm ?? 0));
    console.log("high_risk_localities:", Number(highRiskRes.rows[0]?.count ?? 0));
    console.log("pending_reports:", Number(pendingReportsRes.rows[0]?.count ?? 0));
  } finally {
    await client.end();
  }
}

runReset().catch((err: unknown) => {
  console.error("db:reset failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
