import { expect, test, type Page } from "@playwright/test";
import { pinLocaleAndTheme } from "./crash-sweep-helpers";
import { CLINIC_ZONE, clinicLocalInstant } from "./support/clinic-clock";
import { provisionOrg, type Fixtures } from "./support/db-fixtures";
import { apiToken, authed, axeClean, egPhone, uniq } from "./support/onboarding-helpers";

/**
 * Self-service kiosk on a PRIVATE stack (real API, real database, mock Health Passport): Arabic by default, large touch targets, keyboard, new patient and check-in flows,
 * the 60 second idle reset and the wipe after a result, the revoked session, and axe in Arabic and English, light and dark.
 */
let fx: Fixtures;
let staff = "";
let kioskUrl = "";
let sessionId = "";
const PHONE = egPhone();
const DOB = "1991-03-04";
// The booking is "12:00 today" in the CLINIC's zone (the API decides today there) and the browser shows times in the same zone, so the test does not depend on the host zone or the hour it runs (W203).
test.use({ timezoneId: CLINIC_ZONE });

test.beforeAll(async ({ playwright, baseURL }) => {
  fx = await provisionOrg({});
  const request = await playwright.request.newContext({ baseURL });
  staff = await apiToken(request, fx.org.admin);
  const created = await request.post("/api/v1/kiosk/sessions", { ...authed(staff), data: { clinicId: fx.org.clinicId } });
  expect(created.status()).toBe(201);
  const body = (await created.json()) as { url: string; id: string; token: string };
  kioskUrl = `/kiosk#${body.token}`;
  sessionId = body.id;
  // a returning patient with a booking today
  const patient = await fx.prisma.patient.create({ data: { tenantId: fx.org.tenantId, mrn: `KX-${uniq()}`, firstNameEn: "Hoda", lastNameEn: "Said", firstNameAr: "هدى", lastNameAr: "سعيد", gender: "F", phone: PHONE, dob: new Date(DOB), homeBranchId: fx.org.clinicId } });
  const doctor = await fx.prisma.user.findFirstOrThrow({ where: { tenantId: fx.org.tenantId, role: "PHYSICIAN" } });
  const noon = clinicLocalInstant(12, 0);
  await fx.prisma.appointment.create({ data: { tenantId: fx.org.tenantId, clinicId: fx.org.clinicId, patientId: patient.id, clinicianId: doctor.id, startsAt: noon, status: "SCHEDULED" } });
  await request.dispose();
});
test.afterAll(async () => { await fx?.cleanup(); });
// every browser test comes from one address: the per-address and per-identifier throttles (their own behaviour is covered by the API integration test) must not leak between tests
test.beforeEach(async () => { await fx.prisma.$executeRawUnsafe(`DELETE FROM "RateLimitBucket" WHERE "key" LIKE 'pid-kiosk:%'`); });

const open = async (page: Page, lang: "ar" | "en" = "ar", theme: "light" | "dark" = "light") => {
  await pinLocaleAndTheme(page, lang, theme);
  await page.goto(kioskUrl);
  await expect(page.getByTestId("kiosk-new")).toBeVisible({ timeout: 30_000 });
  if (lang === "en") await page.getByTestId("kiosk-lang").click();
};
// axe reads colours mid-transition (theme and language switches animate): settle first
const settle = (page: Page) => page.waitForTimeout(600);

test("Arabic by default, RTL, large touch targets, the secret leaves the address bar", async ({ page }) => {
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByTestId("kiosk-new")).toContainText("مريض جديد");
  expect(page.url()).not.toContain("kxk1_");
  expect(page.url().endsWith("/kiosk")).toBeTruthy();
  for (const id of ["kiosk-new", "kiosk-checkin", "kiosk-appointment", "kiosk-passport"]) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(64);
    expect(box.width).toBeGreaterThanOrEqual(160);
  }
  await page.getByTestId("kiosk-lang").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByTestId("kiosk-new")).toContainText("new patient");
});

test("keyboard only: tab to a big button, Enter opens the form, the heading takes focus, Enter submits", async ({ page }) => {
  await open(page, "en");
  await page.getByTestId("kiosk-new").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  await page.getByTestId("kiosk-submit").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("kiosk-error")).toBeVisible(); // empty form: a clear message, nothing sent
});

