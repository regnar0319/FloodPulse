import assert from "node:assert/strict";

const BASE = (process.env.API_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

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
  // 1. GET /api/overview
  {
    const res = await req("/api/overview");
    assert.equal(res.status, 200);
    assertMeta(res.body, "GET /api/overview");
    const d = res.body.data;
    assert.equal(d.totalZones, 32);
    assert.equal(d.highRiskCount, 8);
    assert.equal(d.totalReports, 14);
    assert.equal(d.pendingReports, 5);
    assert.equal(d.calculated24hRainMm, 250);
    assert.equal(d.watchlist.length, 3);
    assert.equal(d.activeAlerts.length, 5);
    logPass("GET /api/overview", "200, 32 zones, 8 high, 250mm, 5 active alerts");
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
  {
    const list = await req("/api/reports");
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 14);
    logPass("GET /api/reports", "200, 14 reports");

    const badStatus = await req("/api/reports?status=unknown");
    assertError(badStatus, 400, "GET /api/reports?status=unknown");
    logPass("GET /api/reports invalid status", "400");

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
        description: "Smoke test report against missing locality",
      }),
    });
    assertError(missingLoc, 404, "POST /api/reports missing locality");
    logPass("POST /api/reports missing locality", "404");

    const created = await req("/api/reports", {
      method: "POST",
      body: JSON.stringify({
        localityId: "dadar",
        reportType: "waterlogging",
        severity: "high",
        description: "Smoke test waterlogging report near Dadar station",
        reporterLabel: "Smoke Test",
      }),
    });
    assert.equal(created.status, 201);
    assertMeta(created.body, "POST /api/reports");
    assert.equal(created.body.data.code, "FS-015");
    assert.equal(created.body.data.status, "pending");
    createdReportId = created.body.data.id;
    logPass("POST /api/reports", `201, code=${created.body.data.code}`);

    const verifyMissing = await req("/api/reports/rep-fs-999/verify", {
      method: "PATCH",
      body: JSON.stringify({ status: "verified" }),
    });
    assertError(verifyMissing, 404, "PATCH /api/reports/rep-fs-999/verify");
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
    logPass("PATCH /api/reports/:id/verify", "200, verified FS-015");

    const reportAudit = await req("/api/audit");
    assert.equal(reportAudit.status, 200);
    assertMeta(reportAudit.body, "GET /api/audit");
    assert.ok(
      reportAudit.body.data.some(
        (event) =>
          event.entityCode === verified.body.data.code &&
          event.eventType === "status_changed" &&
          event.previousStatus === "pending" &&
          event.newStatus === "verified",
      ),
    );
    logPass("GET /api/audit report transition", "contains pending → verified");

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
  }

  // 8. GET /api/alerts, POST /api/alerts (preview + real)
  {
    const list = await req("/api/alerts");
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 9);
    logPass("GET /api/alerts", "200, 9 alerts");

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
        title: "Smoke test preview alert",
        situation: "Preview only, must not persist to database.",
        precautions: ["Stay alert"],
        preview: true,
      }),
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.body.data.persisted, false);
    assert.equal(preview.body.data.dispatchStatus, "simulated");
    logPass("POST /api/alerts preview=true", "200, persisted=false");

    const afterPreview = await req("/api/alerts");
    assert.equal(afterPreview.body.data.length, 9);

    const created = await req("/api/alerts", {
      method: "POST",
      body: JSON.stringify({
        localityId: "sion",
        severity: "high",
        targetWards: ["F/N"],
        title: "Smoke test simulated alert",
        situation: "Simulated broadcast smoke test alert.",
        precautions: ["Avoid Sion underpass"],
        preview: false,
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.persisted, true);
    assert.equal(created.body.data.dispatchStatus, "simulated");
    assert.equal(created.body.data.alert.code, "FS-A09");
    logPass("POST /api/alerts", `201, code=${created.body.data.alert.code}, simulated`);

    const resolved = await req(
      `/api/alerts/${encodeURIComponent(created.body.data.alert.id)}/resolve`,
      { method: "PATCH" },
    );
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.data.status, "resolved");
    assert.ok(resolved.body.data.resolvedAt);

    const alertAudit = await req("/api/audit");
    assert.ok(
      alertAudit.body.data.some(
        (event) =>
          event.entityCode === created.body.data.alert.code &&
          event.eventType === "status_changed" &&
          event.previousStatus === "active" &&
          event.newStatus === "resolved",
      ),
    );
    logPass("PATCH /api/alerts/:id/resolve", "200, resolved and audited");
  }

  console.log("\nAll API smoke tests passed.");
  console.log("Reminder: run `pnpm db:reset` to restore the database to seeded state.");
}

run().catch((err) => {
  console.error("Smoke test failed:", err);
  process.exit(1);
});
