import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const EXTERNAL_BASE = process.env.API_BASE_URL?.trim().replace(/\/$/, "") || "";
const SMOKE_PORT = Number(process.env.SMOKE_PORT ?? "3000");
const BASE = EXTERNAL_BASE || `http://127.0.0.1:${SMOKE_PORT}`;
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function assertSafeMutationEnv() {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) {
    throw new Error("Refusing to run mutations: DATABASE_URL is not set in the shell.");
  }

  let host;
  try {
    host = new URL(dbUrl).hostname.toLowerCase();
  } catch {
    throw new Error("Refusing to run mutations: DATABASE_URL is not a valid URL.");
  }

  if (host !== "neon.tech" && !host.endsWith(".neon.tech")) {
    throw new Error(
      `Refusing to run mutations: DATABASE_URL host (${host}) does not end in neon.tech.`,
    );
  }

  const simMode = process.env.SIMULATION_MODE?.trim().toLowerCase();
  if (simMode !== "true") {
    throw new Error('Refusing to run mutations: SIMULATION_MODE must be explicitly set to "true".');
  }

  if (EXTERNAL_BASE && process.env.SMOKE_ALLOW_EXTERNAL_SERVER?.trim().toLowerCase() !== "true") {
    throw new Error(
      "Refusing to mutate an external API_BASE_URL server without binding proof. Unset API_BASE_URL so smoke-api launches a controlled server with the checked environment, or set SMOKE_ALLOW_EXTERNAL_SERVER=true if you verified the external server uses the same Neon DATABASE_URL.",
    );
  }

  console.log(`Guard OK: target_host=${host} SIMULATION_MODE=true run_id=${RUN_ID}`);
}

