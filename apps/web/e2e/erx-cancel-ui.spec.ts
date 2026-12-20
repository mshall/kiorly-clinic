import { expect, test, type APIRequestContext } from "@playwright/test";
import { apiSignup, API, axeClean, signIn, type Fresh } from "./quick-setup-helpers";
import { prisma } from "./nurse-fixtures";

/**
 * ERX P2-6 UI: the doctor cancels a signed prescription (closed reason code + free-text note, explicit confirmation) and amends it
 * (old QR superseded, re-sign issues a new version). English and Arabic (RTL).
 */
async function signedVisit(request: APIRequestContext, org: Fresh, sentOut: boolean) {
  await prisma.clinicianVerification.upsert({
    where: { userId: org.userId },
    create: { userId: org.userId, tenantId: org.tenantId, status: "VERIFIED", syndicateNumber: "E2E-UI", verifiedAt: new Date(), nextReverifyAt: new Date(Date.now() + 365 * 86_400_000) },
    update: { status: "VERIFIED", nextReverifyAt: new Date(Date.now() + 365 * 86_400_000) },
  });
  const patient = await prisma.patient.create({ data: { tenantId: org.tenantId, mrn: `ERXU-${Date.now()}`, firstNameEn: "Cancel", lastNameEn: "Patient", gender: "UNKNOWN", phone: "+201055500666" } });
  const enc = await prisma.encounter.create({
    data: { tenantId: org.tenantId, clinicId: org.clinicId, patientId: patient.id, clinicianId: org.userId, visitType: "Office visit", medications: { create: { tenantId: org.tenantId, drugName: "Panadol 500mg", dosage: "1 tab", quantity: 20, quantityUnit: "tablet" } } },
  });
  const h = { Authorization: `Bearer ${org.accessToken}` };
  expect((await request.post(`${API}/encounters/${enc.id}/finalize`, { headers: h })).ok()).toBeTruthy();
  const printed = await request.post(`${API}/encounters/${enc.id}/prescription/print`, { headers: h });
  expect(printed.ok(), await printed.text()).toBeTruthy();
  const verifyUrl = ((await printed.json()) as { verifyUrl: string }).verifyUrl;
  if (sentOut) await prisma.outboxEvent.create({ data: { tenantId: org.tenantId, type: "PRESCRIPTION_SHARED", aggregateType: "Encounter", aggregateId: enc.id, payload: {}, target: "KIORLY", status: "SENT" } });
  return { enc, patient, h, token: verifyUrl.split("/rx/")[1]! };
}

async function setLang(page: import("@playwright/test").Page, lang: "en" | "ar") {
  await page.addInitScript((l) => { try { localStorage.setItem("cms_locale", l); document.cookie = `cms_locale=${l}; Path=/`; } catch { /* storage unavailable */ } }, lang);
}

