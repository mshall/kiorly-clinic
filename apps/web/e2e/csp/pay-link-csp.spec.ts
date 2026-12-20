import { expect, test, type Page } from "@playwright/test";

/** Kiorly Pay threat 5 on the public pay-link page: scripts only from this origin, the boot script by hash, injected scripts and handlers blocked, unsafe checkout links never shown. */
const link = (checkoutUrl: string | null) => ({ status: "ACTIVE", amount: 450, currency: "EGP", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), reference: "INV-1001", clinicNameEn: "Synthetic Clinic", clinicNameAr: null, channels: [], checkoutUrl });

async function open(page: Page, checkoutUrl: string | null) {
  const violations: string[] = []; const scripts: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) violations.push(m.text()); });
  page.on("request", (r) => { if (r.resourceType() === "script") scripts.push(new URL(r.url()).origin); });
  await page.route("**/api/**", (r) => r.fulfill({ status: 404, json: {} }));
  await page.route("**/api/v1/public/pay/l/**", (r) => r.fulfill({ json: link(checkoutUrl) }));
  await page.goto("/pay/l/tok_synthetic");
  await expect(page.getByTestId("pay-link-amount")).toBeVisible();
  return { violations, scripts };
}

test("the pay-link page runs with zero policy violations and loads scripts from this origin only", async ({ page, baseURL }) => {
  const { violations, scripts } = await open(page, "https://pay.kiorly.example/checkout/abc");
  expect(violations).toEqual([]);
  expect([...new Set(scripts)]).toEqual([new URL(baseURL!).origin]);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp).toMatch(/script-src 'self' 'sha256-/); expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  await expect(page.getByRole("link", { name: /pay/i }).first()).toHaveAttribute("href", "https://pay.kiorly.example/checkout/abc");
});

test("an injected script from another origin, an unhashed inline script and an inline handler are blocked", async ({ page }) => {
  await open(page, null);
  const ran = await page.evaluate(async () => {
    (window as unknown as { kx: string[] }).kx = [];
    const ext = document.createElement("script"); ext.src = "https://cdn.evil.example/x.js"; document.head.append(ext);
    const inl = document.createElement("script"); inl.textContent = "window.kx.push('inline')"; document.head.append(inl);
    const div = document.createElement("div"); div.setAttribute("onclick", "window.kx.push('handler')"); document.body.append(div); div.click();
    await new Promise((r) => setTimeout(r, 300));
    return (window as unknown as { kx: string[] }).kx;
  });
  expect(ran).toEqual([]);
});

test("a javascript: or plain-http checkout link is never shown to the payer", async ({ page }) => {
  for (const bad of ["javascript:alert(1)", "http://pay.kiorly.example/c"]) {
    await open(page, bad);
    await expect(page.locator(`a[href="${bad}"]`)).toHaveCount(0);
  }
});
