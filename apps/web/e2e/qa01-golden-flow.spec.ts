import { expect, test } from "@playwright/test";
import {
  assertDoctorRevenueUi,
  bookAppointmentViaApi,
  expectAppointmentOnReceptionList,
  fetchAppointmentMeta,
  runGoldenFlowViaApi,
} from "./golden-flow-helpers";
import { login } from "./helpers";

const j01Reception = "receptionist.hel@drahmedshall.com";
const j01Physician = "physician.hel@drahmedshall.com";
const j01FlowActors = {
  receptionistEmail: j01Reception,
  physicianEmail: j01Physician,
  adminEmail: "admin@drahmedshall.com",
};

test.describe.configure({ mode: "serial" });

test.describe("QA-01 golden flow (EN)", () => {
  test("book → InstaPay check-in → visit → Rx → split pay → cash close → doctor revenue", async ({
    page,
    request,
  }) => {
    const result = await runGoldenFlowViaApi(request, {
      receptionistEmail: "receptionist.hel@drahmedshall.com",
      physicianEmail: "physician.hel@drahmedshall.com",
      adminEmail: "admin@drahmedshall.com",
      financeEmail: "finance@drahmedshall.com",
    });

    await login(page, "receptionist.hel@drahmedshall.com");
    await page.goto(`/appointments/${result.appointmentId}`);
    await expect(
      page.getByText(/completed|checked in|visit flow|WAITING|تم|مكتمل/i).first(),
    ).toBeVisible({ timeout: 60_000 });

    await assertDoctorRevenueUi(page, "physician.hel@drahmedshall.com", result.encounterId);
  });
});

test.describe("QA-01 golden flow — Lite owner-physician", () => {
  test.skip(
    process.env.SEED_PILOT_TENANTS !== "true" && process.env.KIORLY_ENV !== "staging",
    "Set SEED_PILOT_TENANTS=true for Lite pilot E2E",
  );

  test("lite pilot: same clinical + money path", async ({ page, request }) => {
    const result = await runGoldenFlowViaApi(request, {
      receptionistEmail: "sales-lite+reception@pilot.kiorly.com",
      physicianEmail: "sales-lite+physician@pilot.kiorly.com",
      adminEmail: "sales-lite@pilot.kiorly.com",
      checkInInstaPay: true,
    });
    expect(result.encounterId).toBeTruthy();
    await assertDoctorRevenueUi(
      page,
      "sales-lite+physician@pilot.kiorly.com",
      result.encounterId,
      "sales-lite@pilot.kiorly.com",
    );
  });
});

test.describe("QA-01 golden flow — Kiorly marketplace booking with deposit", () => {
  test("marketplace-sourced booking with scheduled InstaPay deposit", async ({ request }) => {
    const result = await runGoldenFlowViaApi(request, {
      receptionistEmail: j01Reception,
      physicianEmail: j01Physician,
      bookingSource: "KIOREX_MARKETPLACE",
      scheduledDeposit: true,
    });
    expect(result.appointmentId).toBeTruthy();
  });
});

/**
 * V6-013 (reception browser L4) / V6-014 (reload-equivalent list persistence toward J01).
 * API path: kx04-marketplace-booking.integration.test.ts (hold → confirm → AppointmentsService.list).
 * Local Clinic-only gap: synthetic KIOREX_MARKETPLACE appointment via staff API, not cross-product marketplace stack.
 */
test.describe("J01 — V6-013/014 reception list (Clinic browser, local demo seed)", () => {
  test("receptionist opens /appointments and the list API succeeds", async ({ page }) => {
    await login(page, j01Reception);
    const listRes = page.waitForResponse(
      (r) => r.url().includes("/api/v1/appointments?") && r.request().method() === "GET",
    );
    await page.goto("/appointments");
    expect((await listRes).ok(), "appointments list API").toBeTruthy();
    await expect(page.locator("h1")).toContainText(/appointments|المواعيد/i);
    await expect(page.locator("tbody tr[role='link']").first()).toBeVisible({ timeout: 30_000 });
  });

  test("marketplace-sourced booking appears on the reception list and survives a hard reload", async ({
    page,
    request,
  }) => {
    const booked = await bookAppointmentViaApi(request, {
      ...j01FlowActors,
      bookingSource: "KIOREX_MARKETPLACE",
    });
    const meta = await fetchAppointmentMeta(request, j01Reception, booked.appointmentId);
    expect(meta.bookingSource).toBe("KIOREX_MARKETPLACE");
    expect(meta.patientMrn).toBeTruthy();

    await login(page, j01Reception);
    await expectAppointmentOnReceptionList(page, {
      appointmentId: booked.appointmentId,
      patientMrn: meta.patientMrn!,
    });

    await page.reload({ waitUntil: "domcontentloaded" });
    await expectAppointmentOnReceptionList(page, {
      appointmentId: booked.appointmentId,
      patientMrn: meta.patientMrn!,
    });
  });

  test("front-desk board loads for receptionist after marketplace booking seed", async ({ page, request }) => {
    await bookAppointmentViaApi(request, { ...j01FlowActors, bookingSource: "KIOREX_MARKETPLACE" });
    await login(page, j01Reception);
    const boardRes = page.waitForResponse(
      (r) => r.url().includes("/api/v1/front-desk/board") && r.request().method() === "GET",
    );
    await page.goto("/front-desk/board");
    expect((await boardRes).ok(), "front-desk board API").toBeTruthy();
    await expect(page.locator("h1")).toContainText(/live clinic board|front desk|الاستقبال|لوحة/i, { timeout: 30_000 });
  });
});

test.describe("QA-01 golden flow (Arabic UI)", () => {
  test.use({ locale: "ar-EG" });

  test("AR shell after full API golden path", async ({ page, request }) => {
    await runGoldenFlowViaApi(request, {
      receptionistEmail: "receptionist.hel@drahmedshall.com",
      physicianEmail: "physician.hel@drahmedshall.com",
    });

    await login(page, "physician.hel@drahmedshall.com", "demo");
    await page.goto("/encounters");
    await expect(page.locator("h1")).toContainText(/اللقاءات|encounters/i, { timeout: 60_000 });
  });
});