import { expect, test } from "@playwright/test";

// Tests require a Neon DATABASE_URL and SIMULATION_MODE="true" in the shell,
// create uniquely named records per run, capture live baseline counts, and
// confirm persistence across full page reloads so repeated runs pass without
// resetting the database in between.
// TODO(m4): Expand E2E coverage for report rejection, 409 conflicts, error/empty states, and 1024px layout.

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

function assertSafeMutationEnv(): void {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) {
    throw new Error("Refusing to run mutating E2E tests: DATABASE_URL is not set in the shell.");
  }

  let host: string;
  try {
    host = new URL(dbUrl).hostname.toLowerCase();
  } catch {
    throw new Error("Refusing to run mutating E2E tests: DATABASE_URL is not a valid URL.");
  }

  if (host !== "neon.tech" && !host.endsWith(".neon.tech")) {
    throw new Error(
      `Refusing to run mutating E2E tests: DATABASE_URL host (${host}) does not end in neon.tech.`,
    );
  }

  const simMode = process.env.SIMULATION_MODE?.trim().toLowerCase();
  if (simMode !== "true") {
    throw new Error(
      'Refusing to run mutating E2E tests: SIMULATION_MODE must be explicitly set to "true".',
    );
  }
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

test("submit a report, verify it, confirm reload persistence and Overview counts", async ({
  page,
}) => {
  assertSafeMutationEnv();
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const uniqueDescription = `E2E report ${runId} waterlogging near Dadar plaza`;

  const initialOverviewRes = await page.request.get("/api/overview");
  expect(initialOverviewRes.status()).toBe(200);
  const initialOverview = (await initialOverviewRes.json()) as {
    data: { totalReports: number; pendingReports: number };
  };
  const initialTotal = initialOverview.data.totalReports;
  const initialPending = initialOverview.data.pendingReports;

  await page.goto("/reports");
  await expect(page.getByLabel("Description")).toBeVisible();
  await page.getByLabel("Description").fill(uniqueDescription);
  await page.getByRole("button", { name: "Submit sample report" }).click();

  const submitBanner = page.getByText(/Submitted report FS-\d+ as Pending\./);
  await expect(submitBanner).toBeVisible();
  const submitText = await submitBanner.innerText();
  const codeMatch = submitText.match(/FS-\d+/);
  expect(codeMatch, `Expected report code in banner: ${submitText}`).not.toBeNull();
  const reportCode = codeMatch![0];

  const row = page.locator("tr", { hasText: reportCode });
  await expect(row).toBeVisible();
  await expect(row).toContainText(uniqueDescription);
  await expect(row.getByText("Pending")).toBeVisible();

  await row.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText(`Report ${reportCode} marked as Verified.`)).toBeVisible();
  await expect(row.getByText("Verified")).toBeVisible();

  // Confirm persistence after full reload by waiting for the specific report row
  await page.reload();
  const reloadedRow = page.locator("tr", { hasText: reportCode });
  await expect(reloadedRow).toBeVisible();
  await expect(reloadedRow).toContainText(uniqueDescription);
  await expect(reloadedRow.getByText("Verified")).toBeVisible();

  await page.goto("/");
  const reportsCard = page.locator("div.fs-panel", { hasText: "Waterlogging reports" }).first();
  await expect(reportsCard).toContainText(String(initialTotal + 1));
  await expect(reportsCard).toContainText(`${initialPending} awaiting verification`);
});

test("create a simulated alert through preview and confirm, confirm reload persistence and Overview", async ({
  page,
}) => {
  assertSafeMutationEnv();
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const uniqueTitle = `E2E Simulated Alert ${runId}`;
  const uniqueSituation = `E2E situation ${runId} describing expected street waterlogging.`;

  await page.goto("/alerts");
  const openBtn = page.getByRole("button", { name: "Simulate creating an alert" });
  await expect(openBtn).toBeVisible();
  await openBtn.click();

  await page.getByLabel("Alert title").fill(uniqueTitle);
  await page.getByLabel("Predicted situation").fill(uniqueSituation);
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
  await expect(page.getByText(uniqueTitle).first()).toBeVisible();

  // Confirm persistence after full reload by waiting for the specific alert
  await page.reload();
  await expect(page.getByText(uniqueTitle).first()).toBeVisible();
  await expect(page.getByText(alertCode).first()).toBeVisible();

  await page.goto("/");
  const alertsSection = page.locator("div.fs-panel", { hasText: "Active alerts" }).first();
  await expect(alertsSection).toContainText(alertCode);
});

test("global search opens /map, risk filters and layer toggles work", async ({ page }) => {
  await page.goto("/");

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