test("new patient: minimal fields + consent notice -> queue number; the request lands in reception's inbox as KIOSK; no patient is created", async ({ page, request }) => {
  await open(page, "en");
  const before = await fx.prisma.patient.count({ where: { tenantId: fx.org.tenantId } });
  await page.getByTestId("kiosk-new").click();
  await page.getByTestId("kiosk-name-ar").fill("نادية فؤاد");
  await page.getByTestId("kiosk-phone").fill(egPhone());
  await expect(page.getByTestId("kiosk-consent-notice")).toBeVisible();
  await page.getByTestId("kiosk-submit").click();
  await expect(page.getByTestId("kiosk-error")).toContainText(/privacy notice/i); // consent first
  await page.getByTestId("kiosk-consent").check();
  await page.getByTestId("kiosk-submit").click();
  await expect(page.getByTestId("kiosk-queue-number")).toBeVisible();
  const n = Number(await page.getByTestId("kiosk-queue-number").innerText());
  expect(n).toBeGreaterThanOrEqual(1);
  const ref = await page.getByTestId("kiosk-queue-ref").innerText();
  const row = await fx.prisma.registrationSubmission.findFirstOrThrow({ where: { tenantId: fx.org.tenantId, queueRef: ref } });
  expect(row.channel).toBe("KIOSK");
  expect(row.queueNumber).toBe(n);
  expect(await fx.prisma.patient.count({ where: { tenantId: fx.org.tenantId } })).toBe(before);
  // staff see it in the inbox and on the kiosk badge
  const pending = await request.get("/api/v1/kiosk/pending", authed(staff));
  expect((await pending.json()).pendingCount).toBeGreaterThanOrEqual(1);
  const inbox = await request.get("/api/v1/registration/submissions", authed(staff));
  expect((await inbox.json()).items.some((i: { queueRef: string }) => i.queueRef === ref)).toBeTruthy();
});

test("check-in: phone + date of birth that agree -> 'we found your booking' and a queue number; anything else -> the same 'please see reception' (no name ever shown)", async ({ page }) => {
  await open(page, "en");
  await page.getByTestId("kiosk-checkin").click();
  await page.getByTestId("kiosk-phone").fill(PHONE);
  await page.getByTestId("kiosk-dob").fill("1999-09-09");
  await page.getByTestId("kiosk-submit").click();
  await expect(page.getByTestId("kiosk-see-reception")).toBeVisible();
  const wrong = await page.getByTestId("kiosk-result").innerText();
  await page.getByTestId("kiosk-done").click();
  await page.getByTestId("kiosk-lang").click(); // every reset returns to Arabic for the next visitor
  // a number nobody has: the SAME screen
  await page.getByTestId("kiosk-checkin").click();
  await page.getByTestId("kiosk-phone").fill(egPhone());
  await page.getByTestId("kiosk-dob").fill(DOB);
  await page.getByTestId("kiosk-submit").click();
  await expect(page.getByTestId("kiosk-see-reception")).toBeVisible();
  expect(await page.getByTestId("kiosk-result").innerText()).toBe(wrong);
  await page.getByTestId("kiosk-done").click();
  await page.getByTestId("kiosk-lang").click();
  // one factor is refused before anything is sent
  await page.getByTestId("kiosk-checkin").click();
  await page.getByTestId("kiosk-phone").fill(PHONE);
  await page.getByTestId("kiosk-submit").click();
  await expect(page.getByTestId("kiosk-error")).toBeVisible();
  await page.getByTestId("kiosk-dob").fill(DOB);
  await page.getByTestId("kiosk-submit").click();
  await expect(page.getByTestId("kiosk-result")).toBeVisible();
  await expect(page.getByTestId("kiosk-queue-number")).toBeVisible();
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/Hoda|هدى|Said|سعيد/);
  expect(text).toContain("We found your booking");
});

test("appointment lookup shows today's time only after both factors agree", async ({ page }) => {
  await open(page, "en");
  await page.getByTestId("kiosk-appointment").click();
  await page.getByTestId("kiosk-phone").fill(PHONE);
  await page.getByTestId("kiosk-dob").fill(DOB);
  await page.getByTestId("kiosk-submit").click();
  await expect(page.getByTestId("kiosk-appointment-found")).toContainText(/12:00|١٢:٠٠|12:00 PM/);
  expect(await page.locator("body").innerText()).not.toMatch(/Hoda|Said/);
});

