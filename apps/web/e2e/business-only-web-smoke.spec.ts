import { expect, test, type Page } from "@playwright/test";
import { showPasswordForm } from "./helpers";
import { pinLocaleAndTheme, watchPage } from "./crash-sweep-helpers";

/**
 * W484 D3 (Business without Marketplace): Clinic web with NO Marketplace. The stack the caller started has no Marketplace variable, no Marketplace host and nothing listening on the
 * loopback Kiorly port. For the owner of a demo organisation, every Kiorly-facing screen (front door, connect, growth, commissions, fees, listing profile) and the core staff screens must
 * (1) render without a console error, an uncaught exception or an API 5xx, (2) never call another origin than the web app itself, and (3) show the Kiorly screens in a degraded or
 * hidden state instead of a crash.
 * Run it with `npx playwright test -c playwright.business-only.config.ts` against a private stack (see the config header). Evidence label of a run: MEASURED only when the run happened.
 */
const OWNER = { email: "owner.na@demo.kiorly.test", password: "Demo@12345" };
/** Screens that mention Kiorly (Marketplace) data, plus the core staff screens that must keep working. */
const KIORLY_ROUTES = ["/kiorly", "/kiorly/connect", "/kiorly/growth", "/kiorly-commissions", "/clinics", "/admin", "/admin?section=organization"];
const CORE_ROUTES = ["/", "/patients", "/appointments", "/front-desk/board", "/encounters", "/revenue", "/reports", "/profile"];

async function signIn(page: Page) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await showPasswordForm(page);
  await page.locator("#email").fill(OWNER.email);
  await page.locator("#password").fill(OWNER.password);
  const post = page.waitForResponse((r) => r.url().includes("/api/v1/auth/login") && r.request().method() === "POST", { timeout: 120_000 });
  await page.getByRole("button", { name: /^(sign in|تسجيل الدخول)$/i }).click();
  expect((await post).status()).toBeLessThan(400);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 });
}

test.describe("Business-only web smoke (no Marketplace)", () => {
  test.setTimeout(240_000);
  test("Kiorly-facing and core screens render, degrade cleanly and call only the app's own origin", async ({ page, baseURL }) => {
    await pinLocaleAndTheme(page, "en", "light");
    const { findings, reset } = watchPage(page);
    const foreign = new Set<string>();
    const origin = new URL(baseURL ?? "http://127.0.0.1").origin;
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (u.protocol === "data:" || u.protocol === "blob:" || u.protocol === "about:") return;
      if (u.origin !== origin) foreign.add(u.origin);
    });
    await signIn(page);
    reset();
    const shown: Record<string, string> = {};
    for (const route of [...CORE_ROUTES, ...KIORLY_ROUTES]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      // the shell (header + main landmark) must be there: a crash would leave an error boundary or a blank page
      await expect(page.locator("main, [role=main]").first(), `${route} renders a main landmark`).toBeVisible({ timeout: 60_000 });
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
      const text = (await page.locator("main, [role=main]").first().innerText()).replace(/\s+/g, " ").trim();
      expect(text.length, `${route} is not blank`).toBeGreaterThan(10);
      expect(text, `${route} shows no crash screen`).not.toMatch(/something went wrong|unexpected error|application error|cannot read properties/i);
      shown[route] = text.slice(0, 120);
    }
    // the Kiorly front door answers a state (NOT_CONNECTED or a refusal), never a spinner forever
    await page.goto("/kiorly", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("kiorly-state")).toBeVisible({ timeout: 60_000 });
    expect(findings, JSON.stringify(findings, null, 1)).toEqual([]);
    expect([...foreign], "no call left the app's own origin (no Marketplace host)").toEqual([]);
    test.info().annotations.push({ type: "screens", description: JSON.stringify(shown) });
  });
});
