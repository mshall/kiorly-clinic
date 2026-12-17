#!/usr/bin/env node
/** Captures check-in, queue, reschedule edit, nursing observations and nurse-edition screens (synthetic local data, read-only: nothing is saved). */
import { chromium, newContext, login, shoot, writeManifest, byLabel, L, makeLog, BASE, root } from "./lib.mjs";
import { writeFileSync } from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
const locales = (args[args.indexOf("--locales") + 1] ?? "ar,en").split(",");
const log = makeLog();
const shots = [];
const browser = await chromium.launch();
for (const locale of locales) {
  const run = async (email, role, fn, name) => {
    const ctx = await newContext(browser, { locale });
    const page = await ctx.newPage(); page.setDefaultTimeout(15000);
    await log.run(name, locale, async () => { await login(page, email); await fn(page, (spec) => shoot(page, { locale, role, ...spec }).then((e) => shots.push(e))); });
    await ctx.close();
  };
  await run("frontdesk1.na@demo.kiorex.test", "receptionist", async (page, take) => {
    await page.goto(BASE + "/appointments/demo_a_na_nadia_50_3"); await page.waitForTimeout(2000);
    const card = page.getByText(L("frontDesk.quickCheckIn", locale)).first();
    await card.waitFor();
    await take({ id: "clinic.reception.check-in.1", route: "/appointments/:id", title: "Appointment detail with quick check-in card", targets: [{ locator: () => card, labelKey: "frontDesk.quickCheckIn" }] });
    await take({ id: "clinic.reception.check-in.2", route: "/appointments/:id", title: "Check-in button", targets: [{ locator: (p) => byLabel(p, "frontDesk.checkInButton", locale), labelKey: "frontDesk.checkInButton" }] });
    const starts = page.getByLabel(L("appointments.starts", locale)).first();
    await starts.waitFor();
    const v = await starts.inputValue(); const d = new Date(v); if (!isNaN(d)) { d.setDate(d.getDate() + 1); const pad = (n) => String(n).padStart(2, "0"); await starts.fill(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`); }
    await take({ id: "clinic.reception.reschedule.2", route: "/appointments/:id", title: "New Starts time entered, not yet saved", targets: [{ locator: () => starts, labelKey: "appointments.starts" }, { locator: (p) => byLabel(p, "common.save", locale), labelKey: "common.save" }] });
  }, "reception-checkin");
  await run("frontdesk1.na@demo.kiorex.test", "receptionist", async (page, take) => {
    await page.goto(BASE + "/front-desk/board"); await page.waitForTimeout(2500);
    await take({ id: "clinic.reception.manage-queue.1", route: "/front-desk/board", title: "Front desk board", targets: [{ locator: (p) => p.getByText(L("frontDesk.waitingQueue", locale)).first(), labelKey: "frontDesk.waitingQueue" }] });
  }, "reception-queue");
  await run("nurse.na@demo.kiorex.test", "nurse", async (page, take) => {
    await page.goto(BASE + "/encounters"); await page.waitForTimeout(2000);
    const draftRow = page.locator("table tbody tr").filter({ hasText: L("encounters.statusDraft", locale) }).first();
    await ((await draftRow.count()) ? draftRow : page.locator("table tbody tr").first()).click();
    await page.waitForTimeout(2500);
    await take({ id: "clinic.nursing.record-observations.1", route: "/encounters/:id", title: "Vitals card on a finalized visit (read-only state; no draft visit existed in the synthetic seed for this role)", targets: [{ locator: (p) => p.getByText(L("encounters.vitals", locale), { exact: true }).first(), labelKey: "encounters.vitals" }] });
  }, "nursing-vitals");
  await run("dispatch@nurse-demo.kiorly.test", "homeCareCoordinator", async (page, take) => {
    await page.goto(BASE + "/nurse/dispatch"); await page.waitForTimeout(2500);
    await take({ id: "nurse.coordinator.assign-visit.1", route: "/nurse/dispatch", title: "Dispatch", targets: [{ locator: (p) => p.getByText(L("nurse.dispatch.visits", locale), { exact: true }).first(), labelKey: "nurse.dispatch.visits" }] });
  }, "nurse-dispatch");
  await run("nurse1@nurse-demo.kiorly.test", "nurse", async (page, take) => {
    await page.goto(BASE + "/home-visits/today"); await page.waitForTimeout(2500);
    await take({ id: "nurse.today-route-check-in.1", route: "/home-visits/today", title: "Today route", targets: [{ locator: (p) => p.getByText(L("kx2.nextUp", locale), { exact: true }).first(), labelKey: "kx2.nextUp" }] });
  }, "nurse-today");
}
await browser.close();
writeManifest(shots);
writeFileSync(path.join(root, "Docs/guides/clinic/capture-log.more.json"), JSON.stringify(log.rows, null, 1));
console.log(JSON.stringify(log.rows.map((r) => [r.name ?? r.task, r.locale, r.ok ?? r.status, r.error?.slice(0, 120)])));
console.log("shots", shots.length, "privacy", shots.flatMap((s) => s.privacyFindings));
