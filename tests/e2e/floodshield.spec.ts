import { expect, test } from "@playwright/test";

// Tests capture live baseline counts and derive newly generated report/alert codes
// from the UI confirmation banner so repeated runs pass against the same database
// without requiring a manual reset before each run.

const ALL_ROUTES = [
  "/",
  "/map",
  "/weather",
  "/prediction",
  "/reports",
  "/alerts",
  "/response",
  "/settings",
];

interface TestLocality {
  id: string;
  slug: string;
}

interface TestAlert {
  code: string;
  status: "active" | "resolved";
  severity: "low" | "moderate" | "high" | "critical";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getLocalities(page: import("@playwright/test").Page): Promise<TestLocality[]> {
  const response = await page.request.get("/api/localities");
  expect(response.status()).toBe(200);
  const body: unknown = await response.json();
  if (!isRecord(body) || !Array.isArray(body.data)) {
    throw new Error("The localities endpoint returned an unexpected response.");
  }
  return body.data.filter(
    (item): item is TestLocality =>
      isRecord(item) && typeof item.id === "string" && typeof item.slug === "string",
  );
}

async function getAlerts(page: import("@playwright/test").Page): Promise<TestAlert[]> {
  const response = await page.request.get("/api/alerts");
  expect(response.status()).toBe(200);
  const body: unknown = await response.json();
  if (!isRecord(body) || !Array.isArray(body.data)) {
    throw new Error("The alerts endpoint returned an unexpected response.");
  }
  return body.data.filter(
    (item): item is TestAlert =>
      isRecord(item) &&
      typeof item.code === "string" &&
      (item.status === "active" || item.status === "resolved") &&
      (item.severity === "low" ||
        item.severity === "moderate" ||
        item.severity === "high" ||
        item.severity === "critical"),
  );
}

test("all 8 routes load with no console or page errors", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  for (const route of ALL_ROUTES) {
    const response = await page.goto(route, { waitUntil: "networkidle" });
    expect(response?.status(), `${route} should return HTTP 200`).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }

  expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
  expect(pageErrors, `Unexpected page errors: ${pageErrors.join(" | ")}`).toEqual([]);
});

test("Reports selects the URL locality after navigation and refresh", async ({ page }) => {
  const localities = await getLocalities(page);
  expect(localities.length).toBeGreaterThan(1);
  const selected = localities[1]!;

  await page.goto(`/reports?locality=${encodeURIComponent(selected.id)}`);
  const localitySelect = page.getByLabel("Locality");
  await expect(localitySelect).toHaveValue(selected.id);

  await page.reload();
  await expect(localitySelect).toHaveValue(selected.id);
});

test("Alerts initializes its composer locality from the URL", async ({ page }) => {
  const localities = await getLocalities(page);
  expect(localities.length).toBeGreaterThan(1);
  const selected = localities[1]!;

  await page.goto(`/alerts?locality=${encodeURIComponent(selected.id)}`);
  await page.getByRole("button", { name: "Simulate creating an alert" }).click();
  await expect(page.getByLabel("Locality")).toHaveValue(selected.id);
});

test("invalid locality query values fall back to an API locality", async ({ page }) => {
  const localities = await getLocalities(page);
  expect(localities.length).toBeGreaterThan(0);
  const fallback = localities[0]!;
  const invalidId = `__invalid__${fallback.id}`;

  await page.goto(`/reports?locality=${encodeURIComponent(invalidId)}`);
  await expect(page.getByLabel("Locality")).toHaveValue(fallback.id);

  await page.goto(`/alerts?locality=${encodeURIComponent(invalidId)}`);
  await page.getByRole("button", { name: "Simulate creating an alert" }).click();
  await expect(page.getByLabel("Locality")).toHaveValue(fallback.id);
});

test("changing the selected alert preserves the locality query parameter", async ({ page }) => {
  const localities = await getLocalities(page);
  expect(localities.length).toBeGreaterThan(0);
  const selectedLocality = localities[0]!;
  const alerts = await getAlerts(page);
  const groups = [
    {
      tab: "Active high risk",
      alerts: alerts.filter(
        (alert) =>
          alert.status === "active" && (alert.severity === "high" || alert.severity === "critical"),
      ),
    },
    {
      tab: "Moderate & low",
      alerts: alerts.filter(
        (alert) =>
          alert.status === "active" && alert.severity !== "high" && alert.severity !== "critical",
      ),
    },
    { tab: "Resolved", alerts: alerts.filter((alert) => alert.status === "resolved") },
  ];
  const group = groups.find((candidate) => candidate.alerts.length > 1);
  test.skip(!group, "At least two alerts in the same queue are needed.");
  if (!group) return;

  await page.goto(`/alerts?locality=${encodeURIComponent(selectedLocality.id)}&keep=phase2`);
  await page.getByRole("tab", { name: group.tab }).click();
  const nextAlert = group.alerts[1]!;
  await page.getByRole("button").filter({ hasText: nextAlert.code }).click();

  const url = new URL(page.url());
  expect(url.searchParams.get("locality")).toBe(selectedLocality.id);
  expect(url.searchParams.get("keep")).toBe("phase2");
  expect(url.searchParams.get("alert")).toBe(nextAlert.code);
});

