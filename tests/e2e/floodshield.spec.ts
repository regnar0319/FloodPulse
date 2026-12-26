import { expect, test } from "@playwright/test";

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
  await page.goto("/reports", { waitUntil: "networkidle" });

  await page.getByLabel("Description").fill("E2E test waterlogging report near Dadar plaza");
  await page.getByRole("button", { name: "Submit sample report" }).click();

  await expect(page.getByText("Submitted report FS-015 as Pending.")).toBeVisible();
  const row = page.locator("tr", { hasText: "FS-015" });
  await expect(row).toBeVisible();
  await expect(row.getByText("Pending")).toBeVisible();

  await row.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("Report FS-015 marked as Verified.")).toBeVisible();
  await expect(row.getByText("Verified")).toBeVisible();

  await page.goto("/", { waitUntil: "networkidle" });
  const reportsCard = page.locator("div.fs-panel", { hasText: "Waterlogging reports" }).first();
  await expect(reportsCard).toContainText("15");
  await expect(reportsCard).toContainText("5 awaiting verification");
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
  await expect(
    page.getByText("Created simulated alert FS-A09. No public notification was sent."),
  ).toBeVisible();
  await expect(page.getByText("E2E Simulated Flood Alert").first()).toBeVisible();

  await page.goto("/", { waitUntil: "networkidle" });
  const alertsSection = page.locator("div.fs-panel", { hasText: "Active alerts" }).first();
  await expect(alertsSection).toContainText("FS-A09");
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
