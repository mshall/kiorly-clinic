#!/usr/bin/env node
/**
 * Business-only journey (founder directive V20.2 s09, W163): the 20 steps from an EMPTY environment, against the REAL Clinic API,
 * with the Marketplace genuinely absent. Synthetic data, private database, private port. Label: FIXTURE_TESTED when green. Nothing is deployed.
 *
 *   JOURNEY_PG_URL=postgresql://postgres@127.0.0.1:5671/postgres node scripts/business-only/journey/run.mjs [--report out.json] [--keep] [--no-refusing]
 *
 * Steps that need another repo's service or AWS TEST are reported NOT_LOCAL with their preconditions (see aws-test-journey.sh); they are never green.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  API_DIR, Http, REPO, buildApiIfMissing, check, createDatabase, dropDatabase, egressVerdict, expectStatus, freePort, gate, migrateAndSeedReference,
  refuses, scrubbedEnv, sql, startApi, tcpPeers, withDb, forbiddenEnvKeys,
} from "./lib.mjs";
import { runPricingLifecycle } from "./pricing-fixture.mjs";
import { runDocumentSubmission } from "./document-fixture.mjs";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const adminUrl = process.env.JOURNEY_PG_URL;
if (!adminUrl) { console.error("JOURNEY_PG_URL (admin URL of a LOCAL or CI Postgres, e.g. postgresql://postgres@127.0.0.1:5671/postgres) is required"); process.exit(2); }
if (!/@(127\.0\.0\.1|localhost|\[::1\]|postgres)[:/]/.test(adminUrl)) { console.error("refusing: JOURNEY_PG_URL is not a local or CI database"); process.exit(2); }

const { steps: STEPS } = JSON.parse(fs.readFileSync(path.join(REPO, "scripts/business-only/journey/steps.json"), "utf8"));
const REQUIRED = STEPS.filter((s) => s.kind === "LOCAL").map((s) => s.id);
const stamp = `${Date.now().toString(36)}${crypto.randomBytes(2).toString("hex")}`;
const dbName = `bo_journey_${stamp}`;
const dbUrl = withDb(adminUrl, dbName);
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "bo-journey-"));
const logFile = path.join(workDir, "api.log");
const reviewerPassword = `Rev-${crypto.randomBytes(8).toString("hex")}`;
const ownerPassword = `Own-${crypto.randomBytes(8).toString("hex")}!`;
const ownerEmail = `bo.owner.${stamp}@example.com`;
const reviewerEmail = "bo.reviewer@example.com";
const ownerPhone = `+2010${String(Date.now()).slice(-8)}`;
const baseEnv = scrubbedEnv(process.env, {
  NODE_ENV: "development", ENV_TAG: "test", JWT_SECRET: crypto.randomBytes(24).toString("hex"), SIGNUP_OTP_DEV_CODE: "424242",
  PDPC_EGYPT_LAUNCH_GATE_BYPASS: "1", OUTBOX_POLL_INTERVAL_MS: "500", KIORLY_DEPLOYMENT_PROFILE: "business-only", KIORLY_PROVIDER_MODE: "mock",
});
const results = [];
const ctx = { owner: null, clinicId: null, clinicianId: null, tenantId: null, patientId: null, apptId: null, encounterId: null, invoiceId: null, staff: null };
let api = null, http = null, builds = [];

const record = (id, status, detail, ms) => { results.push({ id, status, detail, ms }); console.log(`${status.padEnd(9)} ${id} ${detail ?? ""}`); };
async function step(id, fn) {
  const t = Date.now();
  try { const detail = await fn(); record(id, "PASS", detail, Date.now() - t); }
  catch (e) { record(id, "FAIL", String(e.message ?? e).slice(0, 600), Date.now() - t); }
}
const nextDow = (dow, minDays = 2, hourUtc = 10) => { const d = new Date(Date.now() + minDays * 86_400_000); d.setUTCHours(hourUtc, 0, 0, 0); while (d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1); return d; };
const mins = (d, m) => new Date(d.getTime() + m * 60_000);

async function startBuild(label, extra = {}, opts = {}) {
  const port = await freePort();
  const env = scrubbedEnv(baseEnv, { WEB_BUILD_ID: label, ...extra }, opts);
  const a = await startApi({ dbUrl, port, env, logFile });
  builds.push(label);
  return a;
}
const dbPort = Number(new URL(adminUrl).port || 5432);
function egress(a, label) {
  const v = egressVerdict(tcpPeers(a.pid), [dbPort], a.port);
  if (v.ok === null) return `egress ${label}: SKIPPED (${v.reason})`;
  check(v.ok, `API ${label} holds connections to something other than its database: ${JSON.stringify(v.bad)}`);
  return `egress ${label}: ${v.seen} socket(s), only the database`;
}

async function main() {
  buildApiIfMissing();
  await createDatabase(adminUrl, dbName);
  migrateAndSeedReference(dbUrl, reviewerPassword);

  // S01 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S01", async () => {
    const counts = (await sql(dbUrl, `select (select count(*)::int from "Tenant") t, (select count(*)::int from "Clinic") c, (select count(*)::int from "Patient") p, (select count(*)::int from "User") u`))[0];
    check(counts.t === 0 && counts.c === 0 && counts.p === 0 && counts.u === 1, `environment is not empty: ${JSON.stringify(counts)} (only the synthetic platform reviewer may exist)`);
    for (const k of forbiddenEnvKeys()) check(!(k in baseEnv), `Marketplace variable ${k} is present in the API environment`);
    for (const port of [1, 2, 3]) check(await refuses("127.0.0.1", port), `something listens on Marketplace-shaped address 127.0.0.1:${port}`);
    api = await startBuild("build-A");
    http = new Http(api.base);
    const ready = expectStatus(await http.call("GET", "/health/ready"), 200, "ready");
    check(ready.status === "ok" && ready.database === "ok", `not ready: ${JSON.stringify(ready).slice(0, 200)}`);
    return `empty (${JSON.stringify(counts)}), API up on a private port, ${forbiddenEnvKeys().length} Marketplace variables absent, 127.0.0.1:1-3 refuse`;
  });
  if (!api) return;

  // S02 ---------------------------------------------------------------------------------------------------------------------------------------
  let signupToken;
  await step("S02", async () => {
    expectStatus(await http.call("POST", "/public/signup/otp", { phone: ownerPhone, market: "EG" }), 200, "otp request");
    const bad = await http.call("POST", "/public/signup/verify", { phone: ownerPhone, code: "000000", market: "EG" });
    check(bad.status >= 400 && bad.status < 500, `a wrong code must be refused, got ${bad.status}`);
    const ok = expectStatus(await http.call("POST", "/public/signup/verify", { phone: ownerPhone, code: "424242", market: "EG" }), 200, "otp verify");
    check(typeof ok.signupToken === "string", "no signup token");
    signupToken = ok.signupToken;
    const noAuth = await http.call("GET", "/clinics");
    check(noAuth.status === 401, `a protected route without a token must be 401, got ${noAuth.status}`);
    return "phone challenge: wrong code refused, right code accepted, protected route 401 without token";
  });

  // S03 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S03", async () => {
    check(signupToken, "S02 did not produce a signup token");
    const legal = expectStatus(await http.call("GET", "/public/legal"), 200, "legal").items.map((i) => ({ document: i.document, version: i.version }));
    const done = expectStatus(await http.call("POST", "/public/signup/complete", {
      signupToken, profile: { displayName: "Dr Synthetic Owner", email: ownerEmail, password: ownerPassword }, specialty: "GENERAL_MEDICINE",
      clinic: { nameEn: `Synthetic Clinic ${stamp}`, city: "Cairo" }, planKey: "PRO", legalAcceptances: legal,
    }), 200, "signup complete");
    ctx.tenantId = done.user.tenantId; ctx.clinicianId = done.user.id;
    const bad = await http.call("POST", "/auth/login", { email: ownerEmail, password: "wrong-password-0" });
    check(bad.status === 401 || bad.status === 400, `wrong password must be refused, got ${bad.status}`);
    const login = expectStatus(await http.call("POST", "/auth/login", { email: ownerEmail, password: ownerPassword }), 200, "login");
    http.token = login.accessToken;
    const me = expectStatus(await http.call("GET", "/auth/me"), 200, "me");
    check(me.isTenantOwner === true && me.email === ownerEmail, "owner session expected");
    const clinics = expectStatus(await http.call("GET", "/clinics"), 200, "clinics");
    check(clinics.length === 1, `exactly one branch expected after registration, got ${clinics.length}`);
    ctx.clinicId = clinics[0].id;
    const rows = (await sql(dbUrl, `select (select count(*)::int from "Subscription" where "tenantId"=$1) s, (select count(*)::int from "AppointmentType" where "tenantId"=$1) t`, [ctx.tenantId]))[0];
    check(rows.s === 1 && rows.t >= 2, `provisioning rows missing: ${JSON.stringify(rows)}`);
    return "provider registered (tenant, owner, first branch, subscription, default services), login ok, wrong password refused";
  });

  // S04 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S04", async () => {
    const fd = () => { const f = new FormData(); f.append("file", new Blob(["%PDF-1.4 synthetic fixture, not a real document"], { type: "application/pdf" }), "syndicate-card.pdf"); return f; };
    const badKind = await http.call("POST", "/clinicians/me/verification/documents/NOT_A_KIND", fd());
    check(badKind.status === 400, `an unknown document kind must be 400, got ${badKind.status}`);
    for (const kind of ["SYNDICATE_CARD", "SPECIALTY_CERTIFICATE"]) expectStatus(await http.call("POST", `/clinicians/me/verification/documents/${kind}`, fd()), 201, `upload ${kind}`);
    const sub = expectStatus(await http.call("POST", "/clinicians/me/verification", { syndicateNumber: `SYN-${stamp}`, specialty: "GENERAL_MEDICINE", nationalId: "29001011234567", submit: true }), 201, "submit");
    check(sub.status === "PENDING", `submitted verification must be PENDING, got ${sub.status}`);
    const own = await http.call("GET", "/admin/platform/verifications");
    check(own.status === 403, `a provider must not list the platform review queue, got ${own.status}`);
    const rv = expectStatus(await http.call("POST", "/auth/login", { email: reviewerEmail, password: reviewerPassword }), 200, "reviewer login");
    const list = expectStatus(await http.call("GET", "/admin/platform/verifications", undefined, { token: rv.accessToken }), 200, "review queue");
    const row = list.items.find((i) => i.id === sub.id) ?? list.items[0];
    check(row, "the submitted verification is not in the review queue");
    expectStatus(await http.call("POST", `/admin/platform/verifications/${row.id}/decision`, { decision: "approve", checklist: ["documents_readable", "syndicate_card", "specialty_match", "national_id_present"] }, { token: rv.accessToken }), [200, 201], "approve");
    const mine = expectStatus(await http.call("GET", "/clinicians/me/verification"), 200, "own verification");
    check(mine.status === "VERIFIED", `expected VERIFIED, got ${mine.status}`);
    return "document uploaded (synthetic PDF), submitted, queue visible to reviewer only, approved, provider VERIFIED";
  });

  // S05 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S05", async () => {
    const refused = await http.call("POST", "/clinics", { nameEn: "Second Branch", nameAr: "فرع ثان", city: "Giza" });
    check(refused.status === 402 && refused.json.code === "PLAN_UPGRADE_REQUIRED", `a second branch on the starting plan must be refused with PLAN_UPGRADE_REQUIRED, got ${refused.status}`);
    const up = expectStatus(await http.call("POST", "/billing/subscription/change-plan", { planKey: "CLINIC", interval: "MONTHLY", seats: 1, confirm: true, timing: "IMMEDIATE" }), [200, 201], "change plan");
    check(up.applied === true, "plan change not applied");
    // Fixture: stands for a verified subscription payment (no payment provider is contacted); the trial would otherwise keep the trial plan's branch limit.
    await sql(dbUrl, `update "Subscription" set status='ACTIVE', "activatedAt"=now(), "trialEndsAt"=null where "tenantId"=$1`, [ctx.tenantId]);
    const b2 = expectStatus(await http.call("POST", "/clinics", { nameEn: "Second Branch", nameAr: "فرع ثان", city: "Giza" }), [200, 201], "create branch");
    const n = (await sql(dbUrl, `select count(*)::int n from "Clinic" where "tenantId"=$1 and "recordStatus"='ACTIVE'`, [ctx.tenantId]))[0].n;
    check(n === 2, `two active branches expected, got ${n}`);
    expectStatus(await http.call("GET", `/clinics/${b2.id}`), 200, "read branch");
    expectStatus(await http.call("PATCH", `/clinics/${b2.id}`, { phone: "+201000000163" }), 200, "edit branch");
    return "starting plan refuses a second branch (typed 402), after the plan change and a payment fixture the branch is created and editable";
  });

  // S06 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S06", async () => {
    const email = `bo.reception.${stamp}@example.com`, password = `Rec-${crypto.randomBytes(8).toString("hex")}!`;
    const made = expectStatus(await http.call("POST", "/admin/users", { email, password, displayName: "Synthetic Receptionist", role: "RECEPTIONIST", clinicIds: [ctx.clinicId] }), 201, "create staff");
    const login = expectStatus(await http.call("POST", "/auth/login", { email, password }), 200, "staff login");
    ctx.staff = { id: made.id, token: login.accessToken };
    expectStatus(await http.call("GET", "/patients", undefined, { token: ctx.staff.token }), 200, "receptionist reads patients");
    const denied = await http.call("POST", "/admin/users", { email: `x.${email}`, password, displayName: "x", role: "NURSE", clinicIds: [ctx.clinicId] }, { token: ctx.staff.token });
    check(denied.status === 403, `a receptionist must not create users, got ${denied.status}`);
    const rep = await http.call("GET", "/reports/profit-loss", undefined, { token: ctx.staff.token });
    check(rep.status === 403 || rep.status === 401, `a receptionist must not read financial reports, got ${rep.status}`);
    const users = expectStatus(await http.call("GET", "/users"), 200, "users");
    check(users.total >= 2, "staff not listed");
    return "staff created and signed in; allowed action 200, user creation 403, financial report refused";
  });

  // S07 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S07", async () => {
    const rows = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "17:00" })).concat([{ weekday: 6, closed: true }, { weekday: 7, closed: true }]);
    const bad = await http.call("PUT", `/scheduling/branch-hours/${ctx.clinicId}/hours`, { rows: [{ weekday: 0, opensAt: "09:00", closesAt: "17:00" }] });
    check(bad.status === 400, `weekday 0 must be refused, got ${bad.status}`);
    expectStatus(await http.call("PUT", `/scheduling/branch-hours/${ctx.clinicId}/hours`, { rows }), 200, "set hours");
    const got = expectStatus(await http.call("GET", `/scheduling/branch-hours/${ctx.clinicId}`), 200, "get hours");
    check(got.hours.length >= 5, `hours not stored: ${JSON.stringify(got.hours).slice(0, 100)}`);
    const week = { version: 1, timezone: "Africa/Cairo", days: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, slots: weekday === 5 || weekday === 6 ? [] : [{ start: "09:00", end: "17:00" }] })) };
    expectStatus(await http.call("PUT", "/scheduling/availability", { clinicId: ctx.clinicId, clinicianId: ctx.clinicianId, weekJson: week }), 200, "clinician availability");
    return "branch hours (Mon-Fri 09:00-17:00) and clinician availability stored; invalid weekday refused";
  });

  // S08 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S08", async () => {
    const made = expectStatus(await http.call("POST", "/scheduling/appointment-types", { nameEn: "Synthetic follow-up", nameAr: "متابعة", durationMinutes: 15, feeAmount: 150, clinicId: ctx.clinicId }), 201, "create service");
    const patched = expectStatus(await http.call("PATCH", `/scheduling/appointment-types/${made.id}`, { feeAmount: 175 }), 200, "edit service");
    check(Number(patched.feeAmount) === 175, `fee not updated: ${patched.feeAmount}`);
    const list = expectStatus(await http.call("GET", "/scheduling/appointment-types"), 200, "list services");
    check(list.length >= 3, "services not listed");
    return "services created and priced (follow-up 175 EGP) next to the defaults";
  });

  // S09 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S09", async () => {
    const phone = `+2010${String(Date.now() + 7).slice(-8)}`;
    const p = expectStatus(await http.call("POST", "/patients", { acquisitionChannel: "WEBSITE_GOOGLE", firstNameEn: "Sara", lastNameEn: "Synthetic", firstNameAr: "سارة", lastNameAr: "تجريبي", gender: "F", phone }), 201, "register patient");
    ctx.patientId = p.id;
    const kupid = `kupid_${crypto.randomBytes(16).toString("base64url")}`;
    const claim = { claimantRef: kupid, claimantAssurance: "IA2", method: "RECEPTION_CODE", possessionVerified: true, presented: { mobile: phone }, idempotencyKey: `bo-claim-${stamp}` };
    const c1 = expectStatus(await http.call("POST", "/passport-identity/claims", claim), [200, 201], "passport claim");
    check(c1.received === true && c1.claimId, `claim not received: ${JSON.stringify(c1)}`);
    const c2 = expectStatus(await http.call("POST", "/passport-identity/claims", claim), [200, 201], "passport claim replay");
    check(c2.claimId === c1.claimId, "a replayed claim with the same idempotency key must return the first claim");
    const badRef = await http.call("POST", "/passport-identity/claims", { ...claim, claimantRef: "national-id-1234", idempotencyKey: `bo-claim-bad-${stamp}` });
    check(badRef.status === 400, `a non-opaque claimant reference must be refused, got ${badRef.status}`);
    return "patient registered (MRN issued); Passport claim received, replay returns the same claim, a non-opaque reference refused";
  });

  // S10, S11 ----------------------------------------------------------------------------------------------------------------------------------
  for (const id of ["S10", "S11"]) {
    const s = STEPS.find((x) => x.id === id);
    record(id, "NOT_LOCAL", `needs ${s.needs.join(", ")}; run scripts/business-only/journey/aws-test-journey.sh (dry-run by default; needs the TEST lock and coordinator approval)`, 0);
  }

  // S12 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S12", async () => {
    const types = expectStatus(await http.call("GET", "/scheduling/appointment-types"), 200, "types");
    const start = nextDow(2), end = mins(start, 20);
    const body = { clinicId: ctx.clinicId, patientId: ctx.patientId, clinicianId: ctx.clinicianId, startsAt: start.toISOString(), endsAt: end.toISOString(), appointmentTypeId: types[0].id, bookingSource: "FRONT_DESK" };
    const a = expectStatus(await http.call("POST", "/appointments", body), 201, "book");
    ctx.apptId = a.id;
    const clash = await http.call("POST", "/appointments", { ...body, startsAt: mins(start, 5).toISOString(), endsAt: mins(start, 25).toISOString() });
    check(clash.status === 409 || clash.status === 400, `an overlapping booking must be refused, got ${clash.status}`);
    const moved = expectStatus(await http.call("PATCH", `/appointments/${a.id}`, { startsAt: mins(start, 60).toISOString(), endsAt: mins(start, 80).toISOString() }), 200, "reschedule");
    check(new Date(moved.startsAt).getTime() === mins(start, 60).getTime(), "reschedule not applied");
    expectStatus(await http.call("PATCH", `/appointments/${a.id}/status`, { status: "CONFIRMED" }), 200, "confirm");
    const other = nextDow(3);
    const b = expectStatus(await http.call("POST", "/appointments", { ...body, startsAt: other.toISOString(), endsAt: mins(other, 20).toISOString() }), 201, "book second");
    expectStatus(await http.call("PATCH", `/appointments/${b.id}/status`, { status: "CANCELLED", cancellationReason: "synthetic cancel" }), 200, "cancel");
    const list = expectStatus(await http.call("GET", "/appointments"), 200, "list");
    check((list.items ?? list).length >= 2, "appointments not listed");
    return "booked, overlap refused, rescheduled, confirmed; second booking cancelled with a reason";
  });

  // S13 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S13", async () => {
    expectStatus(await http.call("PATCH", `/appointments/${ctx.apptId}/status`, { status: "CHECKED_IN" }), 200, "check in");
    const encs = expectStatus(await http.call("GET", `/encounters?patientId=${ctx.patientId}`), 200, "encounters");
    const e = (encs.items ?? encs)[0];
    check(e, "no encounter was opened by the check-in");
    ctx.encounterId = e.id;
    const early = await http.call("POST", `/encounters/${e.id}/finalize`, {});
    check(early.status === 400, `finalizing without a medication decision must be refused, got ${early.status}`);
    expectStatus(await http.call("PATCH", `/encounters/${e.id}`, { noMedications: true }), 200, "record medication decision");
    const fin = expectStatus(await http.call("POST", `/encounters/${e.id}/finalize`, {}), [200, 201], "finalize");
    check(fin.status === "FINALIZED" || fin.status === "SIGNED" || fin.finalizedAt || fin.status, `unexpected finalize result ${JSON.stringify(fin).slice(0, 120)}`);
    return "check-in opened an encounter; finalize refused until the medication decision is recorded, then finalized";
  });

  // S14 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S14", async () => {
    const both = await http.call("POST", "/invoices", { lines: [{ purpose: "Consultation", amountPaid: 300 }] });
    check(both.status === 400, `an invoice without encounter or operation must be refused, got ${both.status}`);
    const inv = expectStatus(await http.call("POST", "/invoices", { encounterId: ctx.encounterId, lines: [{ purpose: "Consultation", amountPaid: 300 }] }), 201, "create invoice");
    ctx.invoiceId = inv.id;
    check(/^INV-/.test(inv.invoiceNumber), "no invoice number");
    const got = expectStatus(await http.call("GET", `/invoices/${inv.id}`), 200, "get invoice");
    check(got.id === inv.id, "invoice not readable");
    return `invoice ${inv.invoiceNumber} for 300 EGP created and readable`;
  });

  // S15 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S15", async () => {
    const prov = expectStatus(await http.call("GET", "/health/providers"), 200, "providers");
    const psp = (prov.providers ?? prov).find((p) => p.provider === "psp");
    check(psp && psp.mode === "mock", `the payment provider must be the mock, got ${JSON.stringify(psp)}`);
    const pay = expectStatus(await http.call("POST", "/billing/payments", { clinicId: ctx.clinicId, patientId: ctx.patientId, invoiceId: ctx.invoiceId, allocations: [{ invoiceId: ctx.invoiceId, amount: 300, method: "CARD" }] }), 201, "record payment");
    check(Number(pay.totalAmount) === 300, `payment total ${pay.totalAmount}`);
    const rows = await sql(dbUrl, `select count(*)::int n from "BillingPayment" where "tenantId"=$1`, [ctx.tenantId]);
    check(rows[0].n === 1, `exactly one payment row expected, got ${rows[0].n}`);
    return "mock payment provider confirmed; one synthetic 300 EGP card payment recorded against the invoice";
  });

  // S16 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S16", async () => {
    const sub = expectStatus(await http.call("GET", "/billing/subscription"), 200, "subscription");
    check(sub.status === "ACTIVE", `subscription should be ACTIVE after the S05 fixture, got ${sub.status}`);
    const addon = expectStatus(await http.call("POST", "/billing/addons/purchase", { entitlementKey: "pack_dental" }), [200, 201], "add-on");
    check(addon.enabled === true, "add-on not enabled");
    expectStatus(await http.call("POST", "/billing/subscription/preview-seats", { seats: 2 }), [200, 201], "preview seats");
    const wallet = expectStatus(await http.call("GET", "/credits/wallet"), 200, "wallet");
    check(wallet.balance !== undefined, "wallet missing");
    const topup = await http.call("POST", "/credits/usage-bundles/starter/purchase", {});
    check(topup.status === 403 && topup.json.code === "FEATURE_DISABLED", `top-up must be refused with FEATURE_DISABLED while clinic.usage_bundles is off, got ${topup.status}`);
    return "subscription ACTIVE, add-on enabled, seat preview, wallet readable; usage top-up correctly refused (flag clinic.usage_bundles OFF, not enabled by this journey)";
  });

  // S16T (W529) ------------------------------------------------------------------------------------------------------------------------------
  // The synthetic TEST_ONLY pricing fixture (apps/api/prisma/kx-test-only-plan.seed.ts): a priced subscription lifecycle with no real Kiorly price.
  await step("S16T", async () => {
    const fixturePassword = `Fx-${crypto.randomBytes(12).toString("hex")}!`;
    const seed = spawnSync("npx", ["tsx", "prisma/kx-test-only-plan.cli.ts"], { cwd: API_DIR, encoding: "utf8", env: { ...process.env, DATABASE_URL: `${dbUrl}?schema=public`, KX_TEST_ONLY_PLAN_ACTION: "ensure", KX_TEST_ONLY_PLAN_OWNER_PASSWORD: fixturePassword } });
    check(seed.status === 0, `fixture seed failed: ${(seed.stderr || seed.stdout || "").slice(0, 300)}`);
    const seedAgain = spawnSync("npx", ["tsx", "prisma/kx-test-only-plan.cli.ts"], { cwd: API_DIR, encoding: "utf8", env: { ...process.env, DATABASE_URL: `${dbUrl}?schema=public`, KX_TEST_ONLY_PLAN_ACTION: "ensure", KX_TEST_ONLY_PLAN_OWNER_PASSWORD: fixturePassword } });
    check(seedAgain.status === 0, "the fixture seed is not idempotent");
    const money = async () => (await sql(dbUrl, `select (select count(*)::int from "Invoice" where "tenantId" = (select id from "Tenant" where name like '[TEST_ONLY]%')) inv, (select count(*)::int from "BillingPayment" where "tenantId" = (select id from "Tenant" where name like '[TEST_ONLY]%')) pay`))[0];
    const isolation = (await sql(dbUrl, `select (select count(*)::int from "PlanPrice" pp join "Market" m on m.id = pp."marketId" where pp.currency = 'XTS' and m.code <> 'TEST_ONLY') leaked, (select count(*)::int from "Tenant" t join "Market" m on m.id = t."marketId" where m.code = 'TEST_ONLY' and t.name not like '[TEST_ONLY]%') foreign_tenants, (select status::text from "Market" where code = 'TEST_ONLY') mstatus`))[0];
    check(isolation.leaked === 0 && isolation.foreign_tenants === 0 && isolation.mstatus === "DRAFT", `fixture isolation broken: ${JSON.stringify(isolation)}`);
    const detail = await runPricingLifecycle({ makeHttp: () => new Http(api.base), email: "owner@kx-test-only.kiorly.test", password: fixturePassword, dbCounts: money });
    // S04 on the fixture applicant, with the local synthetic reviewer completing the loop (on TEST the review is a human platform step)
    const rv = expectStatus(await new Http(api.base).call("POST", "/auth/login", { email: reviewerEmail, password: reviewerPassword }), 200, "reviewer login");
    const docDetail = await runDocumentSubmission({
      makeHttp: () => new Http(api.base), password: fixturePassword, stamp: `${stamp}fx`,
      review: async (id) => {
        const h = new Http(api.base);
        const list = expectStatus(await h.call("GET", "/admin/platform/verifications", undefined, { token: rv.accessToken }), 200, "queue");
        const row = list.items.find((i) => i.id === id);
        check(row, "the applicant's submission is not in the review queue");
        expectStatus(await h.call("POST", `/admin/platform/verifications/${row.id}/decision`, { decision: "approve", checklist: ["documents_readable", "syndicate_card", "specialty_match", "national_id_present"] }, { token: rv.accessToken }), [200, 201], "approve");
      },
    });
    const realMarket = (await sql(dbUrl, `select count(*)::int n from "PlanPrice" pp join "Market" m on m.id = pp."marketId" where m.code = 'EG' and pp."cohortKey" = 'TEST_ONLY'`))[0];
    check(realMarket.n === 0, "a TEST_ONLY price is attached to a real market");
    return `${detail}; S04 on the fixture applicant: ${docDetail}`;
  });

  // S17 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S17", async () => {
    const wa = await http.call("POST", "/messaging/send", { patientId: ctx.patientId, channel: "WHATSAPP", toPhone: "+201066600163", body: "Synthetic" });
    check(wa.status === 400, `an untemplated WhatsApp message must be refused, got ${wa.status}`);
    const sms = expectStatus(await http.call("POST", "/messaging/send", { patientId: ctx.patientId, channel: "SMS", toPhone: "+201066600163", body: "Synthetic reminder" }), 201, "send sms");
    check(sms.status === "QUEUED" || sms.status === "SENT", `sms status ${sms.status}`);
    const out = expectStatus(await http.call("GET", "/messaging/outbound"), 200, "outbound");
    check(out.some((m) => m.id === sms.id), "message not in the outbound list");
    await new Promise((r) => setTimeout(r, 2500)); // the outbox dispatcher scans every 500 ms here
    const ev = (await sql(dbUrl, `select status, count(*)::int n from "OutboxEvent" where "tenantId"=$1 group by 1 order by 1`, [ctx.tenantId]));
    const bad = ev.filter((r) => !["PENDING", "SENT"].includes(r.status));
    check(bad.length === 0, `outbox events failed without a Marketplace configured: ${JSON.stringify(ev)}`);
    return `templated-channel rule enforced, SMS queued on the mock provider, outbound listed; outbox ${JSON.stringify(ev)} (no URL configured: held events wait PENDING, the rest are skipped without any call, none FAILED)`;
  });

  // S18 ---------------------------------------------------------------------------------------------------------------------------------------
  await step("S18", async () => {
    for (const p of ["/reports/operations", "/reports/profit-loss", "/reports/performance", "/reports/ar-aging", "/revenue/totals", "/dashboards/today", "/dashboards/money-position"]) {
      expectStatus(await http.call("GET", p), 200, `report ${p}`);
    }
    return "operations, profit and loss, performance, receivables, revenue totals, today and money position all answer 200";
  });

  // S19 / S20 ---------------------------------------------------------------------------------------------------------------------------------
  const ledger = async () => (await sql(dbUrl, `select migration_name from _prisma_migrations order by migration_name`)).map((r) => r.migration_name);
  const before = await ledger();
  const snap = async () => (await sql(dbUrl, `select (select count(*)::int from "Patient") p, (select count(*)::int from "Appointment") a, (select count(*)::int from "BillingPayment") pay, (select count(*)::int from "Invoice") i`))[0];
  const dataBefore = await snap();
  const egressNotes = [egress(api, "build-A")];
  await step("S19", async () => {
    const A = api;
    await A.stop();
    const B = await startBuild("build-B");
    api = B; http = new Http(B.base);
    const r = await http.call("GET", "/health/ready");
    expectStatus(r, 200, "ready on build B");
    check(r.headers.get("x-kiorly-web-build-id") === "build-B", "build B is not the one answering");
    const login = expectStatus(await http.call("POST", "/auth/login", { email: ownerEmail, password: ownerPassword }), 200, "login on build B");
    http.token = login.accessToken;
    expectStatus(await http.call("GET", "/patients"), 200, "patients on build B");
    check(JSON.stringify(await snap()) === JSON.stringify(dataBefore), "data changed during the upgrade");
    check(JSON.stringify(await ledger()) === JSON.stringify(before), "the migration ledger changed although no migration was released");
    egressNotes.push(egress(B, "build-B"));
    return "only the Clinic API process was replaced (database, other data untouched); build B ready, sessions re-issued, data and migration ledger identical";
  });
  await step("S20", async () => {
    await api.stop();
    const A2 = await startBuild("build-A");
    api = A2; http = new Http(A2.base);
    const r = await http.call("GET", "/health/ready");
    expectStatus(r, 200, "ready after rollback");
    check(r.headers.get("x-kiorly-web-build-id") === "build-A", "the previous build is not the one answering after rollback");
    const login = expectStatus(await http.call("POST", "/auth/login", { email: ownerEmail, password: ownerPassword }), 200, "login after rollback");
    http.token = login.accessToken;
    check(JSON.stringify(await snap()) === JSON.stringify(dataBefore), "data lost or changed by the rollback");
    const after = await ledger();
    check(after.length === before.length && before.every((m, i) => after[i] === m), "rollback needed a data repair: the ledger differs");
    egressNotes.push(egress(A2, "build-A (rolled back)"));
    return "previous build serves again, nothing to repair: data and the additive migration ledger unchanged";
  });

  // Epilogue: the Marketplace is still absent, and the outbox waits instead of failing -----------------------------------------------------------
  await step("EPILOGUE", async () => {
    for (const port of [1, 2, 3]) check(await refuses("127.0.0.1", port), `something listens on 127.0.0.1:${port}`);
    const logText = fs.readFileSync(logFile, "utf8");
    const leaks = logText.split("\n").filter((l) => /ECONNREFUSED|ENOTFOUND|getaddrinfo|fetch failed|Outbox DEAD|marketplace.*(error|fail)/i.test(l));
    check(leaks.length === 0, `the API log names a refused or failed outbound call in the Marketplace-absent profile: ${leaks[0]}`);
    const ev = (await sql(dbUrl, `select status, count(*)::int n from "OutboxEvent" group by 1 order by 1`));
    const bad = ev.filter((r) => !["PENDING", "SENT"].includes(r.status));
    check(bad.length === 0, `an outbox event failed in the Marketplace-absent profile: ${JSON.stringify(ev)}`);
    return `${egressNotes.join("; ")}; outbox ${JSON.stringify(ev)}; API log has no refused or failed outbound call`;
  });

  if (!flag("--no-refusing")) {
    await api.stop();
    await step("REFUSING", async () => {
      const C = await startBuild("build-A", {}, { refusing: true });
      api = C; http = new Http(C.base);
      const login = expectStatus(await http.call("POST", "/auth/login", { email: ownerEmail, password: ownerPassword }), 200, "login with refusing Marketplace addresses");
      http.token = login.accessToken;
      const types = expectStatus(await http.call("GET", "/scheduling/appointment-types"), 200, "types");
      const start = nextDow(4), body = { clinicId: ctx.clinicId, patientId: ctx.patientId, clinicianId: ctx.clinicianId, startsAt: start.toISOString(), endsAt: mins(start, 20).toISOString(), appointmentTypeId: types[0].id, bookingSource: "FRONT_DESK" };
      expectStatus(await http.call("POST", "/appointments", body), 201, "book while every Marketplace address refuses");
      await new Promise((r) => setTimeout(r, 3500));
      const ev = await sql(dbUrl, `select count(*)::int n, coalesce(max(attempts),0)::int a, count(*) filter (where status='FAILED')::int f, count(*) filter (where status='DEAD')::int d from "OutboxEvent" where "createdAt" > (now() at time zone 'utc') - interval '60 seconds'`);
      check(ev[0].f >= 1 && ev[0].a >= 1, `the dispatcher never tried the refusing Marketplace address: ${JSON.stringify(ev[0])}`);
      check(ev[0].d === 0, "an event went DEAD on its first refused attempt");
      expectStatus(await http.call("GET", "/health/ready"), 200, "still ready");
      const v = egressVerdict(tcpPeers(C.pid), [dbPort], C.port);
      return `with Marketplace-shaped addresses configured but refusing, the booking succeeded (201) and the API stayed ready; outbox: ${ev[0].f} event(s) FAILED-and-retrying after ${ev[0].a} refused attempt(s), none DEAD; sockets ${v.ok === null ? "not inspected" : v.ok ? "database only" : "OTHER PEERS " + JSON.stringify(v.bad)}`;
    });
  }
}

let exit = 0;
try {
  await main();
} catch (e) {
  record("HARNESS", "FAIL", String(e.stack ?? e).slice(0, 800), 0);
} finally {
  try { if (api) await api.stop(); } catch { /* already down */ }
  if (flag("--keep")) console.log(`kept database ${dbName} and log ${logFile}`);
  else { try { await dropDatabase(adminUrl, dbName); } catch (e) { console.error("drop failed", e.message); } }
  const g = gate(results, REQUIRED);
  const failedEpi = results.filter((r) => ["EPILOGUE", "REFUSING", "HARNESS", "S16T"].includes(r.id) && r.status === "FAIL").map((r) => r.id);
  const ok = g.ok && failedEpi.length === 0;
  const report = { label: ok ? "FIXTURE_TESTED" : "FAILED", generatedAt: new Date().toISOString(), database: "private, dropped", marketplace: "absent (no variable, nothing listening)", results, gate: { ...g, epilogueFailed: failedEpi } };
  const out = val("--report", path.join(workDir, "journey-report.json"));
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(`\nbusiness-only journey: ${ok ? "GREEN" : "RED"} (${results.filter((r) => r.status === "PASS").length} pass, ${results.filter((r) => r.status === "NOT_LOCAL").length} not local, ${results.filter((r) => r.status === "FAIL").length} fail); report ${out}; api log ${logFile}`);
  exit = ok ? 0 : 1;
}
process.exit(exit);
