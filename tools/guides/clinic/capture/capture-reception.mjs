#!/usr/bin/env node
/**
 * Captures the reception tasks (register/duplicate, book, reschedule, check-in, queue) against a local synthetic dataset.
 * usage: node capture-reception.mjs --locales ar,en,fr,es
 */
import { chromium, newContext, login, shoot, writeManifest, byLabel, L, makeLog, BASE, root } from "./lib.mjs";
import { writeFileSync } from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
const locales = (args[args.indexOf("--locales") + 1] ?? "ar,en").split(",");
const RECEPTION = "frontdesk1.na@demo.kiorly.test";
const log = makeLog();
const shots = [];
const browser = await chromium.launch();
for (const locale of locales) {
  const ctx = await newContext(browser, { locale });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const take = async (spec) => { const e = await shoot(page, { locale, role: "receptionist", ...spec }); shots.push(e); return e; };
  await login(page, RECEPTION);
  const dlgBtn = (p, key) => p.getByTestId("patient-phone-conflict-dialog").getByRole("button", { name: L(key, locale) }).or(p.getByTestId("patient-phone-conflict-dialog").getByRole("link", { name: L(key, locale) })).first();

  // ---- register patient + identity match + duplicate phone
  await log.run("register-patient", locale, async () => {
    await page.goto(BASE + "/patients"); await page.waitForSelector("table");
    await take({ id: "clinic.reception.register-patient.1", route: "/patients", title: "Patients list", targets: [{ locator: (p) => byLabel(p, "patients.newPatient", locale), labelKey: "patients.newPatient" }, { locator: (p) => p.getByPlaceholder(L("patients.searchPlaceholder", locale)), labelKey: "patients.searchPlaceholder" }] });
    await byLabel(page, "patients.newPatient", locale).click();
    await page.getByTestId("register-firstNameEn").waitFor();
    await take({ id: "clinic.reception.register-patient.2", route: "/patients (Register patient)", title: "Step 1 Identity", targets: [{ selector: "[data-testid=register-firstNameEn]", labelKey: "patients.firstNameEn" }, { selector: "[data-testid=register-firstNameAr]", labelKey: "patients.firstNameAr" }, { selector: "[data-testid=register-gender]", labelKey: "patients.gender" }, { selector: "[data-testid=create-wizard-continue]", labelKey: "patients.wizardNext" }] });
    await page.getByTestId("register-firstNameEn").fill("Hoda");
    await page.getByTestId("register-lastNameEn").fill("Mahmoud");
    await page.getByTestId("register-firstNameAr").fill("هدى");
    await page.getByTestId("register-lastNameAr").fill("محمود");
    await page.getByTestId("register-gender").selectOption({ index: 1 });
    await page.getByTestId("create-wizard-continue").click();
    await page.locator("#kx-af-7").fill("+201000001001");
    await page.getByTestId("identity-match-panel").getByText("NA-100001").waitFor();
    await take({ id: "clinic.reception.register-patient.3", route: "/patients (Register patient)", title: "Step 2 phone and possible existing patients", targets: [{ selector: "#kx-af-7", labelKey: "patients.phone" }, { selector: "[data-testid=identity-match-panel]", labelKey: "pid.match.title" }] });
  });
  await log.run("handle-duplicate", locale, async () => {
    await page.getByTestId("create-wizard-continue").click({ timeout: 4000 }).catch(() => {});
    const dlg = page.getByTestId("patient-phone-conflict-dialog");
    await dlg.waitFor({ timeout: 8000 });
    await take({ id: "clinic.reception.handle-duplicate.1", route: "/patients (phone conflict)", title: "Phone number already registered", targets: [{ selector: "[data-testid=patient-phone-conflict-dialog]", labelKey: "patients.phoneConflictTitle" }, { locator: (p) => dlgBtn(p, "patients.viewExistingPatient"), labelKey: "patients.viewExistingPatient" }, { locator: (p) => dlgBtn(p, "patients.phoneConflictChangeNumber"), labelKey: "patients.phoneConflictChangeNumber" }] });
    await dlgBtn(page, "patients.phoneConflictChangeNumber").click();
  });
  await log.run("duplicates-page", locale, async () => {
    await page.goto(BASE + "/patients/duplicates"); await page.waitForTimeout(1800);
    await take({ id: "clinic.reception.handle-duplicate.2", route: "/patients/duplicates", title: "Duplicate patients", targets: [{ locator: (p) => p.getByRole("heading", { name: L("patients.duplicatesTitle", locale) }), labelKey: "patients.duplicatesTitle" }] });
  });

  // ---- book appointment
  await log.run("book-appointment", locale, async () => {
    await page.goto(BASE + "/appointments"); await page.waitForSelector("table");
    await take({ id: "clinic.reception.book-appointment.1", route: "/appointments", title: "Appointments list", targets: [{ locator: (p) => byLabel(p, "appointments.showBook", locale), labelKey: "appointments.showBook" }] });
    await byLabel(page, "appointments.showBook", locale).click();
    await page.waitForTimeout(1200);
    await take({ id: "clinic.reception.book-appointment.2", route: "/appointments (New appointment)", title: "Step 1 People and clinic", targets: [{ locator: (p) => p.getByText(L("appointments.existingPatient", locale)).first(), labelKey: "appointments.existingPatient" }, { locator: (p) => p.getByText(L("appointments.newPatientBooking", locale)).first(), labelKey: "appointments.newPatientBooking" }] });
  });

  // ---- reschedule + cancel (appointment detail)
  await log.run("reschedule", locale, async () => {
    await page.goto(BASE + "/appointments/demo_a_na_nadia_50_3"); await page.waitForTimeout(2000);
    const starts = page.getByLabel(L("appointments.starts", locale)).first();
    await starts.waitFor();
    await take({ id: "clinic.reception.reschedule.1", route: "/appointments/:id", title: "Appointment detail: Starts and Ends", targets: [{ locator: () => starts, labelKey: "appointments.starts" }, { locator: (p) => p.getByLabel(L("appointments.ends", locale)).first(), labelKey: "appointments.ends" }, { locator: (p) => byLabel(p, "common.save", locale), labelKey: "common.save" }] });
  });
  await ctx.close();
}
await browser.close();
writeManifest(shots);
writeFileSync(path.join(root, "Docs/guides/clinic/capture-log.reception.json"), JSON.stringify(log.rows, null, 1));
console.log(JSON.stringify(log.rows, null, 0));
console.log("shots", shots.length, "privacy findings", shots.flatMap((s) => s.privacyFindings));
