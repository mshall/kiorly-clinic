import { defineConfig } from "@playwright/test";

/**
 * W484 D3: the Business-only web smoke against a PRIVATE stack the caller started (web + API on private ports, API on a private database seeded with the demo data, NO Marketplace
 * variable set and nothing listening on the loopback Kiorly port 4000). It starts nothing, so it never collides with another checkout.
 *   BUSINESS_ONLY_BASE_URL=http://127.0.0.1:5484 npx playwright test -c playwright.business-only.config.ts
 * Never 3000/5173/5175, never the founder checkout (3020/5190/5191).
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /business-only-web-smoke\.spec\.ts/,
  timeout: 240_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.BUSINESS_ONLY_BASE_URL ?? "http://127.0.0.1:5484", channel: "chrome", locale: "en", trace: "retain-on-failure" },
});
