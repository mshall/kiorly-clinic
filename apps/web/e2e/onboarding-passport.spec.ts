import { expect, test, type Page } from "@playwright/test";
import { pinLocaleAndTheme } from "./crash-sweep-helpers";
import { login } from "./helpers";
import { provisionOrg, type Fixtures } from "./support/db-fixtures";
import { axeClean, uniq } from "./support/onboarding-helpers";

/**
 * Provider-side Kiorly Health Passport scan (mock mode: no Kiorly needed) on a PRIVATE stack: pending approval with a countdown, the released fields and match candidates,
 * confirm = create or link (never automatic), partial grants, refusals, the camera path with a fake BarcodeDetector, the paste fallback, and axe in both languages.
 */
let fx: Fixtures;
test.beforeAll(async () => { fx = await provisionOrg({}); });
test.afterAll(async () => { await fx?.cleanup(); });
test.beforeEach(async () => { await fx.prisma.$executeRawUnsafe(`DELETE FROM "RateLimitBucket" WHERE "key" LIKE 'pid-passport%'`); });

const patientsCount = () => fx.prisma.patient.count({ where: { tenantId: fx.org.tenantId } });

async function openScan(page: Page, lang: "en" | "ar" = "en") {
  await pinLocaleAndTheme(page, lang, "light");
  await login(page, fx.org.admin);
  await page.goto("/patients");
  await page.getByTestId("passport-scan-open").click();
  await expect(page.getByTestId("passport-scan-dialog")).toBeVisible();
}
const paste = async (page: Page, token: string) => {
  await page.getByTestId("passport-paste").fill(token);
  await page.getByTestId("passport-redeem").click();
};

test("valid code: pending approval with a countdown, then the released fields; NOTHING is created or linked until staff choose", async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as Record<string, unknown>).BarcodeDetector; });
  await openScan(page);
  await expect(page.getByTestId("passport-no-camera")).toBeVisible(); // no BarcodeDetector: the paste fallback is the only path
  const before = await patientsCount();
  await paste(page, `kxhp1.mock.valid.b.${uniq()}`);
  await expect(page.getByTestId("passport-pending")).toBeVisible();
  await expect(page.getByTestId("passport-countdown")).toContainText(/\d+ s left/);
  await expect(page.getByTestId("passport-released")).toBeVisible({ timeout: 20_000 });
  for (const f of ["name", "dob", "sex", "phone", "nationalIdLast4"]) await expect(page.getByTestId(`passport-field-${f}`)).toHaveAttribute("data-granted", "true");
  await expect(page.getByTestId("passport-field-name")).toContainText("Karim Adel Mourad");
  await expect(page.getByTestId("passport-field-nationalIdLast4")).toContainText("1122");
  await expect(page.getByTestId("passport-no-candidates")).toBeVisible();
  expect(await patientsCount()).toBe(before);
  expect(await fx.prisma.patientExternalRef.count({ where: { tenantId: fx.org.tenantId } })).toBe(0);
  // staff confirm: the normal create path (MRN generated) and the reference is stored
  await page.getByTestId("passport-create").click();
  await expect.poll(patientsCount, { timeout: 15_000 }).toBe(before + 1);
  const created = await fx.prisma.patient.findFirstOrThrow({ where: { tenantId: fx.org.tenantId, firstNameEn: "Karim" }, include: { externalRefs: true } });
  expect(created.mrn).toMatch(/^MRN-\d+$/);
  expect(created.externalRefs).toHaveLength(1);
  expect(created.externalRefs[0]!.system).toBe("kiorly-passport");
});

test("an existing similar patient is only a candidate: linking is the staff's own click and changes nothing on the patient", async ({ page }) => {
  const mona = await fx.prisma.patient.create({ data: { tenantId: fx.org.tenantId, mrn: `PP-${uniq()}`, firstNameEn: "Mona", lastNameEn: "Hassan Ali", firstNameAr: "منى", lastNameAr: "حسن علي", gender: "F", phone: "+201000000111", dob: new Date("1990-05-17"), homeBranchId: fx.org.clinicId } });
  await openScan(page);
  await paste(page, `kxhp1.mock.granted.a.${uniq()}`); // an active grant: released at once
  await expect(page.getByTestId("passport-released")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("passport-candidate")).toHaveCount(1);
  await expect(page.getByTestId("passport-candidate")).not.toHaveAttribute("data-outcome", "VERIFIED_EXISTING"); // name, date of birth and phone never verify
  expect(await fx.prisma.patientExternalRef.count({ where: { patientId: mona.id } })).toBe(0);
  await page.getByTestId("passport-link").click();
  await expect.poll(() => fx.prisma.patientExternalRef.count({ where: { patientId: mona.id } }), { timeout: 15_000 }).toBe(1);
  const after = await fx.prisma.patient.findUniqueOrThrow({ where: { id: mona.id } });
  expect(after.phone).toBe("+201000000111");
  expect(after.updatedAt.getTime()).toBe(mona.updatedAt.getTime());
  // scanning the same person again: the chart is recognised through the stored reference, and a second create is not offered
  await page.reload();
  await page.getByTestId("passport-scan-open").click();
  await paste(page, `kxhp1.mock.granted.a.${uniq()}`);
  await expect(page.getByTestId("passport-ref-linked")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("passport-candidate")).toHaveAttribute("data-outcome", "VERIFIED_EXISTING");
  await expect(page.getByTestId("passport-create")).toHaveCount(0);
});

