import { defineConfig } from "@playwright/test";

// When E2E_BASE_URL is set, tests target that externally managed server and do
// not start or probe the default local port 3000 server.
const externalBaseUrl = process.env.E2E_BASE_URL?.trim();

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  reporter: "list",
  use: {
    baseURL: externalBaseUrl || "http://127.0.0.1:3000",
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  ...(externalBaseUrl
    ? {}
    : {
        // Always launch a fresh server inheriting the checked shell environment
        // (DATABASE_URL and SIMULATION_MODE) rather than reusing an unknown server.
        webServer: {
          command: "pnpm --filter @floodshield/web start",
          url: "http://127.0.0.1:3000/settings",
          reuseExistingServer: false,
          timeout: 60_000,
        },
      }),
});
