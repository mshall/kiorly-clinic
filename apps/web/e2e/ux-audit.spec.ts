import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { apiLogin, authHeaders, API_BASE } from "./golden-flow-helpers";
import { showPasswordForm } from "./helpers";
import { pinLocaleAndTheme } from "./crash-sweep-helpers";

/**
 * UX audit (3 Dec 2026, founder request): every journey of the Clinic web, the Nurse edition and the public pages, per role, English and Arabic,
 * desktop and phone. For each screen: axe (WCAG 2.0/2.1/2.2 A and AA), horizontal overflow on the phone, the document direction, and a
 * screenshot. Writes `ux-report.json` and screenshots under UX_OUT (default test-results/ux-audit/<UX_PHASE>). With UX_GATE=1 the test fails
 * on any serious or critical axe violation or a phone overflow. Narrow with UX_ROLES=owner UX_LOCALES=ar UX_VIEWPORTS=phone.
 * Local private stacks only (playwright.config refuses a non-localhost base URL).
 */
const PASSWORD = "Demo@12345";
const ROLES: Record<string, { email: string; scope: "clinic" | "nurse" }> = {
  owner: { email: "owner.na@demo.kiorly.test", scope: "clinic" },
  doctor: { email: "nadia.na@demo.kiorly.test", scope: "clinic" },
  receptionist: { email: "frontdesk1.na@demo.kiorly.test", scope: "clinic" },
  nurse: { email: "nurse.na@demo.kiorly.test", scope: "clinic" },
  "agency-owner": { email: "owner@nurse-demo.kiorly.test", scope: "nurse" },
};

/** Journey -> routes. `:x` is filled from the API; a route whose id cannot be found is skipped and reported. */
export const JOURNEYS: Record<string, string[]> = {
  "reception": ["/", "/front-desk/board", "/front-desk/waiting-room", "/patients", "/patients/registration-requests", "/patients/duplicates"],
  "booking": ["/appointments", "/appointments/:appointmentId", "/profile/availability"],
  "check-in": ["/front-desk/board", "/front-desk/waiting-room"],
  "consultation-emr": ["/encounters", "/encounters/:encounterId", "/patients/:patientId", "/clinical/templates"],
  "prescribing": ["/encounters/:encounterId?tab=prescriptions"],
  "lab-radiology": ["/lab-orders", "/lab-orders/policy"],
  "billing": ["/front-desk/cash-drawer", "/front-desk/installments", "/front-desk/claims", "/revenue", "/doctor-revenue", "/expenses", "/pay"],
  "admin-permissions": ["/admin", "/admin?section=organization", "/team", "/hr", "/clinics", "/clinics/:clinicId", "/privacy"],
  "reports": ["/reports", "/reports/ar-aging", "/reports/branch-pl"],
  "nurse-home-visits": ["/home-visits/today", "/nurse/care-plans", "/nurse/mar", "/nurse/dispatch", "/nurse/shifts", "/nurse/safety", "/nurse/lab", "/nurse/family", "/nurse/reports"],
  "qr-self-registration": ["/patients/registration-requests"],
  "help-profile": ["/profile", "/help", "/guide"],
};
const PUBLIC = ["/login", "/signup", "/forgot-password", "/pricing", "/kiosk", "/b/:bookingSlug", "/register/:registrationToken"];

const pick = (name: string, all: string[]) => (process.env[name] ? process.env[name]!.split(",") : all);
const roles = pick("UX_ROLES", Object.keys(ROLES));
const locales = pick("UX_LOCALES", ["en", "ar"]) as Array<"en" | "ar">;
const viewports = pick("UX_VIEWPORTS", ["desktop", "phone"]);
const VP: Record<string, { width: number; height: number }> = { desktop: { width: 1366, height: 860 }, phone: { width: 390, height: 844 } };
const PHASE = process.env.UX_PHASE ?? "before";
const OUT = process.env.UX_OUT ?? join(process.cwd(), "test-results", "ux-audit", PHASE);
const GATE = process.env.UX_GATE === "1";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

type Finding = { role: string; locale: string; viewport: string; journey: string; path: string; violations: Array<{ id: string; impact: string | null; nodes: number; target: string; help: string }>; overflowPx: number; dir: string; skipped?: string };

async function signIn(page: Page, email: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await showPasswordForm(page);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const post = page.waitForResponse((r) => r.url().includes("/api/v1/auth/login") && r.request().method() === "POST", { timeout: 60_000 });
    await page.locator("#password").press("Enter");
    const res = await post;
    if (res.status() === 429) { await page.waitForTimeout(21_000); continue; }
    expect(res.ok(), `login ${email}`).toBeTruthy();
    break;
  }
  await page.waitForURL((u) => !u.pathname.includes("login"), { timeout: 60_000, waitUntil: "commit" });
}

async function firstId(request: Parameters<typeof apiLogin>[0], token: string, path: string, key = "id"): Promise<string | undefined> {
  const res = await request.get(`${API_BASE}${path}`, { headers: authHeaders(token) });
  if (!res.ok()) return undefined;
  const body = (await res.json()) as { items?: Array<Record<string, string>> } | Array<Record<string, string>>;
  const list = Array.isArray(body) ? body : body.items ?? [];
  return list[0]?.[key];
}

async function audit(page: Page, meta: Omit<Finding, "violations" | "overflowPx" | "dir">, shot: string): Promise<Finding> {
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(400);
  await page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* infinite */ } }));
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const violations = r.violations.map((v) => ({ id: v.id, impact: v.impact ?? null, nodes: v.nodes.length, target: String(v.nodes[0]?.target?.[0] ?? ""), help: v.help }));
  const overflowPx = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
  const dir = await page.evaluate(() => document.documentElement.dir || "ltr");
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: join(OUT, `${shot}.png`), fullPage: false });
  return { ...meta, violations, overflowPx, dir };
}

