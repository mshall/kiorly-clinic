import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test.describe("KX-06 Kiorly cancellation policy", () => {
  test("owner sets a clinic policy override and resets it to the market default", async ({ page }) => {
    await login(page, "admin@kiorly.com");
    await page.goto("/kiorly");
    const card = page.getByTestId("kiorly-policy-card");
    await expect(card).toBeVisible({ timeout: 60_000 });

    const cancelHours = card.locator("#kiorly-policy-patientCancelMinHours");
    await cancelHours.fill("6");
    await card.getByRole("button", { name: /^save$|^حفظ$/i }).click();
    await expect(page.getByText(/cancellation policy saved|تم حفظ سياسة الإلغاء/i)).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("kiorly-policy-card").locator("#kiorly-policy-patientCancelMinHours")).toHaveValue("6");

    await page.getByTestId("kiorly-policy-card").getByRole("button", { name: /use market default/i }).click();
    await expect(page.getByTestId("kiorly-policy-card").getByRole("button", { name: /use market default/i })).toBeHidden();
  });
});
