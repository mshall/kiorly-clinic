import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test.describe("KX-08 Kiorly ratings card", () => {
  test("owner sees the ratings card in the Kiorly tab", async ({ page }) => {
    await login(page, "admin@kiorly.com");
    await page.goto("/kiorly");
    const card = page.getByTestId("kiorly-ratings-card");
    await expect(card).toBeVisible({ timeout: 60_000 });
    await expect(card).toContainText(/ratings & reviews/i);
    await expect(card).toContainText(/completed a visit/i);
  });
});
