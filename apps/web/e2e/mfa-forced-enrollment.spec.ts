import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { login } from "./helpers";

/**
 * Forced privileged-MFA enrollment, end to end, on a PRIVATE local DB with the demo-seed group admin
 * (synthetic; never a real or live account). Needs the API started with PRIVILEGED_MFA_ENFORCE=on and
 * E2E_MFA_DB_URL pointing at the same private DB (used only to age the grace window / reset state).
 */
const DB = process.env.E2E_MFA_DB_URL;
const EMAIL = "admin@kiorly.com";
test.skip(!DB, "E2E_MFA_DB_URL not set (private DB required)");
test.describe.configure({ mode: "serial" });

function sql(statement: string): void {
  execFileSync("psql", [DB!, "-v", "ON_ERROR_STOP=1", "-c", statement], { stdio: "pipe" });
}

function b32decode(s: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of s.replace(/[\s=]/g, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totp(secret: string, atMs = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(atMs / 30_000)));
  const h = createHmac("sha1", b32decode(secret)).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  const code = ((h[o]! & 0x7f) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return String(code % 1_000_000).padStart(6, "0");
}

function resetPastGrace(): void {
  sql(`UPDATE "User" SET "mfaEnabled"=false, "mfaTotpSecret"=NULL, "mfaRecoveryHashes"=NULL, "mfaGraceStartedAt"=now() - interval '10 days' WHERE email='${EMAIL}'`);
}

test.afterAll(() => {
  if (DB) sql(`UPDATE "User" SET "mfaEnabled"=false, "mfaTotpSecret"=NULL, "mfaRecoveryHashes"=NULL, "mfaGraceStartedAt"=NULL WHERE email='${EMAIL}'`);
});

test("expired grace routes to the enrollment page, enrolls, shows recovery codes once, returns to the app", async ({ page }) => {
  resetPastGrace();
  await login(page, EMAIL);
  await expect(page).toHaveURL(/\/mfa-setup$/, { timeout: 60_000 });
  await expect(page.getByTestId("mfa-enrollment-page")).toBeVisible();
  // Still signed in (a 401 MFA_SETUP_REQUIRED must not sign the user out): session token is kept.
  expect(await page.evaluate(() => localStorage.getItem("cms-auth"))).toContain("accessToken");
  await expect(page.getByRole("img", { name: /qr/i })).toBeVisible();
  const secretText = (await page.getByTestId("mfa-enroll-secret").innerText()).replace(/\s/g, "");
  expect(secretText).toMatch(/^[A-Z2-7]{32}$/);
  await expect(page.getByTestId("mfa-enroll-signout")).toBeVisible();
  await expect(page.getByTestId("mfa-enroll-later")).toHaveCount(0); // forced: no skip

  // The rest of the app stays unreachable while enrollment is pending.
  await page.goto("/patients");
  await expect(page).toHaveURL(/\/mfa-setup$/);

  // Wrong code: error, still on the page, still enforced.
  await page.getByTestId("mfa-enroll-code").fill("000000");
  await page.getByTestId("mfa-enroll-confirm").click();
  await expect(page.getByTestId("mfa-enroll-error")).toBeVisible();
  await expect(page).toHaveURL(/\/mfa-setup$/);

  // Right code.
  const secret = (await page.getByTestId("mfa-enroll-secret").innerText()).replace(/\s/g, "");
  await page.getByTestId("mfa-enroll-code").fill(totp(secret));
  await page.getByTestId("mfa-enroll-confirm").click();
  await expect(page.getByTestId("mfa-enroll-recovery-codes").locator("li")).toHaveCount(8);
  await expect(page.getByTestId("mfa-enroll-continue")).toBeDisabled();
  await page.getByTestId("mfa-enroll-saved").check();
  await page.getByTestId("mfa-enroll-continue").click();
  await expect(page).not.toHaveURL(/\/mfa-setup/);

  await page.goto("/patients");
  await expect(page).toHaveURL(/\/patients/);
  await expect(page.getByTestId("mfa-enrollment-page")).toHaveCount(0);
});

test("mobile: enrollment page fits a 375px screen without horizontal scroll", async ({ page }) => {
  resetPastGrace();
  await page.setViewportSize({ width: 375, height: 812 });
  await login(page, EMAIL);
  await expect(page).toHaveURL(/\/mfa-setup$/, { timeout: 60_000 });
  await expect(page.getByTestId("mfa-enroll-code")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("during grace the banner links to the page and 'later' returns to the app", async ({ page }) => {
  sql(`UPDATE "User" SET "mfaEnabled"=false, "mfaTotpSecret"=NULL, "mfaRecoveryHashes"=NULL, "mfaGraceStartedAt"=now() - interval '2 days' WHERE email='${EMAIL}'`);
  await login(page, EMAIL);
  const banner = page.getByTestId("privileged-mfa-banner");
  await expect(banner).toBeVisible({ timeout: 60_000 });
  await banner.getByRole("link").click();
  await expect(page).toHaveURL(/\/mfa-setup$/);
  await expect(page.getByTestId("mfa-enroll-countdown")).toContainText(/\d/);
  await page.getByTestId("mfa-enroll-later").click();
  await expect(page).not.toHaveURL(/\/mfa-setup/);
});