test("idle: after 60 s without a touch everything the visitor typed is gone from the DOM, state, localStorage and sessionStorage", async ({ page }) => {
  await page.clock.install();
  await open(page, "en");
  await page.getByTestId("kiosk-new").click();
  await page.getByTestId("kiosk-name-ar").fill("سر خاص جدا");
  await page.getByTestId("kiosk-phone").fill("01099887766");
  await expect(page.getByTestId("kiosk-phone")).toHaveValue("01099887766");
  await page.clock.fastForward(52_000);
  await expect(page.getByTestId("kiosk-idle-warning")).toBeVisible(); // the last seconds are announced
  await page.clock.fastForward(10_000);
  await expect(page.getByTestId("kiosk-new")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("01099887766");
  await expect(page.locator("input")).toHaveCount(0);
  const leaked = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.documentElement.outerHTML);
  expect(leaked).not.toContain("01099887766");
  expect(leaked).not.toContain("سر خاص جدا");
  const keys = await page.evaluate(() => Object.keys(sessionStorage));
  expect(keys.every((k) => k === "kiorly-kiosk-token")).toBeTruthy();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl"); // back to Arabic for the next visitor
});

test("a touch keeps the session alive; a finished flow wipes itself and the next visitor gets a fresh form", async ({ page }) => {
  await page.clock.install();
  await open(page, "en");
  await page.getByTestId("kiosk-new").click();
  await page.getByTestId("kiosk-phone").fill("01011112222");
  await page.clock.fastForward(50_000);
  await page.getByTestId("kiosk-phone").click(); // a touch
  await page.clock.fastForward(50_000);
  await expect(page.getByTestId("kiosk-phone")).toHaveValue("01011112222");
  await page.getByTestId("kiosk-home").click();
  await page.getByTestId("kiosk-new").click();
  await expect(page.getByTestId("kiosk-phone")).toHaveValue("");
  // complete a flow, then the result wipes itself without a touch
  await page.getByTestId("kiosk-name-ar").fill("اسم");
  await page.getByTestId("kiosk-phone").fill(egPhone());
  await page.getByTestId("kiosk-consent").check();
  await page.getByTestId("kiosk-submit").click();
  await expect(page.getByTestId("kiosk-queue-number")).toBeVisible();
  await page.clock.fastForward(21_000);
  await expect(page.getByTestId("kiosk-new")).toBeVisible();
  await expect(page.getByTestId("kiosk-queue-number")).toHaveCount(0);
});

test("the passport scan at the kiosk (mock): consent first, approval pending, then a queue number; no name is shown", async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as Record<string, unknown>).BarcodeDetector; });
  await open(page, "en");
  await page.getByTestId("kiosk-passport").click();
  await page.getByTestId("kiosk-passport-paste").fill(`kxhp1.mock.valid.b.${uniq()}`);
  await page.getByTestId("kiosk-passport-redeem").click();
  await expect(page.getByTestId("kiosk-error")).toBeVisible(); // consent is required first
  await page.getByTestId("kiosk-consent").check();
  await page.getByTestId("kiosk-passport-redeem").click();
  await expect(page.getByTestId("kiosk-passport-pending")).toBeVisible();
  await expect(page.getByTestId("kiosk-queue-number")).toBeVisible({ timeout: 15_000 });
  expect(await page.locator("body").innerText()).not.toMatch(/Karim|كريم/);
});

for (const lang of ["ar", "en"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`axe (WCAG 2 A/AA): kiosk home, a form and a result (${lang}, ${theme})`, async ({ page }) => {
      await open(page, lang, theme);
      await settle(page);
      await axeClean(page);
      await page.getByTestId("kiosk-checkin").click();
      await expect(page.getByTestId("kiosk-phone")).toBeVisible();
      await settle(page);
      await axeClean(page);
      await page.getByTestId("kiosk-phone").fill(egPhone());
      await page.getByTestId("kiosk-dob").fill(DOB);
      await page.getByTestId("kiosk-submit").click();
      await expect(page.getByTestId("kiosk-result")).toBeVisible();
      await settle(page);
      await axeClean(page);
    });
  }
}

test("a revoked kiosk session stops working at once", async ({ page, request }) => {
  const created = await request.post("/api/v1/kiosk/sessions", { ...authed(staff), data: { clinicId: fx.org.clinicId } });
  const { token, id } = (await created.json()) as { token: string; id: string };
  await page.goto(`/kiosk#${token}`);
  await expect(page.getByTestId("kiosk-new")).toBeVisible({ timeout: 30_000 });
  const rv = await request.post(`/api/v1/kiosk/sessions/${id}/revoke`, { ...authed(staff), data: {} });
  expect(rv.ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByTestId("kiosk-unavailable")).toBeVisible();
  void sessionId;
});

test("no token at all: the kiosk is not set up", async ({ page }) => {
  await page.goto("/kiosk");
  await expect(page.getByTestId("kiosk-unavailable")).toBeVisible();
});
