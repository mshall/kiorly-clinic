import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test.describe("KX-10 Kiorly tab", () => {
  test("owner sees performance and booking settings", async ({ page }) => {
    await login(page, "admin@kiorly.com");
    await page.goto("/kiorly");
    const perf = page.getByTestId("kiorly-performance-card");
    await expect(perf).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("kiorly-kpi-bookings")).toBeVisible();
    await expect(page.getByTestId("kiorly-kpi-commission")).toBeVisible();
    const settings = page.getByTestId("kiorly-booking-settings-card");
    await expect(settings).toBeVisible();
    await expect(page.getByTestId("kiorly-auto-confirm")).toBeVisible();
  });

});

test.describe("KX-10 Kiorly tab (Arabic UI)", () => {
  test("Arabic tab renders RTL labels", async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: "cms_locale", value: "ar", url: baseURL ?? "http://localhost:5173" }]);
    await login(page, "admin@kiorly.com");
    await page.goto("/kiorly");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl", { timeout: 60_000 });
    await expect(page.getByTestId("kiorly-performance-card")).toContainText("الأداء", { timeout: 60_000 });
  });
});
