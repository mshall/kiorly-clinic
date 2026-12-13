import { createHash, createHmac, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { API, apiSignup, axeClean, signIn, type Fresh } from "./quick-setup-helpers";
import { prisma } from "./nurse-fixtures";

/**
 * L-P1-1 doctor journey on a throw-away NEW organisation (gate ENFORCE by default), private stack (scripts/e2e-private-stack.sh):
 * unverified doctor is blocked -> verified doctor issues from the encounter -> status, results, trend, withdrawal, critical acknowledgement
 * arrive as signed Kiorly events -> cancel revokes the verification page -> Arabic/RTL and dark mode. Synthetic data only.
 */
const KX_KEY = "kx_dev_client"; // local-dev seed client (prisma/kiorly-dev.seed.ts), synthetic
const KX_SECRET = "kx_dev_secret_change_me";
const LAB_ORDER_REF = `lab_ord_e2e_${Date.now()}`; // the lab's own order id (unique per run)

async function kiorex(request: APIRequestContext, type: string, data: Record<string, unknown>) {
  // The marketplace routes sit outside the /api/v1 prefix and are called by Kiorly server to server, so the spec talks to the private API port directly.
  const path = "/marketplace/v1/lab-order-documents/events";
  const body = JSON.stringify({ type, eventId: `e2e-${randomBytes(6).toString("hex")}`, data });
  const ts = String(Date.now());
  const nonce = randomBytes(12).toString("hex");
  const canonical = `${ts}\n${nonce}\nPOST\n${path}\n${createHash("sha256").update(body).digest("hex")}`;
  const sig = createHmac("sha256", KX_SECRET).update(canonical).digest("base64url");
  const res = await request.post(`${process.env.LAB_E2E_API_ORIGIN ?? "http://localhost:3051"}${path}`, {
    data: body,
    headers: { "content-type": "application/json", "X-Kiorly-Client-Key": KX_KEY, "X-Kiorly-Client-Secret": KX_SECRET, "X-Kiorly-Timestamp": ts, "X-Kiorly-Nonce": nonce, "X-Kiorly-Signature": sig },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return res.json();
}

async function openComposerAndIssue(page: Page, encounterId: string) {
  await page.goto(`/encounters/${encounterId}`);
  const section = page.getByTestId("lab-eorder-section");
  await section.scrollIntoViewIfNeeded({ timeout: 60_000 });
  await page.getByTestId("lab-eorder-toggle").click();
  await page.getByTestId("lab-test-search").fill("Glucose");
  await page.getByTestId("lab-hit-GLU").click();
  await page.getByTestId("lab-test-search").fill("Local in-house marker");
  await page.getByTestId("lab-add-free").click();
  const selected = page.getByTestId("lab-selected-tests");
  await expect(selected).toContainText("Glucose fasting");
  await expect(selected).toContainText("Local in-house marker");
  await expect(selected.getByText("Unmapped")).toHaveCount(1);
  await expect(selected.getByText("Mapped", { exact: true })).toHaveCount(1);
  await page.getByTestId("lab-priority").selectOption("URGENT");
  await page.getByTestId("lab-clinical-info").fill("Fasting 8h, suspected diabetes (synthetic)");
  await page.getByTestId("lab-issue").click();
}

test.describe.configure({ mode: "serial" });

test.describe("L-P1-1 electronic lab order: doctor journey", () => {
  let org: Fresh;
  let patientId: string;
  let encounterId: string;
  let orderId = "";

  test.beforeAll(async ({ request }) => {
    org = await apiSignup(request, { label: "Lab Orders" });
    const t = await prisma.tenant.findUniqueOrThrow({ where: { id: org.tenantId }, select: { labOrderRequireVerifiedPrescriber: true } });
    expect(t.labOrderRequireVerifiedPrescriber).toBe("ENFORCE");
    patientId = (await prisma.patient.create({ data: { tenantId: org.tenantId, mrn: `LAB-${Date.now()}`, firstNameEn: "Laila", lastNameEn: "Synthetic", gender: "F", phone: "+201055500123" } })).id;
    await prisma.patientRecordShareConsent.create({ data: { tenantId: org.tenantId, patientId, scope: "LAB_RESULTS", granted: true, source: "e2e" } });
    const glu = await prisma.serviceCatalogItem.create({ data: { tenantId: org.tenantId, code: "GLU", nameEn: "Glucose fasting", nameAr: "سكر صائم", category: "LAB" } });
    await prisma.labTestMapping.create({ data: { tenantId: org.tenantId, catalogItemId: glu.id, loincNum: "2345-7", labTestCode: "GLU-F", provenance: "MANUAL", source: "e2e fixture" } });
    encounterId = (await prisma.encounter.create({ data: { tenantId: org.tenantId, clinicId: org.clinicId, patientId, clinicianId: org.userId, visitType: "Office visit" } })).id;
  });

  test.afterAll(async () => {
    // The throw-away organisation stays in the private e2e database (same as the other fresh-org specs); nothing touches the shared dev or live data.
    await prisma.$disconnect();
  });

  test("an unverified doctor is blocked with a clear message; once verified, the same doctor issues from the encounter", async ({ page }) => {
    await signIn(page, org);
    await openComposerAndIssue(page, encounterId);
    await expect(page.getByText(/verification is missing or expired/i)).toBeVisible({ timeout: 30_000 });
    expect(await prisma.labOrderSnapshot.count({ where: { tenantId: org.tenantId } })).toBe(0);

    await prisma.clinicianVerification.upsert({
      where: { userId: org.userId },
      create: { userId: org.userId, tenantId: org.tenantId, status: "VERIFIED", syndicateNumber: "E2E-LAB-1", verifiedAt: new Date(), nextReverifyAt: new Date(Date.now() + 365 * 86_400_000) },
      update: { status: "VERIFIED", nextReverifyAt: new Date(Date.now() + 365 * 86_400_000) },
    });
    await openComposerAndIssue(page, encounterId);
    await expect(page.getByText(/Order issued \(version 1\)/)).toBeVisible({ timeout: 30_000 });
    const snap = await prisma.labOrderSnapshot.findFirstOrThrow({ where: { tenantId: org.tenantId } });
    orderId = snap.orderId;
    expect(snap.digestSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(snap.trustLevel).toBe("PLATFORM_ATTESTED");
    const ev = await prisma.outboxEvent.findMany({ where: { tenantId: org.tenantId, type: "LabOrderIssued" } });
    expect(ev).toHaveLength(1);
  });

  test("the order list and detail show version, digest, integrity and the lab-side status as the lab reports it", async ({ page, request }) => {
    await signIn(page, org);
    await page.goto("/lab-orders");
    await expect(page.getByTestId("lab-orders-list")).toContainText("Laila Synthetic");
    await page.getByTestId(`lab-order-link-${orderId}`).click();
    const detail = page.getByTestId("lab-order-detail");
    await expect(detail).toContainText("Version 1");
    await expect(detail).toContainText("Integrity verified");
    await expect(page.getByTestId("lab-order-status")).toHaveText("Issued");
    await expect(detail).toContainText("Attested by the platform. This is not a legal signature.");

    await kiorex(request, "LabOrderStatusChanged", { orderId: LAB_ORDER_REF, orderNumber: "LAB-E2E-1", source: "KIORLY_CLINIC", sourceRef: orderId, previousStatus: "AWAITING_COLLECTION", nextStatus: "COLLECTED" });
    await page.reload();
    await expect(page.getByTestId("lab-progress")).toContainText("Collected");
    await expect(page.getByTestId("lab-order-status")).toHaveText("In progress");
  });

  test("results arrive: report link and values; trend keeps different units apart; a withdrawn report is marked, never deleted", async ({ page, request }) => {
    const rel = (id: string, v: number) => kiorex(request, "LabResultReleased", { reportId: id, orderId: LAB_ORDER_REF, labId: "lab_01", patientRef: patientId, reportVersion: v, signedAt: new Date().toISOString(), secureLink: `https://lab.example.test/r/${id}` });
    const val = (id: string, value: number, unit: string, at: string) =>
      kiorex(request, "LabStructuredResultsShared", { reportId: id, orderId: LAB_ORDER_REF, reportVersion: 1, patientRef: patientId, consentToken: "ct", performingLab: { labId: "lab_01", name: "Synthetic Cairo Lab" }, collectedAt: at, releasedAt: at, items: [{ testCode: "GLU", loincNum: "2345-7", analyteName: "Glucose", valueType: "NUMERIC", value, unit, refLow: unit === "mg/dL" ? 70 : 3.9, refHigh: unit === "mg/dL" ? 99 : 5.5, flag: value > 99 && unit === "mg/dL" ? "HIGH" : "NORMAL", method: "Hexokinase" }] });
    await rel("rep-a", 1); await val("rep-a", 90, "mg/dL", "2027-01-10T08:00:00.000Z");
    await rel("rep-b", 1); await val("rep-b", 120, "mg/dL", "2027-02-10T08:00:00.000Z");
    await rel("rep-c", 1); await val("rep-c", 5.4, "mmol/L", "2027-03-10T08:00:00.000Z");
    await signIn(page, org);
    await page.goto(`/lab-orders/${orderId}`);
    await expect(page.getByTestId("lab-result-rep-a")).toContainText("Glucose");
    await expect(page.getByTestId("lab-result-rep-a")).toContainText("Open report");
    await expect(page.getByTestId("lab-order-status")).toHaveText("Results ready");
    const trend = page.getByTestId("lab-trend-panel");
    await expect(trend.getByTestId("lab-trend-mixed")).toContainText("separate series");
    await expect(trend.getByTestId("lab-trend-series")).toHaveCount(2);
    await expect(trend).toContainText("mmol/L");

    await kiorex(request, "LabReportRevoked", { reportId: "rep-b", orderId: LAB_ORDER_REF, labId: "lab_01", patientRef: patientId, reportVersion: 1, reasonCode: "WRONG_PATIENT", revokedAt: new Date().toISOString() });
    await page.reload();
    const w = page.getByTestId("lab-result-rep-b");
    await expect(w).toHaveAttribute("data-status", "WITHDRAWN");
    await expect(w.getByTestId("lab-withdrawn-note")).toContainText("Do not rely on it");
    await expect(w).not.toContainText("Open report");
    await expect(page.getByTestId("lab-result-rep-a")).toHaveAttribute("data-status", "ACTIVE");
    expect(await prisma.labResultImport.count({ where: { tenantId: org.tenantId, reportId: "rep-b" } })).toBe(1);
    await expect(trend.getByTestId("lab-trend-series").first()).not.toContainText("120");
    // the doctor was told (in-app inbox row, no values)
    const inbox = await prisma.mobilePush.findMany({ where: { tenantId: org.tenantId, templateId: "LAB_REPORT_REVOKED" } });
    expect(inbox).toHaveLength(1);
  });

  test("critical result: the escalation appears on the critical screen and the doctor's acknowledgement is recorded once", async ({ page, request }) => {
    await kiorex(request, "LabCriticalEscalated", { alertId: "calert-e2e", orderId: LAB_ORDER_REF, level: 1 });
    await signIn(page, org);
    await page.goto("/lab-orders?tab=critical");
    const alert = page.getByTestId("lab-critical-calert-e2e");
    await expect(alert).toContainText("Laila Synthetic");
    await expect(alert).toContainText("Escalation level 1");
    await alert.getByTestId("lab-ack-note").fill("Called the patient (synthetic)");
    await alert.getByTestId("lab-ack").click();
    await expect(page.getByTestId("lab-critical-empty")).toBeVisible({ timeout: 30_000 });
    await expect(alert).toContainText("Acknowledged");
    await expect(alert.getByTestId("lab-ack")).toHaveCount(0);
    const row = await prisma.labCriticalAlert.findFirstOrThrow({ where: { tenantId: org.tenantId, alertId: "calert-e2e" } });
    expect(row.status).toBe("ACKNOWLEDGED");
    expect(row.acknowledgedByUserId).toBe(org.userId);
  });

  test("follow-up: the doctor books a follow-up consultation from a result", async ({ page }) => {
    await signIn(page, org);
    await page.goto(`/lab-orders/${orderId}`);
    await page.getByTestId("lab-result-rep-a").getByTestId("lab-followup-open").click();
    const when = new Date(Date.now() + 7 * 86_400_000);
    when.setHours(10, 0, 0, 0);
    const local = new Date(when.getTime() - when.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    await page.getByTestId("lab-followup-when").fill(local);
    await page.getByTestId("lab-followup-book").click();
    await expect(page.getByText(/Follow-up booked and linked/)).toBeVisible({ timeout: 30_000 });
    const imp = await prisma.labResultImport.findFirstOrThrow({ where: { tenantId: org.tenantId, reportId: "rep-a" } });
    expect(imp.followUpAppointmentId).toBeTruthy();
  });

  test("cancel revokes the verification page for real", async ({ page, request }) => {
    // a second order, issued through the API the page uses
    const h = { Authorization: `Bearer ${org.accessToken}` };
    const created = await request.post(`${API}/clinical/lab-orders`, { headers: h, data: { clinicId: org.clinicId, patientId, tests: [{ nameEn: "Vitamin B12" }] } });
    expect(created.ok(), await created.text()).toBeTruthy();
    const id = ((await created.json()) as { id: string }).id;
    const issued = await request.post(`${API}/clinical/lab-orders/${id}/issue`, { headers: h, data: {} });
    expect(issued.ok(), await issued.text()).toBeTruthy();
    const { verifyUrl } = (await issued.json()) as { verifyUrl: string };
    const path = new URL(verifyUrl).pathname;

    await page.goto(path);
    await expect(page.getByTestId("lab-verify-status")).toHaveText("This lab order is valid");
    await expect(page.getByTestId("public-lab-order")).not.toContainText("Laila");
    await expect(page.getByTestId("public-lab-order")).not.toContainText("Synthetic");

    await signIn(page, org);
    await page.goto(`/lab-orders/${id}`);
    await page.getByTestId("lab-detail-cancel").click();
    await page.getByTestId("lab-cancel-reason").fill("Ordered in error (synthetic)");
    await page.getByTestId("lab-cancel-confirm").click();
    await expect(page.getByText("Order cancelled")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("lab-order-status")).toHaveText("Cancelled");

    await page.goto(path);
    await expect(page.getByTestId("lab-verify-status")).toHaveText("The doctor cancelled this lab order");
    const ev = await prisma.outboxEvent.findMany({ where: { tenantId: org.tenantId, type: "LabOrderCancelled" } });
    expect(ev).toHaveLength(1);
    await page.goto("/lab-order/not-a-real-token-xxxxxxxxxxxxxxxx");
    await expect(page.getByTestId("lab-verify-notfound")).toBeVisible();
  });

  test("Arabic and RTL, dark mode, collapsed layout stays usable; no serious accessibility violations on the list", async ({ page }, testInfo) => {
    await signIn(page, org);
    await page.evaluate(() => {
      document.cookie = "cms_locale=ar; Path=/";
      localStorage.setItem("cms_locale", "ar");
      sessionStorage.setItem("cms-theme-session", "default-dark");
    });
    await page.goto("/lab-orders");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.getByTestId("lab-orders-page")).toContainText("طلبات التحاليل");
    await expect(page.getByTestId("lab-orders-list")).toContainText("Laila Synthetic");
    await page.screenshot({ path: testInfo.outputPath("lab-orders-ar-dark.png") });
    await page.goto(`/lab-orders/${orderId}`);
    await expect(page.getByTestId("lab-order-detail")).toContainText("النسخة 1");
    await expect(page.getByTestId("lab-order-detail")).toContainText("تم التحقق من سلامة النسخة");
    await page.screenshot({ path: testInfo.outputPath("lab-order-detail-ar-dark.png"), fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(overflow).toBe(false);
    await page.goto("/lab-orders");
    await axeClean(page, '[data-testid="lab-orders-page"]');
  });
});
