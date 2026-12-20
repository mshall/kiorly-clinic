import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createPrismaClient } from "../../api/src/prisma/create-prisma-client";
import { pinLocaleAndTheme } from "./crash-sweep-helpers";
import { login } from "./helpers";
import { assertPrivateDatabase } from "./support/db-fixtures";

/**
 * Patient onboarding phase 1B against a PRIVATE stack (see playwright.onboarding.config.ts): registration invites in mock mode (the message lands in the dev inbox),
 * the onboarding analytics page (axe in Arabic and English, light and dark) and the import wizard's column mapping step. Uses the demo seed of the private database.
 */
const ADMIN = "admin@drahmedshall.com";
const prisma = createPrismaClient();
let tenantId = "";
let clinicId = "";

const axe = async (page: Page, scope?: string) => {
  const b = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]);
  const r = await (scope ? b.include(scope) : b).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
};

test.beforeAll(async () => {
  assertPrivateDatabase();
  const u = await prisma.user.findFirstOrThrow({ where: { email: ADMIN }, select: { tenantId: true } });
  tenantId = u.tenantId!;
  const c = await prisma.clinic.findFirstOrThrow({ where: { tenantId }, orderBy: { createdAt: "asc" }, select: { id: true } });
  clinicId = c.id;
  await prisma.onboardingEvent.deleteMany({ where: { tenantId } });
  const base = { tenantId, clinicId };
  await prisma.onboardingEvent.createMany({
    data: [
      { ...base, channel: "MANUAL", stage: "STARTED", count: 12 }, { ...base, channel: "MANUAL", stage: "COMPLETED", durationMs: 70_000, matchOutcome: "NO_MATCH", corrected: false, count: 9 },
      { ...base, channel: "MANUAL", stage: "COMPLETED", durationMs: 150_000, matchOutcome: "POSSIBLE_MATCH", duplicateConfirmed: true, created: false, count: 2 },
      { ...base, channel: "ID_SCAN", stage: "STARTED", count: 5 }, { ...base, channel: "ID_SCAN", stage: "COMPLETED", durationMs: 40_000, corrected: true, count: 4 },
      { ...base, channel: "QR", stage: "STARTED", count: 8 }, { ...base, channel: "QR", stage: "COMPLETED", created: false, count: 6 }, { ...base, channel: "QR", stage: "ABANDONED", count: 2 },
      { ...base, channel: "IMPORT", stage: "COMPLETED", count: 120, origin: "STANDALONE" }, { ...base, channel: "IMPORT", stage: "FAILED", count: 4, created: false },
      { ...base, channel: "MARKETPLACE", stage: "COMPLETED", origin: "KIORLY", matchOutcome: "NO_MATCH", count: 7 },
    ],
  });
});
test.afterAll(async () => { await prisma.$disconnect(); });

test("send a registration link from the register wizard in mock mode: queued, then in the dev inbox with only the clinic name and the link", async ({ page }) => {
  await pinLocaleAndTheme(page, "en", "light");
  await login(page, ADMIN);
  await page.goto("/patients");
  await page.getByRole("button", { name: /register patient|تسجيل مريض/i }).first().click();
  await page.getByTestId("wizard-send-registration-link").click();
  const dialog = page.getByTestId("send-registration-link-dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("invite-phone").fill(`0100${String(Date.now()).slice(-7)}`);
  await dialog.getByTestId("invite-channel").selectOption("SMS");
  await axe(page, '[data-testid="send-registration-link-dialog"]');
  const created = page.waitForResponse((r) => r.url().includes("/patients/registration/invites") && r.request().method() === "POST");
  await dialog.getByTestId("invite-send").click();
  const res = await created;
  expect(res.status()).toBe(201);
  const inviteId = ((await res.json()) as { id: string }).id;
  await expect(dialog.getByTestId("invite-row").first()).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByTestId("invite-row").first()).toHaveAttribute("data-status", /QUEUED|SENT|DELIVERED/);
  const inv = await prisma.registrationInvite.findUniqueOrThrow({ where: { id: inviteId } });
  expect(inv.contactMasked).toMatch(/\*/);
  // the outbound worker runs every 15 s: the mock provider puts the message in the dev inbox
  await expect.poll(async () => prisma.devInboxMessage.count({ where: { relatedId: inv.outboundMessageId! } }), { timeout: 45_000 }).toBeGreaterThan(0);
  const mail = await prisma.devInboxMessage.findFirstOrThrow({ where: { relatedId: inv.outboundMessageId! } });
  expect(mail.channel).toBe("SMS");
  expect(mail.bodyText).toMatch(/\/register\/kxrg1\./);
  expect(mail.bodyText.replace(/https?:\/\/\S+/, "")).not.toMatch(/passport|national|diagnos|\d{6,}/i);
  // the link opens the existing public registration page
  const token = /register\/(kxrg1\.[A-Za-z0-9_.-]+)/.exec(mail.bodyText)![1]!;
  const pub = await page.context().newPage();
  await pub.goto(`/register/${token}`);
  await expect(pub.getByRole("heading").first()).toBeVisible({ timeout: 20_000 });
  await pub.close();
});