test.describe("ERX P2-6 doctor cancel and amend screens", () => {
  for (const lang of ["en", "ar"] as const) {
    test(`cancel: reason code picker, confirmation, cancelled state, QR revoked (${lang})`, async ({ page, request }) => {
      const org = await apiSignup(request, { label: `ERX Cancel ${lang}` });
      const { enc, h, token } = await signedVisit(request, org, lang === "ar");
      await setLang(page, lang);
      await signIn(page, org);
      await page.goto(`/encounters/${enc.id}`);
      if (lang === "ar") await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

      const panel = page.getByTestId("signed-rx-actions");
      await expect(panel).toBeVisible({ timeout: 60_000 });
      await expect(panel).toHaveAttribute("data-rx-state", "ISSUED");
      await expect(page.getByTestId("rx-version-1")).toHaveAttribute("data-status", "ISSUED");

      await page.getByTestId("rx-cancel-open").click();
      const dialog = page.getByTestId("rx-cancel-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute("data-step", "form");
      const review = page.getByTestId("rx-cancel-review");
      await expect(review).toBeDisabled();
      await page.getByTestId("rx-cancel-code-SAFETY").check();
      await expect(review).toBeDisabled(); // still needs the note
      await page.getByTestId("rx-cancel-reason").fill(lang === "ar" ? "تعارض دوائي اكتُشف بعد الإصدار" : "Interaction found after issue");
      await expect(review).toBeEnabled();
      await review.click();

      await expect(dialog).toHaveAttribute("data-step", "confirm");
      const consequences = page.getByTestId("rx-cancel-consequences");
      await expect(consequences).toContainText(lang === "ar" ? "رمز QR" : "QR code");
      await expect(consequences).toContainText(lang === "ar" ? "ستُبلَّغ الصيدلية" : "was not sent to a pharmacy");
      await page.getByTestId("rx-cancel-confirm").click();

      await expect(panel).toHaveAttribute("data-rx-state", "CANCELLED", { timeout: 30_000 });
      await expect(page.getByTestId("rx-version-1")).toHaveAttribute("data-status", "CANCELLED");
      await expect(page.getByTestId("rx-cancel-open")).toHaveCount(0);
      await expect(page.getByTestId("rx-state-cancel-reason")).toContainText(lang === "ar" ? "تعارض دوائي" : "Interaction found");

      // The closed code reached the API (audit) and the old QR is revoked.
      const audit = await prisma.auditLog.findFirstOrThrow({ where: { resourceId: enc.id, action: "RX_CANCELLED" } });
      expect((audit.metadata as Record<string, unknown>).reasonCode).toBe("SAFETY");
      const verify = await request.get(`${API}/public/rx/verify/${token}`);
      expect((await verify.json()).status).toBe("REVOKED");
      const event = await prisma.outboxEvent.findFirst({ where: { tenantId: org.tenantId, type: "PrescriptionCancelled", aggregateId: enc.id } });
      if (lang === "ar") expect((event?.payload as Record<string, unknown>).reasonCode).toBe("SAFETY");
      else expect(event).toBeNull();
      void h;
    });
  }

  test("cancel dialog: Escape closes, focus is trapped in the dialog, nothing is cancelled", async ({ page, request }) => {
    const org = await apiSignup(request, { label: "ERX Cancel A11y" });
    const { enc } = await signedVisit(request, org, false);
    await signIn(page, org);
    await page.goto(`/encounters/${enc.id}`);
    await page.getByTestId("rx-cancel-open").click();
    const dialog = page.getByTestId("rx-cancel-dialog");
    await expect(dialog).toHaveAttribute("role", "dialog");
    await expect(dialog).toHaveAccessibleName(/.+/);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="rx-cancel-dialog"]'))).toBeTruthy();
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId("signed-rx-actions")).toHaveAttribute("data-rx-state", "ISSUED");
  });

  for (const lang of ["en", "ar"] as const) {
    test(`amend: the old QR is superseded, the panel says so, re-sign issues version 2 (${lang})`, async ({ page, request }) => {
      const org = await apiSignup(request, { label: `ERX Amend ${lang}` });
      const { enc, h, token } = await signedVisit(request, org, true);
      await prisma.encounter.update({ where: { id: enc.id }, data: { noteLockedAt: new Date(Date.now() - 60_000) } });
      await setLang(page, lang);
      await signIn(page, org);
      await page.goto(`/encounters/${enc.id}`);
      if (lang === "ar") await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

      await page.getByTestId("encounter-amend-open").click({ timeout: 60_000 });
      const notice = page.getByTestId("encounter-amend-rx-notice");
      await expect(notice).toBeVisible();
      await expect(notice).toContainText(lang === "ar" ? "النسخة 1" : "version 1");
      await expect(notice).toContainText(lang === "ar" ? "النسخة 2" : "version 2");
      await page.getByTestId("encounter-amend-reason").fill(lang === "ar" ? "تعديل الجرعة" : "Change the dose");
      await page.getByTestId("encounter-amend-submit").click();

      const panel = page.getByTestId("signed-rx-actions");
      await expect(panel).toHaveAttribute("data-rx-state", "SUPERSEDED", { timeout: 30_000 });
      await expect(page.getByTestId("rx-state-hint")).toContainText(lang === "ar" ? "النسخة 2" : "version 2");
      await expect(page.getByTestId("rx-version-1")).toHaveAttribute("data-status", "SUPERSEDED");
      await expect(page.getByTestId("rx-cancel-open")).toHaveCount(0);
      expect(((await (await request.get(`${API}/public/rx/verify/${token}`)).json()) as { status: string }).status).toBe("SUPERSEDED");
      await page.goto(`/rx/${token}`);
      await expect(page.getByTestId("rx-verify-invalid")).toBeVisible({ timeout: 30_000 });
      await page.goto(`/encounters/${enc.id}`);
      expect(await prisma.outboxEvent.count({ where: { tenantId: org.tenantId, type: "PrescriptionSuperseded", aggregateId: enc.id } })).toBe(1);

      // Re-sign (API, as the existing sign flow) and reload: version 2 is current, version 1 stays superseded.
      expect((await request.post(`${API}/encounters/${enc.id}/finalize`, { headers: h })).ok()).toBeTruthy();
      expect((await request.post(`${API}/encounters/${enc.id}/prescription/print`, { headers: h })).ok()).toBeTruthy();
      await page.reload();
      await expect(page.getByTestId("signed-rx-actions")).toHaveAttribute("data-rx-state", "ISSUED", { timeout: 60_000 });
      await expect(page.getByTestId("rx-version-2")).toHaveAttribute("data-status", "ISSUED");
      await expect(page.getByTestId("rx-version-1")).toHaveAttribute("data-status", "SUPERSEDED");
    });
  }

  // One organisation for the four combinations (the API throttles sign-ups per address); the dialog is only opened, never confirmed.
  let a11y: Promise<{ org: Fresh; encId: string }> | null = null;
  for (const [lang, theme] of [["en", "light"], ["ar", "light"], ["en", "dark"], ["ar", "dark"]] as const) {
    test(`accessibility (axe) of the prescription panel and both cancel steps (${lang}, ${theme})`, async ({ page, request }) => {
      a11y ??= (async () => { const o = await apiSignup(request, { label: "ERX A11y" }); return { org: o, encId: (await signedVisit(request, o, true)).enc.id }; })();
      const { org, encId } = await a11y;
      const enc = { id: encId };
      await page.addInitScript(([l, th]) => {
        try {
          localStorage.setItem("cms_locale", l);
          document.cookie = `cms_locale=${l}; Path=/`;
          if (th === "dark") localStorage.setItem("cms-theme", JSON.stringify({ state: { themeId: "clinical-os-dark", persistDefault: true }, version: 0 }));
        } catch { /* storage unavailable */ }
      }, [lang, theme]);
      await signIn(page, org);
      await page.goto(`/encounters/${enc.id}`);
      await expect(page.getByTestId("signed-rx-actions")).toBeVisible({ timeout: 60_000 });
      await axeClean(page, '[data-testid="signed-rx-actions"]');
      await page.getByTestId("rx-cancel-open").click();
      await axeClean(page, '[data-testid="rx-cancel-dialog"]');
      await page.getByTestId("rx-cancel-code-OTHER").check();
      await page.getByTestId("rx-cancel-reason").fill(lang === "ar" ? "ملاحظة" : "A note");
      await page.getByTestId("rx-cancel-review").click();
      await expect(page.getByTestId("rx-cancel-dialog")).toHaveAttribute("data-step", "confirm");
      await axeClean(page, '[data-testid="rx-cancel-dialog"]');
    });
  }
});