test("locality is preserved across navigation and browser history", async ({ page }) => {
  const localities = await getLocalities(page);
  expect(localities.length).toBeGreaterThan(1);
  const selected = localities[1]!;
  const url = `/reports?locality=${encodeURIComponent(selected.id)}&keep=phase2`;

  await page.goto(url);
  await expect(page.getByLabel("Locality")).toHaveValue(selected.id);
  await page.getByRole("link", { name: "Flood Prediction" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/prediction\\?.*locality=${encodeURIComponent(selected.id)}.*keep=phase2`),
  );
  await expect(page.getByLabel("Select locality")).toHaveValue(selected.id);

  await page.goBack();
  await expect(page).toHaveURL(
    new RegExp(`/reports\\?.*locality=${encodeURIComponent(selected.id)}`),
  );
  await expect(page.getByLabel("Locality")).toHaveValue(selected.id);
});

test("weather and prediction views identify source timestamps and stored factors", async ({
  page,
}) => {
  await page.goto("/weather", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Weather monitoring" })).toBeVisible();
  await expect(page.getByText(/^Source: /)).toBeVisible();
  await expect(page.getByText(/Observed rows through /)).toBeVisible();

  const localities = await getLocalities(page);
  const selected = localities[0];
  expect(selected).toBeDefined();
  if (!selected) return;

  await page.goto(`/prediction?locality=${encodeURIComponent(selected.id)}`, {
    waitUntil: "networkidle",
  });
  await expect(page.getByText(/Estimate generated /)).toBeVisible();
  await expect(page.getByText(/Locality data updated /)).toBeVisible();
  await expect(
    page.getByText("Values stored for this locality; no inferred weighting."),
  ).toBeVisible();

  await page.goto(`/map?locality=${encodeURIComponent(selected.id)}`, {
    waitUntil: "networkidle",
  });
  await expect(page.getByText(/Locality record updated /)).toBeVisible();
  await expect(page.getByText("Illustrative", { exact: true }).first()).toBeVisible();
});

test("submit a report, verify it, and confirm Overview counts update", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const initialReportsRes = await page.request.get("/api/overview");
  expect(initialReportsRes.status()).toBe(200);
  const initialOverview = (await initialReportsRes.json()) as {
    data: { totalReports: number; pendingReports: number };
  };
  const initialTotal = initialOverview.data.totalReports;
  const initialPending = initialOverview.data.pendingReports;

  await page.goto("/reports", { waitUntil: "networkidle" });

  await page.getByLabel("Description").fill("E2E test waterlogging report near Dadar plaza");
  await page.getByRole("button", { name: "Submit sample report" }).click();

  const submitBanner = page.getByText(/Submitted report FS-\d+ as Pending\./);
  await expect(submitBanner).toBeVisible();
  const submitText = await submitBanner.innerText();
  const codeMatch = submitText.match(/FS-\d+/);
  expect(codeMatch, `Expected report code in banner: ${submitText}`).not.toBeNull();
  const reportCode = codeMatch![0];

  const row = page.locator("tr", { hasText: reportCode });
  await expect(row).toBeVisible();
  await expect(row.getByText("Pending")).toBeVisible();

  await row.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText(`Report ${reportCode} marked as Verified.`)).toBeVisible();
  await expect(row.getByText("Verified")).toBeVisible();

  const auditResponse = await page.request.get("/api/audit");
  expect(auditResponse.status()).toBe(200);
  const auditBody: unknown = await auditResponse.json();
  if (!isRecord(auditBody) || !Array.isArray(auditBody.data)) {
    throw new Error("The operations audit endpoint returned an unexpected response.");
  }
  expect(
    auditBody.data.some(
      (event) =>
        isRecord(event) &&
        event.entityCode === reportCode &&
        event.eventType === "status_changed" &&
        event.previousStatus === "pending" &&
        event.newStatus === "verified",
    ),
  ).toBe(true);

  await page.goto("/", { waitUntil: "networkidle" });
  const reportsCard = page.locator("div.fs-panel", { hasText: "Waterlogging reports" }).first();
  await expect(reportsCard).toContainText(String(initialTotal + 1));
  await expect(reportsCard).toContainText(`${initialPending} awaiting verification`);
});

test("resolving a simulated alert persists its status and audit event", async ({ page }) => {
  const activeAlert = (await getAlerts(page)).find((alert) => alert.status === "active");
  test.skip(!activeAlert, "An active alert is needed to exercise simulated resolution.");
  if (!activeAlert) return;

  await page.goto(`/alerts?alert=${encodeURIComponent(activeAlert.code)}`, {
    waitUntil: "networkidle",
  });
  const resolveButton = page.getByRole("button", { name: "Resolve simulated alert" });
  await expect(resolveButton).toBeVisible();
  await resolveButton.click();
  await expect(
    page.getByText(
      `Alert ${activeAlert.code} resolved in simulation. No public notification was sent.`,
    ),
  ).toBeVisible();
  await expect(page.getByText("resolved", { exact: true }).first()).toBeVisible();

  const auditResponse = await page.request.get("/api/audit");
  expect(auditResponse.status()).toBe(200);
  const auditBody: unknown = await auditResponse.json();
  if (!isRecord(auditBody) || !Array.isArray(auditBody.data)) {
    throw new Error("The operations audit endpoint returned an unexpected response.");
  }
  expect(
    auditBody.data.some(
      (event) =>
        isRecord(event) &&
        event.entityCode === activeAlert.code &&
        event.eventType === "status_changed" &&
        event.previousStatus === "active" &&
        event.newStatus === "resolved",
    ),
  ).toBe(true);
});

test("create a simulated alert through preview and confirm, verify on /alerts and Overview", async ({
  page,
}) => {
  await page.goto("/alerts", { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "Simulate creating an alert" }).click();
  await page.getByLabel("Alert title").fill("E2E Simulated Flood Alert");
  await page
    .getByLabel("Predicted situation")
    .fill("E2E test situation describing expected street waterlogging.");
  await page.getByRole("button", { name: "Preview alert" }).click();

  await expect(page.getByRole("heading", { name: "Confirm simulated alert" })).toBeVisible();
  await expect(page.getByText("not persisted yet")).toBeVisible();

  await page.getByRole("button", { name: "Confirm & create simulated alert" }).click();
  const alertBanner = page.getByText(
    /Created simulated alert FS-A\d+\. No public notification was sent\./,
  );
  await expect(alertBanner).toBeVisible();
  const alertText = await alertBanner.innerText();
  const alertCodeMatch = alertText.match(/FS-A\d+/);
  expect(alertCodeMatch, `Expected alert code in banner: ${alertText}`).not.toBeNull();
  const alertCode = alertCodeMatch![0];
  await expect(page.getByText("E2E Simulated Flood Alert").first()).toBeVisible();

  await page.goto("/", { waitUntil: "networkidle" });
  const alertsSection = page.locator("div.fs-panel", { hasText: "Active alerts" }).first();
  await expect(alertsSection).toContainText(alertCode);
});

test("global search opens /map, risk filters and layer toggles work", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });

  await page.keyboard.press("/");
  const searchInput = page.getByRole("combobox", { name: "Search locality" });
  await expect(searchInput).toBeFocused();

  await searchInput.fill("Sion");
  const option = page.getByRole("option", { name: /Sion/i }).first();
  await expect(option).toBeVisible();

  await searchInput.press("ArrowDown");
  await searchInput.press("Enter");

  await expect(page).toHaveURL(/\/map\?locality=loc-sion/);
  await expect(page.getByRole("heading", { name: /Sion, Mumbai/i })).toBeVisible();

  // Risk filter buttons
  await page.getByRole("button", { name: "High", exact: true }).click();
  await expect(page.getByRole("button", { name: "High", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("(8 localities)")).toBeVisible();

  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByText("(32 localities)")).toBeVisible();

  // Layer toggles
  const heatmapToggle = page.getByRole("switch", { name: /Flood-risk heatmap/i });
  await expect(heatmapToggle).toHaveAttribute("aria-checked", "true");
  await heatmapToggle.click();
  await expect(heatmapToggle).toHaveAttribute("aria-checked", "false");

  const drainageToggle = page.getByRole("switch", { name: /Drainage infrastructure/i });
  await expect(drainageToggle).toHaveAttribute("aria-checked", "false");
  await drainageToggle.click();
  await expect(drainageToggle).toHaveAttribute("aria-checked", "true");
});