async function waitForServer(url, timeoutMs = 45_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet.
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for controlled server at ${url}`);
}

function startControlledServer() {
  const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const child = spawn(
    command,
    ["--filter", "@floodshield/web", "start", "-p", String(SMOKE_PORT)],
    {
      env: process.env,
      stdio: "inherit",
      shell: process.platform === "win32",
    },
  );
  return child;
}

function stopControlledServer(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

async function req(path, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

function assertMeta(body, label) {
  assert.ok(body && typeof body === "object", `${label}: response must be an object`);
  assert.ok(body.meta && typeof body.meta === "object", `${label}: missing meta`);
  assert.equal(typeof body.meta.simulated, "boolean", `${label}: meta.simulated must be boolean`);
  assert.equal(
    typeof body.meta.generatedAt,
    "string",
    `${label}: meta.generatedAt must be ISO string`,
  );
}

function assertError(res, expectedStatus, label) {
  assert.equal(
    res.status,
    expectedStatus,
    `${label}: expected HTTP ${expectedStatus}, got ${res.status}`,
  );
  assertMeta(res.body, label);
  assert.ok(
    res.body.error && typeof res.body.error.code === "string",
    `${label}: missing error.code`,
  );
  assert.ok(
    res.body.error && typeof res.body.error.message === "string",
    `${label}: missing error.message`,
  );
}

function logPass(name, detail = "") {
  console.log(`PASS  ${name}${detail ? ` (${detail})` : ""}`);
}

async function run() {
  assertSafeMutationEnv();

  let serverChild = null;
  if (!EXTERNAL_BASE) {
    serverChild = startControlledServer();
  }

  try {
    if (serverChild) {
      await waitForServer(`${BASE}/settings`);
    }

    // 1. GET /api/overview (capture baseline counts for repeatable runs)
    let baselineTotalReports = 0;
    let baselinePendingReports = 0;
    let baselineActiveAlerts = 0;
    {
      const res = await req("/api/overview");
      assert.equal(res.status, 200);
      assertMeta(res.body, "GET /api/overview");
      const d = res.body.data;
      assert.equal(d.totalZones, 32);
      assert.equal(d.highRiskCount, 8);
      assert.equal(d.calculated24hRainMm, 250);
      assert.equal(d.watchlist.length, 3);
      baselineTotalReports = d.totalReports;
      baselinePendingReports = d.pendingReports;
      baselineActiveAlerts = d.activeAlerts.length;
      logPass(
        "GET /api/overview",
        `200, 32 zones, 8 high, 250mm, baseline reports=${baselineTotalReports} activeAlerts=${baselineActiveAlerts}`,
      );
    }

    // 2. GET /api/weather
    {
      const res = await req("/api/weather");
      assert.equal(res.status, 200);
      assertMeta(res.body, "GET /api/weather");
      assert.equal(res.body.data.observed.length, 6);
      assert.equal(res.body.data.forecast.length, 6);
      assert.equal(res.body.data.calculated24hRainMm, 250);
      logPass("GET /api/weather", "200, 6 observed, 6 forecast, 250mm");
    }

    // 3. GET /api/localities
    {
      const all = await req("/api/localities");
      assert.equal(all.status, 200);
      assertMeta(all.body, "GET /api/localities");
      assert.equal(all.body.data.length, 32);

      const search = await req("/api/localities?q=dadar");
      assert.equal(search.status, 200);
      assertMeta(search.body, "GET /api/localities?q=dadar");
      assert.ok(search.body.data.some((l) => l.slug === "dadar"));
      logPass("GET /api/localities", "200, all=32, q=dadar matched");
    }

    // 4. GET /api/map/layers (200 + 400)
    {
      const res = await req(
        "/api/map/layers?risk=high&layers=markers,heatmap,drainage,sensors,corridors,incidents",
      );
      assert.equal(res.status, 200);
      assertMeta(res.body, "GET /api/map/layers");
      assert.equal(res.body.data.markers.length, 8);
      assert.equal(res.body.data.heatmap.length, 8);
      assert.equal(res.body.data.corridors.length, 3);
      logPass("GET /api/map/layers", "200, filtered high=8");

      const badRisk = await req("/api/map/layers?risk=extreme");
      assertError(badRisk, 400, "GET /api/map/layers?risk=extreme");
      logPass("GET /api/map/layers invalid risk", "400");

      const badLayer = await req("/api/map/layers?layers=satellites");
      assertError(badLayer, 400, "GET /api/map/layers?layers=satellites");
      logPass("GET /api/map/layers invalid layer", "400");
    }

    // 5. GET /api/predictions/:localityId (200 with history, 200 without history, 404, 400)
    {
      const dadar = await req("/api/predictions/dadar");
      assert.equal(dadar.status, 200);
      assertMeta(dadar.body, "GET /api/predictions/dadar");
      assert.equal(dadar.body.data.probability, 87);
      assert.equal(dadar.body.data.historicalComparison.length, 3);
      assert.equal(dadar.body.data.historicalComparison[0].isIllustrative, true);
      logPass("GET /api/predictions/dadar", "200, prob=87, history=3 illustrative");

      const chembur = await req("/api/predictions/chembur");
      assert.equal(chembur.status, 200);
      assert.deepEqual(chembur.body.data.historicalComparison, []);
      logPass("GET /api/predictions/chembur", "200, empty history []");

      const missing = await req("/api/predictions/no-such-locality");
      assertError(missing, 404, "GET /api/predictions/no-such-locality");
      logPass("GET /api/predictions/no-such-locality", "404");

      const bad = await req("/api/predictions/bad!id");
      assertError(bad, 400, "GET /api/predictions/bad!id");
      logPass("GET /api/predictions/bad!id", "400");
    }

    // 6. GET /api/routes/:localityId (200 with data, 200 empty lists, 404)
    {
      const dadar = await req("/api/routes/dadar");
      assert.equal(dadar.status, 200);
      assertMeta(dadar.body, "GET /api/routes/dadar");
      assert.equal(dadar.body.data.corridors.length, 3);
      assert.equal(dadar.body.data.resources.length, 1);
      logPass("GET /api/routes/dadar", "200, 3 corridors, 1 resource");

      const chembur = await req("/api/routes/chembur");
      assert.equal(chembur.status, 200);
      assert.deepEqual(chembur.body.data.corridors, []);
      assert.deepEqual(chembur.body.data.resources, []);
      logPass("GET /api/routes/chembur", "200, empty corridors & resources");

      const missing = await req("/api/routes/no-such-locality");
      assertError(missing, 404, "GET /api/routes/no-such-locality");
      logPass("GET /api/routes/no-such-locality", "404");
    }

    // 7. GET /api/reports, POST /api/reports, PATCH /api/reports/:id/verify
    let createdReportId = "";
    let createdReportCode = "";
    {
      const list = await req("/api/reports");
      assert.equal(list.status, 200);
      assert.equal(list.body.data.length, baselineTotalReports);
      logPass("GET /api/reports", `200, ${list.body.data.length} reports`);

      const badStatus = await req("/api/reports?status=unknown");
      assertError(badStatus, 400, "GET /api/reports?status=unknown");
      logPass("GET /api/reports invalid status", "400");

      const badJson = await req("/api/reports", {
        method: "POST",
        body: "{bad json",
      });
      assertError(badJson, 400, "POST /api/reports invalid JSON");
      logPass("POST /api/reports invalid JSON", "400");

      const badBody = await req("/api/reports", {
        method: "POST",
        body: JSON.stringify({ localityId: "dadar" }),
      });
      assertError(badBody, 400, "POST /api/reports invalid body");
      logPass("POST /api/reports invalid body", "400");

      const missingLoc = await req("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          localityId: "no-such-locality",
          reportType: "waterlogging",
          severity: "moderate",
          description: `Smoke test missing locality ${RUN_ID}`,
        }),
      });
      assertError(missingLoc, 404, "POST /api/reports missing locality");
      logPass("POST /api/reports missing locality", "404");

      const uniqueDesc = `Smoke test waterlogging report ${RUN_ID}`;
      const created = await req("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          localityId: "dadar",
          reportType: "waterlogging",
          severity: "high",
          description: uniqueDesc,
          reporterLabel: `Smoke Test ${RUN_ID}`,
        }),
      });
      assert.equal(created.status, 201);
      assertMeta(created.body, "POST /api/reports");
      assert.match(created.body.data.code, /^FS-\d{3,}$/);
      assert.equal(created.body.data.status, "pending");
      assert.equal(created.body.data.description, uniqueDesc);
      createdReportId = created.body.data.id;
      createdReportCode = created.body.data.code;
      logPass("POST /api/reports", `201, code=${createdReportCode}`);

      const verifyMalformed = await req("/api/reports/bad!id/verify", {
        method: "PATCH",
        body: JSON.stringify({ status: "verified" }),
      });
      assertError(verifyMalformed, 400, "PATCH /api/reports/bad!id/verify");
      logPass("PATCH /api/reports/:id/verify malformed ID", "400");

      const verifyMissing = await req("/api/reports/rep-fs-999999/verify", {
        method: "PATCH",
        body: JSON.stringify({ status: "verified" }),
      });
      assertError(verifyMissing, 404, "PATCH /api/reports/rep-fs-999999/verify");
      logPass("PATCH /api/reports/:id/verify missing", "404");

      const verifyBad = await req(`/api/reports/${createdReportId}/verify`, {
        method: "PATCH",
        body: JSON.stringify({ status: "pending" }),
      });
      assertError(verifyBad, 400, "PATCH /api/reports/:id/verify invalid status");
      logPass("PATCH /api/reports/:id/verify invalid status", "400");

      const verified = await req(`/api/reports/${createdReportId}/verify`, {
        method: "PATCH",
        body: JSON.stringify({ status: "verified" }),
      });
      assert.equal(verified.status, 200);
      assert.equal(verified.body.data.status, "verified");
      logPass("PATCH /api/reports/:id/verify", `200, verified ${createdReportCode}`);

      const conflict = await req(`/api/reports/${createdReportId}/verify`, {
        method: "PATCH",
        body: JSON.stringify({ status: "rejected" }),
      });
      assertError(conflict, 409, "PATCH /api/reports/:id/verify conflict");
      logPass("PATCH /api/reports/:id/verify conflict", "409 on non-pending");

      const seededConflict = await req("/api/reports/FS-013/verify", {
        method: "PATCH",
        body: JSON.stringify({ status: "rejected" }),
      });
      assertError(seededConflict, 409, "PATCH /api/reports/FS-013/verify conflict");
      logPass("PATCH /api/reports/FS-013/verify conflict", "409 on already-verified");

      const afterOverview = await req("/api/overview");
      assert.equal(afterOverview.status, 200);
      assert.equal(afterOverview.body.data.totalReports, baselineTotalReports + 1);
      assert.equal(afterOverview.body.data.pendingReports, baselinePendingReports);
      logPass(
        "GET /api/overview after report verify",
        `total=${baselineTotalReports + 1}, pending=${baselinePendingReports}`,
      );
    }

    // 8. GET /api/alerts, POST /api/alerts (preview + real)
    {
      const list = await req("/api/alerts");
      assert.equal(list.status, 200);
      const baselineAlertsCount = list.body.data.length;
      logPass("GET /api/alerts", `200, ${baselineAlertsCount} alerts`);

      const bad = await req("/api/alerts", {
        method: "POST",
        body: JSON.stringify({ title: "x" }),
      });
      assertError(bad, 400, "POST /api/alerts invalid body");
      logPass("POST /api/alerts invalid body", "400");

      const preview = await req("/api/alerts", {
        method: "POST",
        body: JSON.stringify({
          localityId: "dadar",
          severity: "high",
          targetWards: ["G/N"],
          title: `Smoke preview alert ${RUN_ID}`,
          situation: `Preview only ${RUN_ID}; must not persist to database.`,
          precautions: ["Stay alert"],
          preview: true,
        }),
      });
      assert.equal(preview.status, 200);
      assert.equal(preview.body.data.persisted, false);
      assert.equal(preview.body.data.dispatchStatus, "simulated");
      logPass("POST /api/alerts preview=true", "200, persisted=false");

      const afterPreview = await req("/api/alerts");
      assert.equal(afterPreview.body.data.length, baselineAlertsCount);

      const alertTitle = `Smoke simulated alert ${RUN_ID}`;
      const created = await req("/api/alerts", {
        method: "POST",
        body: JSON.stringify({
          localityId: "sion",
          severity: "high",
          targetWards: ["F/N"],
          title: alertTitle,
          situation: `Simulated broadcast smoke test alert ${RUN_ID}.`,
          precautions: ["Avoid Sion underpass"],
          preview: false,
        }),
      });
      assert.equal(created.status, 201);
      assert.equal(created.body.data.persisted, true);
      assert.equal(created.body.data.dispatchStatus, "simulated");
      assert.match(created.body.data.alert.code, /^FS-A\d{2,}$/);
      assert.equal(created.body.data.alert.title, alertTitle);
      logPass("POST /api/alerts", `201, code=${created.body.data.alert.code}, simulated`);

      const afterAlerts = await req("/api/alerts");
      assert.equal(afterAlerts.body.data.length, baselineAlertsCount + 1);
      assert.ok(afterAlerts.body.data.some((a) => a.code === created.body.data.alert.code));
      logPass("GET /api/alerts after create", `count=${baselineAlertsCount + 1}`);
    }

    console.log("\nAll API smoke tests passed.");
    console.log("Reminder: run `pnpm db:reset` to restore the test database to seeded state.");
  } finally {
    stopControlledServer(serverChild);
  }
}

run().catch((err) => {
  console.error("Smoke test failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
