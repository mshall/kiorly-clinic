import { expect, test } from "@playwright/test";
import { login } from "./helpers";

/**
 * Command Center, end to end against a local stack with the command center on (the default; the spec is still opt-in, so it is skipped
 * unless E2E_COMMAND_CENTER=1). Signs in with the local demo seed owner; synthetic data only.
 */
const OWNER = "owner.na@demo.kiorly.test";
const PASSWORD = "Demo@12345";
const SHOTS = process.env.E2E_SHOTS_DIR;

test.skip(process.env.E2E_COMMAND_CENTER !== "1", "needs a local stack with the command center switched on");

for (const [locale, dir] of [["en-US", "ltr"], ["ar-EG", "rtl"]] as const) {
  test.describe(`command center ${locale}`, () => {
    test.use({ locale });
    test("owner opens it from the dashboard", async ({ page }) => {
      await login(page, OWNER, PASSWORD);
      await page.goto("/dashboard");
      await page.getByTestId("cc-card").click();
      const center = page.getByTestId("command-center");
      await expect(center).toBeVisible({ timeout: 30_000 });
      if (dir === "rtl") {
        await page.locator('[data-kx-control="language"]').first().click();
        await page.locator('[data-kx-lang="ar"]').click();
      }
      await expect(center).toBeVisible({ timeout: 30_000 });
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(center.getByTestId(/^cc-metric-/).first()).toBeVisible();
      // No untranslated keys on screen.
      await expect(center).not.toContainText("commandCenter.");
      await page.getByTestId("cc-detect").click();
      await expect(page.getByTestId("cc-detect")).toBeEnabled();
      await expect(center).not.toContainText("commandCenter.");
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/command-center-${dir}.png`, fullPage: true });
    });
  });
}
