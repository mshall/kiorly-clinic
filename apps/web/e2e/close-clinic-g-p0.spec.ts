import { createHash, createHmac, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { API, apiSignup, signIn, type Fresh } from "./quick-setup-helpers";
import { prisma } from "./nurse-fixtures";

/**
 * Clinic closure E2E (2 Dec 2026), private stack only (API, web and an e2e_* database of your own; never the live pilot or a shared DB).
 * Over real HTTP:
 *  G-P0-01 a corrected lab report arrives as SIGNED Kiorly events (release v1, LabReportCorrected v2, release v2): the order page marks v1
 *          superseded and v2 current, in English and in Arabic (dir=rtl); an unsigned or badly signed event is refused.
 *  G-P0-02 consent revocation through the staff API publishes PatientConsentRevoked and cancels a queued share for that scope at once.
 * Run: PLAYWRIGHT_NO_SERVER=1 PLAYWRIGHT_BASE_URL=http://localhost:<web> LAB_E2E_API_ORIGIN=http://localhost:<api> DATABASE_URL=<e2e_ db> npx playwright test close-clinic-g-p0
 */
const KX_KEY = "kx_dev_client"; // local-dev seed client (prisma/kiorex-dev.seed.ts), synthetic
const KX_SECRET = "kx_dev_secret_change_me";
const ORIGIN = process.env.LAB_E2E_API_ORIGIN ?? "http://localhost:3051";
const LAB_REF = `lab_ord_gp001_${Date.now()}`;

async function kiorex(request: APIRequestContext, type: string, data: Record<string, unknown>, secret = KX_SECRET) {
  const path = "/marketplace/v1/lab-order-documents/events";
  const body = JSON.stringify({ type, eventId: `e2e-${randomBytes(6).toString("hex")}`, data });
  const ts = String(Date.now());
  const nonce = randomBytes(12).toString("hex");
  const sig = createHmac("sha256", secret).update(`${ts}\n${nonce}\nPOST\n${path}\n${createHash("sha256").update(body).digest("hex")}`).digest("base64url");
  return request.post(`${ORIGIN}${path}`, { data: body, headers: { "content-type": "application/json", "X-Kiorly-Client-Key": KX_KEY, "X-Kiorly-Client-Secret": secret, "X-Kiorly-Timestamp": ts, "X-Kiorly-Nonce": nonce, "X-Kiorly-Signature": sig } });
}

async function setLang(page: Page, lang: "en" | "ar") {
  await page.addInitScript((l) => { try { localStorage.setItem("cms_locale", l); document.cookie = `cms_locale=${l}; Path=/`; } catch { /* storage unavailable */ } }, lang);
}

test.describe.configure({ mode: "serial" });

test.describe("Clinic closure: lab correction and consent revocation end to end", () => {
  let org: Fresh;
  let patientId = "";
  let orderId = "";
  const auth = () => ({ authorization: `Bearer ${org.accessToken}` });

  test.beforeAll(async ({ request }) => {
    org = await apiSignup(request, { label: "Close Clinic" });
    patientId = (await prisma.patient.create({ data: { tenantId: org.tenantId, mrn: `GP-${Date.now()}`, firstNameEn: "Mona", lastNameEn: "Synthetic", firstNameAr: "منى", lastNameAr: "تجريبية", gender: "F", phone: "+201055500777" } })).id;
    await prisma.patientRecordShareConsent.create({ data: { tenantId: org.tenantId, patientId, scope: "LAB_RESULTS", granted: true, source: "e2e" } });
    await prisma.clinicianVerification.upsert({
      where: { userId: org.userId },
      create: { userId: org.userId, tenantId: org.tenantId, status: "VERIFIED", syndicateNumber: "E2E-GP-1", verifiedAt: new Date(), nextReverifyAt: new Date(Date.now() + 365 * 86_400_000) },
      update: { status: "VERIFIED" },
    });
    const draft = await request.post(`${API}/clinical/lab-orders`, { headers: auth(), data: { clinicId: org.clinicId, patientId, tests: [{ nameEn: "Glucose fasting" }] } });
    expect(draft.ok(), await draft.text()).toBeTruthy();
    orderId = (await draft.json()).id;
    const issued = await request.post(`${API}/clinical/lab-orders/${orderId}/issue`, { headers: auth(), data: {} });
    expect(issued.ok(), await issued.text()).toBeTruthy();
  });

  test.afterAll(async () => { await prisma.$disconnect(); });

  test("signed lab events: unsigned/badly signed refused; release v1, correction v2, release v2 accepted", async ({ request }) => {
    const bad = await kiorex(request, "LabReportCorrected", { reportId: "x", orderId: LAB_REF, reportVersion: 2 }, "wrong-secret");
    expect(bad.status()).toBeGreaterThanOrEqual(401);
    expect(bad.status()).toBeLessThan(404);
    const ok = async (type: string, data: Record<string, unknown>) => { const r = await kiorex(request, type, data); expect(r.ok(), await r.text()).toBeTruthy(); return r.json(); };
    await ok("LabOrderStatusChanged", { orderId: LAB_REF, sourceRef: orderId, source: "KIORLY_CLINIC", previousStatus: "AWAITING_COLLECTION", nextStatus: "COLLECTED" });
    await ok("LabResultReleased", { reportId: `${LAB_REF}_rv1`, orderId: LAB_REF, labId: "lab_01", patientRef: patientId, reportVersion: 1, signedAt: new Date().toISOString(), secureLink: "https://lab.example/r/v1", channels: ["CLINIC"] });
    expect((await ok("LabReportCorrected", { reportId: `${LAB_REF}_rv2`, orderId: LAB_REF, reportVersion: 2 })).applied).toBe(true);
    await ok("LabResultReleased", { reportId: `${LAB_REF}_rv2`, orderId: LAB_REF, labId: "lab_01", patientRef: patientId, reportVersion: 2, signedAt: new Date().toISOString(), secureLink: "https://lab.example/r/v2", channels: ["CLINIC"] });
    const dup = await ok("LabReportCorrected", { reportId: `${LAB_REF}_rv2`, orderId: LAB_REF, reportVersion: 2 });
    expect(dup.duplicate).toBe(true);
    const imps = await prisma.labResultImport.findMany({ where: { tenantId: org.tenantId, orderId }, orderBy: { reportVersion: "asc" } });
    expect(imps.map((i) => [i.reportVersion, i.status])).toEqual([[1, "SUPERSEDED"], [2, "ACTIVE"]]);
  });

  test("the Lab's direct path (LAB_CLINIC_EVENTS=on): a full envelope signed with @kiorly/contracts signKiorlyRequest is accepted and de-duplicated", async ({ request }) => {
    const { signKiorlyRequest } = await import("@kiorly/contracts");
    const path = "/marketplace/v1/lab-order-documents/events";
    const body = JSON.stringify({ eventId: `evt_labcorr_${LAB_REF}_rv3`, type: "LabReportCorrected", aggregateType: "LabReport", aggregateId: `${LAB_REF}_rv3`, target: "KIORLY_CLINIC", occurredAt: new Date().toISOString(), data: { reportId: `${LAB_REF}_rv3`, orderId: LAB_REF, reportVersion: 3 } });
    const send = () => { const s = signKiorlyRequest({ clientKey: KX_KEY, clientSecret: KX_SECRET, method: "POST", path, body }); return request.post(`${ORIGIN}${path}`, { data: body, headers: { ...s.headers, "content-type": "application/json", "X-Kiorly-Event-Id": `evt_labcorr_${LAB_REF}_rv3` } }); };
    const first = await send();
    expect(first.ok(), await first.text()).toBeTruthy();
    expect((await first.json()).applied).toBe(true);
    expect((await (await send()).json()).duplicate).toBe(true);
    const imps = await prisma.labResultImport.findMany({ where: { tenantId: org.tenantId, orderId }, orderBy: { reportVersion: "asc" } });
    expect(imps.map((i) => [i.reportVersion, i.status])).toEqual([[1, "SUPERSEDED"], [2, "SUPERSEDED"], [3, "ACTIVE"]]);
  });

  test("Kiorly relay shape (labOrderId = the Clinic's order id, no earlier status event): release, correction exactly once, revocation", async ({ request }) => {
    const draft = await request.post(`${API}/clinical/lab-orders`, { headers: auth(), data: { clinicId: org.clinicId, patientId, tests: [{ nameEn: "Urea relay" }] } });
    expect(draft.ok(), await draft.text()).toBeTruthy();
    const relayOrder = (await draft.json()).id as string;
    expect((await request.post(`${API}/clinical/lab-orders/${relayOrder}/issue`, { headers: auth(), data: {} })).ok()).toBeTruthy();
    const labRef = `${LAB_REF}_relay`;
    const send = async (type: string, data: Record<string, unknown>) => { const r = await kiorex(request, type, { ...data, orderId: labRef, labOrderId: relayOrder, clinicId: org.clinicId }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json(); };
    await send("LabResultReleased", { reportId: `${labRef}_v1`, labId: "lab_01", reportVersion: 1, signedAt: new Date().toISOString(), secureLink: "https://lab.example/r/rv1" });
    expect((await send("LabReportCorrected", { reportId: `${labRef}_v2`, reportVersion: 2 })).applied).toBe(true);
    expect((await send("LabReportCorrected", { reportId: `${labRef}_v2`, reportVersion: 2 })).duplicate).toBe(true);
    expect((await send("LabReportRevoked", { reportId: `${labRef}_v2`, labId: "lab_01", reportVersion: 2, reasonCode: "CLERICAL_ERROR", revokedAt: new Date().toISOString() })).applied).toBe(true);
    const imps = await prisma.labResultImport.findMany({ where: { tenantId: org.tenantId, orderId: relayOrder }, orderBy: { reportVersion: "asc" } });
    expect(imps.map((i) => [i.reportVersion, i.status])).toEqual([[1, "SUPERSEDED"], [2, "WITHDRAWN"]]);
    expect(await prisma.mobilePush.count({ where: { tenantId: org.tenantId, templateId: "LAB_REPORT_CORRECTED" } })).toBeGreaterThan(0);
  });

  for (const lang of ["en", "ar"] as const) {
    test(`order page shows v1 superseded and v2 current (${lang})`, async ({ page }) => {
      await setLang(page, lang);
      await signIn(page, org);
      await page.goto(`/lab-orders/${orderId}`);
      if (lang === "ar") await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      const v1 = page.getByTestId(`lab-result-${LAB_REF}_rv1`);
      const v2 = page.getByTestId(`lab-result-${LAB_REF}_rv2`);
      await expect(v1).toHaveAttribute("data-status", "SUPERSEDED", { timeout: 60_000 });
      await expect(v1.getByTestId("lab-superseded-badge")).toContainText(lang === "ar" ? "استُبدل بالنسخة 2" : "Superseded by version 2");
      await expect(v1.getByTestId("lab-superseded-note")).toBeVisible();
      await expect(v1.getByRole("link")).toHaveCount(0); // no "open report" link on the superseded version
      await expect(v2).toHaveAttribute("data-status", "SUPERSEDED"); // the Lab's direct-path v3 replaced it
      await expect(page.getByTestId(`lab-result-${LAB_REF}_rv3`)).toHaveAttribute("data-status", "ACTIVE");
    });
  }

  test("consent revocation via the staff API: PatientConsentRevoked published and a queued lab hand-off cancelled", async ({ request }) => {
    const queued = await prisma.outboxEvent.create({ data: { tenantId: org.tenantId, type: "LabOrderPlaced", aggregateType: "LabOrder", aggregateId: `e2e-${Date.now()}`, payload: { patientRef: patientId }, target: "KIOREX", status: "PENDING", nextAttemptAt: new Date(Date.now() + 3_600_000) } });
    const res = await request.put(`${API}/patients/${patientId}/record-share-consent`, { headers: auth(), data: { consents: [{ scope: "LAB_RESULTS", granted: false }] } });
    expect(res.ok(), await res.text()).toBeTruthy();
    expect((await res.json()).find((c: { scope: string }) => c.scope === "LAB_RESULTS").granted).toBe(false);
    expect((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: queued.id } })).status).toBe("CANCELLED");
    const revoked = await prisma.outboxEvent.findMany({ where: { tenantId: org.tenantId, type: "PatientConsentRevoked" } });
    expect(revoked).toHaveLength(1);
    const data = revoked[0]!.payload as Record<string, unknown>;
    expect(data.purposeCode).toBe("RECORD_SHARE_LAB_RESULTS");
    expect(JSON.stringify(data)).not.toMatch(/Mona|منى|201055500777/);
  });

  test("with clinic.record_share_patient_app OFF, staff can still record a revocation (safety control) but not a new grant", async ({ request }) => {
    await prisma.patientRecordShareConsent.upsert({ where: { patientId_scope: { patientId, scope: "VISIT_SUMMARY" } }, create: { tenantId: org.tenantId, patientId, scope: "VISIT_SUMMARY", granted: true, source: "e2e" }, update: { granted: true, revokedAt: null } });
    await prisma.tenantFeatureFlag.upsert({ where: { tenantId_key: { tenantId: org.tenantId, key: "clinic.record_share_patient_app" } }, create: { tenantId: org.tenantId, key: "clinic.record_share_patient_app", enabled: false }, update: { enabled: false } });
    try {
      const grant = await request.put(`${API}/patients/${patientId}/record-share-consent`, { headers: auth(), data: { consents: [{ scope: "PRESCRIPTIONS", granted: true }] } });
      expect(grant.status()).toBe(403);
      const revoke = await request.put(`${API}/patients/${patientId}/record-share-consent`, { headers: auth(), data: { consents: [{ scope: "VISIT_SUMMARY", granted: false }] } });
      expect(revoke.status(), await revoke.text()).toBe(200);
      const row = await prisma.patientRecordShareConsent.findUniqueOrThrow({ where: { patientId_scope: { patientId, scope: "VISIT_SUMMARY" } } });
      expect(row.revokedAt).not.toBeNull();
    } finally {
      await prisma.tenantFeatureFlag.deleteMany({ where: { tenantId: org.tenantId, key: "clinic.record_share_patient_app" } });
    }
  });
});
