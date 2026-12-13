import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pinLocaleAndTheme } from "./crash-sweep-helpers";
import { login } from "./helpers";
import { provisionOrg, type Fixtures } from "./support/db-fixtures";

/**
 * Growth & Marketing end to end on REAL data: nothing is mocked. The spec creates its own organisation in the private database the stack runs on (support/db-fixtures.ts:
 * a clinic, a bookable visit type, a charge, a Kiorly rate with wording and counsel status, a payout), adds a live doctor with weekly hours, drives the Growth page as the owner and checks every
 * number and text against what the API itself answers. Needs DATABASE_URL of that private database (test_*), and the stack on GROWTH_BASE_URL.
 *   DATABASE_URL=postgresql://…/test_grw_clinic GROWTH_BASE_URL=http://127.0.0.1:5481 npx playwright test -c playwright.growth.config.ts growth-real
 */
let fx: Fixtures;
let doctorId = "";
test.beforeAll(async () => {
  fx = await provisionOrg({ commission: true, bookableVisitType: true, com3: "set" });
  const { prisma, org } = fx;
  const doc = await prisma.user.findFirstOrThrow({ where: { tenantId: org.tenantId, role: "PHYSICIAN" } });
  doctorId = doc.id;
  await prisma.clinicianVerification.create({ data: { userId: doc.id, tenantId: org.tenantId, status: "VERIFIED", specialty: "GENERAL_MEDICINE", verifiedSpecialty: "GENERAL_MEDICINE", syndicateNumber: "SYND-GRW", documentKeys: [] } });
  const week = { version: 1, timezone: "Africa/Cairo", days: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, slots: [{ start: "08:00", end: "22:00" }] })) };
  await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: org.tenantId, clinicId: org.clinicId, clinicianId: doc.id, weekJson: week } });
  await prisma.marketplaceListing.create({ data: { tenantId: org.tenantId, clinicId: org.clinicId, clinicianId: doc.id, status: "LIVE", profileJson: { displayNameEn: "Dr Real Data", displayNameAr: "د. بيانات حقيقية", titleEn: "Consultant", titleAr: "استشاري", specialty: "GENERAL_MEDICINE", languages: ["ar", "en"], yearsExperience: 12 } } });
});
test.afterAll(async () => { await fx?.cleanup(); });

const token = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("cms-auth") ?? "{}") as { state?: { accessToken?: string } }).state?.accessToken ?? "");
const api = async (page: Page, path: string, init?: { method?: string; data?: unknown }) => {
  const res = await page.request.fetch(`/api/v1${path}`, { method: init?.method ?? "GET", data: init?.data, headers: { authorization: `Bearer ${await token(page)}` } });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: res.status(), body: (await res.json().catch(() => null)) as any };
};
const open = async (page: Page, tab = "links") => { await page.goto(`/kiorex/growth?tab=${tab}`); await expect(page.getByTestId("growth-page")).toBeVisible({ timeout: 60_000 }); };
const axe = async (page: Page, scope: string) => {
  const r = await new AxeBuilder({ page }).include(scope).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
};