test("partial grant: only the shared fields are filled, the rest says 'not shared', and staff complete what is missing before the normal create runs", async ({ page }) => {
  await openScan(page);
  await paste(page, `kxhp1.mock.partial.c.${uniq()}`);
  await expect(page.getByTestId("passport-released")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("passport-field-phone")).toHaveAttribute("data-granted", "false");
  await expect(page.getByTestId("passport-field-phone")).toContainText("Not shared");
  await expect(page.getByTestId("passport-field-name")).toContainText("Layla");
  const before = await patientsCount();
  await page.getByTestId("passport-create").click();
  await expect(page.getByTestId("passport-error")).toContainText(/did not share|needed/i);
  expect(await patientsCount()).toBe(before);
  await page.getByTestId("pp-phone").fill("+201000000333");
  await page.getByTestId("pp-gender").selectOption("F");
  await page.getByTestId("passport-create").click();
  await expect.poll(patientsCount, { timeout: 15_000 }).toBe(before + 1);
});

test("expired, replayed and unknown codes are refused with their own message and nothing is kept", async ({ page }) => {
  await openScan(page);
  const scansBefore = await fx.prisma.passportScan.count({ where: { tenantId: fx.org.tenantId } });
  await paste(page, `kxhp1.mock.expired.a.${uniq()}`);
  await expect(page.getByTestId("passport-error")).toContainText(/expired/i);
  await paste(page, `kxhp1.mock.replayed.a.${uniq()}`);
  await expect(page.getByTestId("passport-error")).toContainText(/already used/i);
  await paste(page, `kxhp1.mock.wrongscope.a.${uniq()}`);
  await expect(page.getByTestId("passport-error")).toContainText(/different provider/i);
  await paste(page, "https://example.com/not-a-passport");
  await expect(page.getByTestId("passport-error")).toContainText(/not a Health Passport/i);
  expect(await fx.prisma.passportScan.count({ where: { tenantId: fx.org.tenantId } })).toBe(scansBefore);
});

test("a declined approval ends the scan", async ({ page }) => {
  await openScan(page);
  await paste(page, `kxhp1.mock.denied.a.${uniq()}`);
  await expect(page.getByTestId("passport-ended")).toContainText(/declined/i, { timeout: 20_000 });
});

test("camera path: a (fake) BarcodeDetector reads the QR and redeems it; the camera stops", async ({ page }) => {
  const token = `kxhp1.mock.granted.b.${uniq()}`;
  await page.addInitScript((tk) => {
    (window as unknown as Record<string, unknown>).BarcodeDetector = class { async detect() { return [{ rawValue: tk }]; } };
    const canvas = document.createElement("canvas"); canvas.width = 64; canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    setInterval(() => { ctx.fillStyle = `hsl(${Date.now() % 360},50%,50%)`; ctx.fillRect(0, 0, 64, 64); }, 50);
    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(15);
  }, token);
  await openScan(page);
  await page.getByTestId("passport-camera").click();
  await expect(page.getByTestId("passport-released")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("passport-field-name")).toContainText("Karim");
});

test("the register wizard offers the scan too", async ({ page }) => {
  await pinLocaleAndTheme(page, "en", "light");
  await login(page, fx.org.admin);
  await page.goto("/patients");
  await page.getByRole("button", { name: /register patient/i }).first().click();
  await page.getByTestId("wizard-passport-scan").click();
  await expect(page.getByTestId("passport-scan-dialog")).toBeVisible();
});

for (const lang of ["en", "ar"] as const) {
  test(`axe (WCAG 2 A/AA): the scan dialog, empty and released (${lang})`, async ({ page }) => {
    await page.addInitScript(() => { delete (window as unknown as Record<string, unknown>).BarcodeDetector; });
    await openScan(page, lang);
    await axeClean(page, '[data-testid="passport-scan-dialog"]');
    await paste(page, `kxhp1.mock.granted.b.${uniq()}`);
    await expect(page.getByTestId("passport-released")).toBeVisible({ timeout: 20_000 });
    await axeClean(page, '[data-testid="passport-scan-dialog"]');
  });
}