const all: Finding[] = [];
test.afterAll(() => {
  mkdirSync(OUT, { recursive: true });
  const serious = all.flatMap((f) => f.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${f.role}/${f.locale}/${f.viewport} ${f.path}: ${v.id} (${v.nodes}) ${v.target}`));
  writeFileSync(join(OUT, `ux-report-${process.env.TEST_PARALLEL_INDEX ?? "0"}-${Date.now()}.json`), JSON.stringify({ phase: PHASE, at: new Date().toISOString(), tags: TAGS, screens: all.length, seriousOrCritical: serious.length, findings: all }, null, 2));
});

test("public pages (booking, registration, sign-in, kiosk)", async ({ page, request }) => {
  test.setTimeout(600_000);
  const owner = await apiLogin(request, ROLES.owner!.email, PASSWORD);
  const clinicId = await firstId(request, owner.accessToken, "/clinics");
  const linkInfo = clinicId ? await request.get(`${API_BASE}/kiorly/booking-link?clinicId=${clinicId}`, { headers: authHeaders(owner.accessToken) }) : null;
  const bookingSlug = linkInfo?.ok() ? ((await linkInfo.json()) as { slug?: string }).slug : undefined;
  const linkRes = clinicId ? await request.post(`${API_BASE}/registration/links`, { headers: authHeaders(owner.accessToken), data: { clinicId, kind: "BRANCH_PERMANENT" } }) : null;
  const registrationToken = linkRes?.ok() ? ((await linkRes.json()) as { token?: string }).token : undefined;
  const ids: Record<string, string | undefined> = { bookingSlug, registrationToken };
  const failures: string[] = [];
  for (const locale of locales) for (const vp of viewports) {
    await page.setViewportSize(VP[vp]!);
    await pinLocaleAndTheme(page, locale, "light");
    for (const tpl of PUBLIC) {
      const path = tpl.replace(/:(\w+)/g, (_m, k: string) => (ids[k] ? encodeURIComponent(ids[k]!) : "missing"));
      const meta = { role: "public", locale, viewport: vp, journey: tpl.startsWith("/b/") ? "public-booking" : tpl.startsWith("/register") ? "qr-self-registration" : "public", path: tpl };
      if (path.includes("missing")) { all.push({ ...meta, violations: [], overflowPx: 0, dir: "", skipped: "no id" }); continue; }
      await page.goto(path, { waitUntil: "domcontentloaded" });
      const f = await audit(page, meta, `public-${locale}-${vp}${tpl.replace(/[/:?=]+/g, "_")}`);
      all.push(f);
      for (const v of f.violations) if (v.impact === "serious" || v.impact === "critical") failures.push(`${tpl} ${locale}/${vp}: ${v.id} ${v.target}`);
      if (vp === "phone" && f.overflowPx > 1) failures.push(`${tpl} ${locale}/phone: horizontal overflow ${f.overflowPx}px`);
    }
  }
  if (GATE) expect(failures, failures.join("\n")).toEqual([]);
});

for (const roleName of roles) {
  for (const locale of locales) {
    for (const vp of viewports) {
      test(`journeys ${roleName} ${locale} ${vp}`, async ({ page, request }) => {
        test.setTimeout(900_000);
        const role = ROLES[roleName]!;
        const session = await apiLogin(request, role.email, PASSWORD);
        const ids: Record<string, string | undefined> = {
          patientId: await firstId(request, session.accessToken, "/patients?limit=1"),
          encounterId: await firstId(request, session.accessToken, "/encounters?limit=1"),
          appointmentId: await firstId(request, session.accessToken, "/appointments?limit=1"),
          clinicId: await firstId(request, session.accessToken, "/clinics"),
        };
        await page.setViewportSize(VP[vp]!);
        await pinLocaleAndTheme(page, locale, "light");
        await signIn(page, role.email);
        const seen = new Set<string>();
        const failures: string[] = [];
        for (const [journey, routes] of Object.entries(JOURNEYS)) {
          if (role.scope === "nurse" && !["nurse-home-visits", "help-profile"].includes(journey)) continue;
          for (const tpl of routes) {
            if (seen.has(tpl)) continue;
            seen.add(tpl);
            const path = tpl.replace(/:(\w+)/g, (_m, k: string) => ids[k] ?? "missing");
            const meta = { role: roleName, locale, viewport: vp, journey, path: tpl };
            if (path.includes("missing")) { all.push({ ...meta, violations: [], overflowPx: 0, dir: "", skipped: "no id" }); continue; }
            await page.goto(path, { waitUntil: "domcontentloaded" });
            const f = await audit(page, meta, `${roleName}-${locale}-${vp}${tpl.replace(/[/:?=]+/g, "_")}`);
            all.push(f);
            for (const v of f.violations) if (v.impact === "serious" || v.impact === "critical") failures.push(`${tpl}: ${v.id} (${v.nodes}) ${v.target}`);
            if (vp === "phone" && f.overflowPx > 1) failures.push(`${tpl}: horizontal overflow ${f.overflowPx}px`);
            if (f.dir !== (locale === "ar" ? "rtl" : "ltr")) failures.push(`${tpl}: dir=${f.dir}`);
          }
        }
        if (GATE) expect(failures, failures.join("\n")).toEqual([]);
      });
    }
  }
}
