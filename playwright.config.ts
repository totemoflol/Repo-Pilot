import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const STUB_PORT = 4010;

/** Tests run against a production build whose outgoing requests all end at a local stub. */
export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "npx tsx tests/e2e/stub-server.ts", url: `http://127.0.0.1:${STUB_PORT}/ready`, env: { STUB_PORT: String(STUB_PORT) }, reuseExistingServer: false },
    {
      command: `npm run build && npm run start -- -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        REPOPILOT_TEST_UPSTREAM: `http://127.0.0.1:${STUB_PORT}`,
        GITHUB_TOKEN: "e2e-secret-token",
        SCAN_RATE_LIMIT_PER_MINUTE: "500",
        NODE_USE_ENV_PROXY: "0",
      },
    },
  ],
});
