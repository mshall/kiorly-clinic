import { defineConfig, devices } from "@playwright/test";

/**
 * W330: real-browser test of the image crop dialog (react-image-crop). Needs no API or database: a Vite harness mounts the real
 * `ImageCropDialog` with a synthetic image on a private port (5431).
 *   npm run test:e2e:crop -w web
 */
export default defineConfig({
  testDir: "./e2e-crop",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:5431", locale: "en", trace: "retain-on-failure" },
  webServer: {
    command: "npx vite --config e2e-crop/harness/vite.config.ts --port 5431 --strictPort --host 127.0.0.1",
    url: "http://127.0.0.1:5431",
    reuseExistingServer: false,
    timeout: 90_000,
  },
});
