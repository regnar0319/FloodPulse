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

  await page.goto("/", { waitUntil: "networkidle" });
  const reportsCard = page.locator("div.fs-panel", { hasText: "Waterlogging reports" }).first();
  await expect(reportsCard).toContainText(String(initialTotal + 1));
  await expect(reportsCard).toContainText(`${initialPending} awaiting verification`);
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