test("the appointment page and the patient page carry the send action", async ({ page }) => {
  await pinLocaleAndTheme(page, "ar", "light");
  await login(page, ADMIN);
  const appt = await prisma.appointment.findFirst({ where: { tenantId }, orderBy: { startsAt: "desc" }, select: { id: true, patientId: true } });
  test.skip(!appt, "the demo seed has no appointment");
  await page.goto(`/appointments/${appt!.id}`);
  await expect(page.getByTestId("appointment-send-registration-link")).toBeVisible({ timeout: 30_000 });
  await page.goto(`/patients/${appt!.patientId}`);
  await expect(page.getByTestId("patient-send-registration-link")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("patient-send-registration-link").click();
  await expect(page.getByTestId("send-registration-link-dialog")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await axe(page, '[data-testid="send-registration-link-dialog"]');
});

for (const lang of ["en", "ar"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`onboarding analytics (${lang}, ${theme}): KPIs, charts, table, no raw keys, no horizontal scroll, axe clean`, async ({ page }) => {
      await pinLocaleAndTheme(page, lang, theme);
      await login(page, ADMIN);
      await page.goto("/patients/onboarding-analytics");
      const root = page.getByTestId("onboarding-analytics-page");
      await expect(root).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId("kpi-registrations")).toContainText(/\d/, { timeout: 20_000 });
      await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
      await expect(page.getByTestId("chart-channel")).toBeVisible();
      await expect(page.getByTestId("analytics-table").locator("tbody tr")).not.toHaveCount(0);
      // the numbers are the ones seeded: 9 manual + 4 scan + 120 import + 7 kiorly new charts
      await expect(page.getByTestId("kpi-registrations")).toContainText("140");
      const text = await root.innerText();
      expect(text).not.toMatch(/onb\.[a-zA-Z.]+/);
      if (lang === "ar") expect(text).toMatch(/[؀-ۿ]/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      await axe(page);
      if (theme === "light") await page.screenshot({ path: `e2e/screenshots/onboarding-analytics-${lang}.png`, fullPage: true });
    });
  }
}

for (const lang of ["en", "ar"] as const) {
  test(`import wizard mapping step (${lang}): Arabic headers are recognised, the dry run classifies rows, axe clean`, async ({ page }) => {
    await pinLocaleAndTheme(page, lang, "light");
    await login(page, ADMIN);
    await page.goto("/onboarding/import");
    const csv = `الاسم,رقم الموبايل,الرقم القومي,تاريخ الميلاد,النوع,ملاحظات\nنور علي,0115550${lang === "ar" ? "2" : "1"}001,,1995-05-05,أنثى,x\nYoussef Adel,0115550${lang === "ar" ? "2" : "1"}002,,,male,y\n`;
    await page.getByTestId("import-file").setInputFiles({ name: "arabic.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });
    const step = page.getByTestId("mapping-step");
    await expect(step).toBeVisible({ timeout: 20_000 });
    await expect(step.getByTestId("mapping-row")).toHaveCount(6);
    // name and mobile were suggested without any click
    await expect(step.getByRole("combobox").nth(0)).toHaveValue("name");
    await expect(step.getByRole("combobox").nth(1)).toHaveValue("mobile");
    await expect(step.getByRole("combobox").nth(5)).toHaveValue("");
    expect(await step.innerText()).not.toMatch(/onb\.[a-zA-Z.]+/);
    await axe(page, '[data-testid="mapping-step"]');
    await page.getByRole("button", { name: /check file|افحص الملف/i }).click();
    await expect(page.getByTestId("import-plan")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("plan-CREATE")).toHaveText("2");
    await axe(page);
    await page.screenshot({ path: `e2e/screenshots/import-mapping-${lang}.png`, fullPage: true });
  });
}