test.describe.configure({ mode: "serial" });
test.describe("Growth on real data (private stack)", () => {
  test("summary tiles, public profile card and next steps are the API's own data; no dismiss, no Open public page", async ({ page }) => {
    await page.goto("/login");
    await login(page, fx.org.admin);
    await open(page);
    const cid = fx.org.clinicId;
    const perf = (await api(page, `/growth/performance?clinicId=${cid}&days=30`)).body;
    await expect(page.getByTestId("growth-stat-visits")).toContainText(String(perf.links.visits));
    await expect(page.getByTestId("growth-stat-kiorex")).toContainText(String(perf.marketplaceOriginated.bookings));
    const prev = (await api(page, `/growth/profile-preview?clinicId=${cid}`)).body;
    expect(prev.page).not.toBeNull();
    const card = page.getByTestId("profile-preview");
    await expect(card.getByTestId("profile-name")).toHaveText("Fixture clinic");
    await expect(card.getByTestId("profile-ready")).toHaveAttribute("data-ready", String(prev.ready));
    expect(prev.ready).toBe(true);
    await expect(card.getByTestId("profile-link")).toHaveText(prev.pageUrl);
    await expect(card.getByTestId(`profile-doctor-${doctorId}`)).toContainText("Dr Real Data");
    await expect(card.getByTestId("profile-price-range")).toContainText("300.00");
    await expect(card.getByTestId("profile-services")).toContainText("Visit");
    await expect(card.getByTestId("profile-languages")).toContainText("English");
    await expect(card.getByTestId("profile-meter")).toHaveAttribute("aria-valuenow", String(prev.completeness.percent));
    await expect(card.getByRole("link", { name: /open public page/i })).toHaveCount(0);
    // next steps: exactly what the rules return, each with an Open link, nothing that hides a step
    const recs = (await api(page, `/growth/recommendations?clinicId=${cid}`)).body;
    const list = page.getByTestId("recommendations");
    await expect(list.locator("li")).toHaveCount(recs.items.length);
    for (const r of recs.items) await expect(list.getByTestId(`rec-open-${r.id}`)).toBeVisible();
    await expect(list.getByRole("button", { name: /dismiss|snooze|hide|done/i })).toHaveCount(0);
    expect((await api(page, `/growth/recommendations/${recs.items[0]?.id ?? "CREATE_FIRST_LINK"}/state`, { method: "POST", data: { clinicId: cid, status: "DISMISSED" } })).status).toBe(404);
    await axe(page, "[data-testid=profile-preview]");
  });

  test("links, QR and the widget on real data", async ({ page }) => {
    await page.goto("/login");
    await login(page, fx.org.admin);
    await open(page, "links");
    const created = await api(page, "/growth/links", { method: "POST", data: { clinicId: fx.org.clinicId, ownerScope: "CLINIC", channelKind: "WEB_LINK", label: "Real link" } });
    expect(created.status).toBe(201);
    await page.reload();
    await expect(page.getByTestId("link-row").filter({ hasText: "Real link" })).toBeVisible();
    const qr = await api(page, `/growth/links/${created.body.id}/qr.svg`);
    expect(qr.status).toBe(200);
    const put = await api(page, "/growth/widget", { method: "PUT", data: { clinicId: fx.org.clinicId, enabled: true, allowedOrigins: ["https://clinic.example.org"], theme: "light", locale: "en", settings: {} } });
    expect([200, 201]).toContain(put.status);
    await open(page, "widget");
    await expect(page.getByTestId("widget-section")).toContainText("https://clinic.example.org");
  });

  test("share: a real card is rendered from an approved template with the provider link; free times: real slots make a real slot card", async ({ page }) => {
    await page.goto("/login");
    await login(page, fx.org.admin);
    await open(page, "share");
    await page.getByTestId("template-booking-open").click();
    await page.getByTestId("share-render").click();
    await expect(page.getByTestId("share-result")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("share-caption")).toHaveValue(/\/b\/|\/q\//);
    await expect(page.getByTestId("share-image")).toBeVisible();
    await axe(page, "[data-testid=social-templates]");
    await open(page, "slots");
    const options = page.getByTestId("slot-option");
    await expect(options.first()).toBeVisible({ timeout: 30_000 });
    expect(await options.count()).toBeGreaterThan(0);
    await options.nth(0).check();
    await page.getByTestId("slots-create").click();
    await expect(page.getByTestId("slots-result")).toContainText("slot=", { timeout: 30_000 });
    await axe(page, "[data-testid=shareable-slots]");
  });

  test("verified profile: a request is sent and listed; refer a company: a referral is saved and listed", async ({ page }) => {
    await page.goto("/login");
    await login(page, fx.org.admin);
    await open(page, "verification");
    await expect(page.getByTestId("verification-badge")).toHaveAttribute("data-badge", "VERIFIED");
    await page.getByTestId("vr-value").fill("EG-LIC-2027-001");
    await page.getByTestId("vr-submit").click();
    await expect(page.getByTestId("vr-status").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("verification-badge")).toHaveAttribute("data-badge", "UPDATE_UNDER_REVIEW");
    await open(page, "companies");
    await page.getByTestId("b2b-name").fill("Delta Logistics");
    await page.getByTestId("b2b-send").click();
    await expect(page.getByTestId("b2b-table")).toContainText("Delta Logistics", { timeout: 20_000 });
    await axe(page, "[data-testid=b2b-referral]");
  });

  test("performance, fee statement and the commission rate and settlement card match the API", async ({ page }) => {
    await page.goto("/login");
    await login(page, fx.org.admin);
    const cid = fx.org.clinicId;
    await open(page, "performance");
    const perf = (await api(page, `/growth/performance?clinicId=${cid}&days=90`)).body;
    await expect(page.getByTestId("performance-section")).toBeVisible();
    if (perf.links.visits + perf.providerOriginated.bookings + perf.marketplaceOriginated.bookings > 0) {
      await expect(page.getByTestId("tile-visits")).toContainText(String(perf.links.visits));
      await expect(page.getByTestId("tile-commission")).toContainText(String(perf.commission.total).split(".")[0]!);
    }
    await open(page, "statement");
    await expect(page.getByTestId("statement-section")).toBeVisible();
    await expect(page.getByTestId("growth-commission")).toBeVisible();
    await page.getByTestId("growth-commission").scrollIntoViewIfNeeded();
    await expect(page.getByTestId("kxc-counsel")).toHaveAttribute("data-status", "APPROVED_WITH_CONDITIONS");
    await expect(page.getByTestId("kxc-rate-effective")).toContainText("volume agreement");
    await expect(page.getByTestId("kxc-rate-params")).toBeVisible();
    await expect(page.getByTestId("growth-commission")).toContainText("TEST rate disclosure written by Kiorly");
    await page.getByTestId("growth-commission-tab-statement").click();
    await expect(page.getByTestId("kxc-stmt-cards")).toBeVisible({ timeout: 20_000 });
    const [csv] = await Promise.all([page.waitForEvent("download"), page.getByTestId("kxc-stmt-csv").click()]);
    expect(csv.suggestedFilename()).toMatch(/settlement-\d{4}-\d{2}\.csv/);
    const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByTestId("kxc-stmt-print").click()]);
    expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
    await axe(page, "[data-testid=growth-commission]");
  });

  for (const lang of ["en", "ar"] as const) for (const w of [360, 390]) {
    test(`phone ${w} ${lang}: real Growth page has one clean top bar and no sideways scroll on any tab`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await pinLocaleAndTheme(page, lang, "light");
      await page.goto("/login");
      await login(page, fx.org.admin);
      for (const tab of ["links", "share", "slots", "widget", "performance", "statement", "verification", "companies"]) {
        await open(page, tab);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), tab).toBeLessThanOrEqual(1);
      }
      const bar = page.locator("header").first();
      const box = await bar.boundingBox();
      expect(box!.height).toBeLessThanOrEqual(72);
      await page.getByTestId("mobile-overflow").click();
      await expect(page.getByTestId("help-open-mobile")).toBeVisible();
      await page.keyboard.press("Escape");
    });
  }
});
