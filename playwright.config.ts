import { defineConfig, devices } from "@playwright/test";
import { assertLocalBaseUrl } from "./scripts/lib/local-e2e.mjs";

const rawBaseUrl = process.env.E2E_BASE_URL || "http://localhost:3000";
const baseURL = assertLocalBaseUrl(rawBaseUrl);
const parsedUrl = new URL(baseURL);
const port = parsedUrl.port || "3000";

const serverCommand =
  process.env.E2E_SERVER === "start"
    ? `npx next start --hostname ${parsedUrl.hostname} --port ${port}`
    : `npx next dev --hostname ${parsedUrl.hostname} --port ${port}`;

const reuseExisting = process.env.E2E_REUSE_SERVER === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "mobile-chromium",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 375, height: 812 },
      },
    },
  ],
  webServer: {
    command: serverCommand,
    url: `${baseURL}/api/health`,
    reuseExistingServer: reuseExisting,
    timeout: 90_000,
  },
});
