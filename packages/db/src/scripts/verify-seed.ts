import { createHash } from "node:crypto";
import { Client } from "pg";
import { getDatabaseUrl, loadLocalEnv } from "./env.ts";
import { SEEDED_TABLES } from "./seed.ts";

function hashRows(rows: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 16);
}

async function main(): Promise<void> {
  loadLocalEnv();
  const databaseUrl = getDatabaseUrl();
  console.log("target_host:", new URL(databaseUrl).hostname);

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query("begin isolation level repeatable read read only");
    try {
      const counts: Record<string, number> = {};
      const hashes: Record<string, string> = {};

      for (const table of SEEDED_TABLES) {
        const res = await client.query(`select * from ${table} order by id asc`);
        counts[table] = res.rows.length;
        hashes[table] = hashRows(res.rows);
      }

      const overallHash = hashRows(
        SEEDED_TABLES.map((t) => ({ table: t, count: counts[t], hash: hashes[t] })),
      );

      const highRiskRes = await client.query<{ count: string }>(
        "select count(*)::text as count from localities where risk_level = 'high'",
      );
      const top3Res = await client.query<{ name: string; risk_score: number }>(
        "select name, risk_score from localities order by risk_score desc, name asc limit 3",
      );
      const obsStatsRes = await client.query<{ total_mm: string; latest_mm: string }>(
        `select
           coalesce(sum(rain_mm_hr), 0)::text as total_mm,
           (select rain_mm_hr::text from weather_readings where kind = 'observed' order by observed_at desc limit 1) as latest_mm
         from weather_readings
         where kind = 'observed'`,
      );
      const peakFcRes = await client.query<{ peak_mm: string }>(
        "select coalesce(max(rain_mm_hr), 0)::text as peak_mm from weather_readings where kind = 'forecast'",
      );
      const reportsRes = await client.query<{ status: string; n: number }>(
        "select status, count(*)::int as n from citizen_reports group by status order by status",
      );
      const alertsRes = await client.query<{ status: string; severity: string; n: number }>(
        "select status, severity, count(*)::int as n from alerts group by status, severity order by status, severity",
      );
      const seqRes = await client.query<{
        report_last: string;
        report_called: boolean;
        alert_last: string;
        alert_called: boolean;
      }>(
        `select
           (select last_value::text from citizen_report_code_seq) as report_last,
           (select is_called from citizen_report_code_seq) as report_called,
           (select last_value::text from alert_code_seq) as alert_last,
           (select is_called from alert_code_seq) as alert_called`,
      );

      await client.query("commit");

      console.log("counts:", JSON.stringify(counts));
      console.log("hashes:", JSON.stringify(hashes));
      console.log("overall_hash:", overallHash);
      console.log("high_risk_localities:", Number(highRiskRes.rows[0]?.count ?? 0));
      console.log(
        "top3_watchlist:",
        top3Res.rows.map((r) => `${r.name}:${r.risk_score}`).join(","),
      );
      console.log("observed_rain_total_mm:", Number(obsStatsRes.rows[0]?.total_mm ?? 0));
      console.log("latest_observed_mm_hr:", Number(obsStatsRes.rows[0]?.latest_mm ?? 0));
      console.log("peak_forecast_mm_hr:", Number(peakFcRes.rows[0]?.peak_mm ?? 0));
      console.log("reports_by_status:", JSON.stringify(reportsRes.rows));
      console.log("alerts_by_status_severity:", JSON.stringify(alertsRes.rows));
      console.log("sequences:", JSON.stringify(seqRes.rows[0] ?? {}));
    } catch (err) {
      await client.query("rollback");
      throw err;
    }
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error("verify-seed failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
