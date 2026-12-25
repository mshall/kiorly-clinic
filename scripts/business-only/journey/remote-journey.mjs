/**
 * Business-without-Marketplace journey, API-only variant that runs against an ALREADY RUNNING Clinic API (a private local stack or the TEST host), W264.
 * It reuses the 20-step plan (steps.json) and the same calls as run.mjs, but it never touches the database: the synthetic tenant is created by the
 * EXISTING seed path (kx-e2e-org ensure, through the db-seed Lambda on TEST) and every step goes through public routes with the owner's login.
 * Steps that need another repo's service or the edge (S10, S11) are done by aws-test-journey.sh; S19/S20 are driven by the caller (hooks locally, the
 * operator-supplied release/rollback commands on TEST) and verified here with `verify`.
 *
 * CLI (TEST or local; dry-run does nothing because nothing is called without --execute):
 *   BO_OWNER_EMAIL=... BO_OWNER_PASSWORD=... node remote-journey.mjs <phase> --base-url <https://...test.../api/v1> --evidence-dir <dir> --run-id <id> [--state <file>] --execute
 *   phase: A (S01-S09) | B (S12-S18) | S04 (provider half, W529) | P (S16T, the synthetic TEST_ONLY pricing lifecycle, W529) | snapshot | verify:<label>
 * Secrets: the owner password is read from the environment only and is never printed or written; staff passwords are derived from it (HMAC) and not stored.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Http, check, expectStatus, isTestBaseUrl } from "./lib.mjs";
import { Evidence, recordingHttp } from "./evidence.mjs";
import { runPricingLifecycle } from "./pricing-fixture.mjs";
import { runDocumentSubmission } from "./document-fixture.mjs";

const nextDow = (dow, minDays = 2, hourUtc = 10) => { const d = new Date(Date.now() + minDays * 86_400_000); d.setUTCHours(hourUtc, 0, 0, 0); while (d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1); return d; };
const mins = (d, m) => new Date(d.getTime() + m * 60_000);
const items = (j) => (Array.isArray(j) ? j : j?.items ?? []);
const total = (j) => (typeof j?.total === "number" ? j.total : items(j).length);
export const derivePassword = (ownerPassword, role, stamp) => `Syn-${crypto.createHmac("sha256", ownerPassword).update(`${role}:${stamp}`).digest("hex").slice(0, 20)}!`;
/** W529: the fixture owner password is derived, never stored: the same value goes into the seed payload {"kxTestOnlyPlan":"ensure","ownerPassword":...}. */
export const pricingFixturePassword = (ownerPassword) => derivePassword(ownerPassword, "pricing-fixture", "w529");
export const PRICING_FIXTURE_EMAIL = "owner@kx-test-only.kiorly.test";
/** W529: provider modes are internal-only (KX-PT-L2). When the operator supplies BO_HEALTH_TOKEN (the value of HEALTH_DETAIL_TOKEN of that deployment, environment only, never printed) the header proves the mode from outside; without it S15/S17 stay BLOCKED. */
const healthHeaders = () => (process.env.BO_HEALTH_TOKEN ? { "x-health-token": process.env.BO_HEALTH_TOKEN } : {});
const isFeatureOff = (r) => (r.status === 403 || r.status === 404) && /FEATURE_DISABLED|feature.*disabled|FLAG/i.test(JSON.stringify(r.json));

/**
 * Run one phase. Returns the state object (ids and counts only: no token, no password). A step result is PASS, FAIL, GATED (a launch-locked or off flag
 * answered with its typed refusal: recorded, not green), BLOCKED (a precondition of the environment is not met, e.g. a provider that is not the mock) or
 * NOT_EXERCISED (declared, never green).
 */
export async function runPhase(phase, { base, owner, ev, state = {}, hooks = {} }) {
  const st = { stamp: state.stamp ?? `${Date.now().toString(36)}${crypto.randomBytes(2).toString("hex")}`, ...state };
  const http = recordingHttp(Http, base, ev);
  const login = async (email, password, what) => (expectStatus(await http.call("POST", "/auth/login", { email, password }), 200, what)).accessToken;
  const step = async (id, title, fn) => {
    ev.begin(id, title);
    try { const r = await fn(); const o = typeof r === "string" ? { detail: r } : r ?? {}; ev.end(o.status ?? "PASS", o.detail ?? ""); }
    catch (e) { ev.end("FAIL", String(e.message ?? e)); }
  };
  const ownerLogin = async () => { http.token = await login(owner.email, owner.password, "owner login"); };
  const staffEmail = (role) => `bo.${role}.${st.stamp}@example.com`;

  if (phase === "A") {
    await step("S01", "Environment ready, Marketplace absent from the client's point of view", async () => {
      const r = await http.call("GET", "/health/ready");
      const j = expectStatus(r, 200, "ready");
      check(j.status === "ok" && j.database === "ok", `not ready: ${JSON.stringify(j).slice(0, 160)}`);
      ev.note("build-id-header", r.headers.get("x-kiorly-web-build-id") ?? "(none)");
      return "API ready, database ok (the Marketplace-held precondition is S0, checked by the driver before this step)";
    });
    await step("S02", "Authenticate a Business provider", async () => {
      check((await http.call("GET", "/clinics")).status === 401, "a protected route without a token must be 401");
      const bad = await http.call("POST", "/auth/login", { email: owner.email, password: `${owner.password}-wrong` });
      check(bad.status === 400 || bad.status === 401, `a wrong password must be refused, got ${bad.status}`);
      await ownerLogin();
      return "protected route 401 without a token, wrong password refused, owner login ok";
    });
    await step("S03", "Provider registered (by the seed path)", async () => {
      const me = expectStatus(await http.call("GET", "/auth/me"), 200, "me");
      check(me.isTenantOwner === true, "the seeded login must be the tenant owner");
      const clinics = expectStatus(await http.call("GET", "/clinics"), 200, "clinics");
      check(clinics.length >= 1, "no branch");
      st.clinicId = clinics[0].id; st.tenantId = me.tenantId;
      return `owner session, ${clinics.length} branch(es); the tenant exists through the existing seed path, not through this journey's own sign-up`;
    });
    ev.skip("S04", "NOT_EXERCISED", "document upload and review need the OTP sign-up and a platform reviewer: covered locally by run.mjs, the seed path creates the clinician as VERIFIED", "Verify documents with synthetic fixtures");
    await step("S05", "Create branches", async () => {
      const r = await http.call("POST", "/clinics", { nameEn: `Synthetic Branch ${st.stamp}`, nameAr: "فرع تجريبي", city: "Giza" });
      if (r.status === 402 && r.json?.code === "PLAN_UPGRADE_REQUIRED") return "the plan's branch limit is enforced with the typed refusal (PLAN_UPGRADE_REQUIRED)";
      const b = expectStatus(r, [200, 201], "create branch");
      expectStatus(await http.call("GET", `/clinics/${b.id}`), 200, "read branch");
      expectStatus(await http.call("PATCH", `/clinics/${b.id}`, { phone: "+201000000264" }), 200, "edit branch");
      return "second branch created, read and edited";
    });
    await step("S06", "Add staff with permissions", async () => {
      const mk = async (role, apiRole) => {
        const email = staffEmail(role), password = derivePassword(owner.password, role, st.stamp);
        const made = await http.call("POST", "/admin/users", { email, password, displayName: `Synthetic ${role}`, role: apiRole, clinicIds: [st.clinicId] });
        if (made.status !== 201 && made.status !== 409) throw new Error(`create ${role}: ${made.status} ${JSON.stringify(made.json).slice(0, 160)}`);
        return { email, password, id: made.json?.id };
      };
      const rec = await mk("reception", "RECEPTIONIST"), doc = await mk("physician", "PHYSICIAN");
      const rt = await login(rec.email, rec.password, "receptionist login");
      expectStatus(await http.call("GET", "/patients", undefined, { token: rt }), 200, "receptionist reads patients");
      const denied = await http.call("POST", "/admin/users", { email: `x.${rec.email}`, password: rec.password, displayName: "x", role: "NURSE", clinicIds: [st.clinicId] }, { token: rt });
      check(denied.status === 403, `a receptionist must not create users, got ${denied.status}`);
      const rep = await http.call("GET", "/reports/profit-loss", undefined, { token: rt });
      check(rep.status === 403 || rep.status === 401, `a receptionist must not read financial reports, got ${rep.status}`);
      const users = items(expectStatus(await http.call("GET", "/users"), 200, "users"));
      st.clinicianId = doc.id ?? users.find((u) => u.email === doc.email)?.id;
      check(st.clinicianId, "physician id unknown");
      return "receptionist and physician created; allowed action 200, user creation 403, financial report refused";
    });
    await step("S07", "Configure hours", async () => {
      const rows = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "17:00" })).concat([{ weekday: 6, closed: true }, { weekday: 7, closed: true }]);
      check((await http.call("PUT", `/scheduling/branch-hours/${st.clinicId}/hours`, { rows: [{ weekday: 0, opensAt: "09:00", closesAt: "17:00" }] })).status === 400, "weekday 0 must be refused");
      expectStatus(await http.call("PUT", `/scheduling/branch-hours/${st.clinicId}/hours`, { rows }), 200, "set hours");
      const week = { version: 1, timezone: "Africa/Cairo", days: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, slots: weekday === 5 || weekday === 6 ? [] : [{ start: "09:00", end: "17:00" }] })) };
      expectStatus(await http.call("PUT", "/scheduling/availability", { clinicId: st.clinicId, clinicianId: st.clinicianId, weekJson: week }), 200, "availability");
      return "branch hours and physician availability stored; invalid weekday refused";
    });
    await step("S08", "Configure products and services", async () => {
      const made = expectStatus(await http.call("POST", "/scheduling/appointment-types", { nameEn: `Synthetic follow-up ${st.stamp}`, nameAr: "متابعة", durationMinutes: 15, feeAmount: 150, clinicId: st.clinicId }), 201, "create service");
      const patched = expectStatus(await http.call("PATCH", `/scheduling/appointment-types/${made.id}`, { feeAmount: 175 }), 200, "edit service");
      check(Number(patched.feeAmount) === 175, "fee not updated");
      return "service created and priced (175 EGP)";
    });
    await step("S09", "Register a patient and link to Passport", async () => {
      const phone = `+2010${String(Date.now()).slice(-8)}`;
      const p = expectStatus(await http.call("POST", "/patients", { acquisitionChannel: "WEBSITE_GOOGLE", firstNameEn: "Sara", lastNameEn: `Synthetic${st.stamp}`, firstNameAr: "سارة", lastNameAr: "تجريبي", gender: "F", phone }), 201, "register patient");
      st.patientId = p.id;
      const claim = { claimantRef: `kupid_${crypto.randomBytes(16).toString("base64url")}`, claimantAssurance: "IA2", method: "RECEPTION_CODE", possessionVerified: true, presented: { mobile: phone }, idempotencyKey: `bo-claim-${st.stamp}` };
      const c1 = await http.call("POST", "/passport-identity/claims", claim);
      if (isFeatureOff(c1)) return { status: "GATED", detail: `patient registered; Passport claim answered the typed refusal (${c1.status}): the launch-locked flag is off, not enabled by this journey` };
      const j1 = expectStatus(c1, [200, 201], "passport claim");
      const j2 = expectStatus(await http.call("POST", "/passport-identity/claims", claim), [200, 201], "claim replay");
      check(j1.claimId && j2.claimId === j1.claimId, "a replayed claim must return the first claim");
      check((await http.call("POST", "/passport-identity/claims", { ...claim, claimantRef: "national-id-1234", idempotencyKey: `bo-claim-bad-${st.stamp}` })).status === 400, "a non-opaque reference must be refused");
      return "patient registered; Passport claim received, replay returns the same claim, non-opaque reference refused";
    });
  }

  if (phase === "B") {
    check(st.patientId && st.clinicId && st.clinicianId, "phase A has not produced the state (patient, branch, physician)");
    await ownerLogin();
    const phys = { email: staffEmail("physician"), password: derivePassword(owner.password, "physician", st.stamp) };
    await step("S12", "Manage appointments", async () => {
      const types = expectStatus(await http.call("GET", "/scheduling/appointment-types"), 200, "types");
      const start = nextDow(2), body = { clinicId: st.clinicId, patientId: st.patientId, clinicianId: st.clinicianId, startsAt: start.toISOString(), endsAt: mins(start, 20).toISOString(), appointmentTypeId: types[0].id, bookingSource: "FRONT_DESK" };
      const a = expectStatus(await http.call("POST", "/appointments", body), 201, "book");
      st.apptId = a.id;
      const clash = await http.call("POST", "/appointments", { ...body, startsAt: mins(start, 5).toISOString(), endsAt: mins(start, 25).toISOString() });
      check(clash.status === 409 || clash.status === 400, `an overlapping booking must be refused, got ${clash.status}`);
      expectStatus(await http.call("PATCH", `/appointments/${a.id}`, { startsAt: mins(start, 60).toISOString(), endsAt: mins(start, 80).toISOString() }), 200, "reschedule");
      expectStatus(await http.call("PATCH", `/appointments/${a.id}/status`, { status: "CONFIRMED" }), 200, "confirm");
      const other = nextDow(3);
      const b = expectStatus(await http.call("POST", "/appointments", { ...body, startsAt: other.toISOString(), endsAt: mins(other, 20).toISOString() }), 201, "book second");
      expectStatus(await http.call("PATCH", `/appointments/${b.id}/status`, { status: "CANCELLED", cancellationReason: "synthetic cancel" }), 200, "cancel");
      return "booked, overlap refused, rescheduled, confirmed; second booking cancelled with a reason";
    });
    await step("S13", "Run a clinical and operational workflow", async () => {
      expectStatus(await http.call("PATCH", `/appointments/${st.apptId}/status`, { status: "CHECKED_IN" }), 200, "check in");
      const e = items(expectStatus(await http.call("GET", `/encounters?patientId=${st.patientId}`), 200, "encounters"))[0];
      check(e, "no encounter was opened by the check-in");
      st.encounterId = e.id;
      const pt = await login(phys.email, phys.password, "physician login");
      check((await http.call("POST", `/encounters/${e.id}/finalize`, {}, { token: pt })).status === 400, "finalizing without a medication decision must be refused");
      expectStatus(await http.call("PATCH", `/encounters/${e.id}`, { noMedications: true }, { token: pt }), 200, "medication decision");
      expectStatus(await http.call("POST", `/encounters/${e.id}/finalize`, {}, { token: pt }), [200, 201], "finalize");
      return "check-in opened an encounter; the physician finalized it only after the medication decision";
    });
    await step("S14", "Create an invoice", async () => {
      check((await http.call("POST", "/invoices", { lines: [{ purpose: "Consultation", amountPaid: 300 }] })).status === 400, "an invoice without an encounter must be refused");
      const inv = expectStatus(await http.call("POST", "/invoices", { encounterId: st.encounterId, lines: [{ purpose: "Consultation", amountPaid: 300 }] }), 201, "create invoice");
      st.invoiceId = inv.id;
      expectStatus(await http.call("GET", `/invoices/${inv.id}`), 200, "get invoice");
      return `invoice created for 300 EGP and readable`;
    });
    await step("S15", "Record an authorised synthetic payment", async () => {
      const provRes = await http.call("GET", "/health/providers", undefined, { headers: healthHeaders() });
      // W512: on TEST the public edge answers 403 INTERNAL_ONLY for this route. The mode of the provider cannot be proven, so nothing is paid or sent: BLOCKED, never green and never a FAIL of the product.
      if (provRes.status === 403 && /INTERNAL_ONLY/.test(JSON.stringify(provRes.json))) return { status: "BLOCKED", detail: "provider mode is not readable from outside (health/providers is internal-only): no payment was made" };
      const prov = expectStatus(provRes, 200, "providers");
      const psp = (prov.providers ?? prov).find((p) => p.provider === "psp");
      if (!psp || psp.mode !== "mock") return { status: "BLOCKED", detail: "the payment provider is not the mock in this environment: no payment was made" };
      const pay = expectStatus(await http.call("POST", "/billing/payments", { clinicId: st.clinicId, patientId: st.patientId, invoiceId: st.invoiceId, allocations: [{ invoiceId: st.invoiceId, amount: 300, method: "CARD" }] }), [200, 201], "payment");
      check(Number(pay.totalAmount) === 300, `payment total ${pay.totalAmount}`);
      return "mock payment provider confirmed; one synthetic 300 EGP card payment recorded";
    });
    await step("S16", "Manage subscriptions and top-ups", async () => {
      const sub = expectStatus(await http.call("GET", "/billing/subscription"), 200, "subscription");
      check(["ACTIVE", "TRIALING"].includes(sub.status), `unexpected subscription status ${sub.status}`);
      const seats = await http.call("POST", "/billing/subscription/preview-seats", { seats: 2 });
      const noPrice = seats.status === 400 && /no plan price/i.test(JSON.stringify(seats.json));
      if (!noPrice) expectStatus(seats, [200, 201], "preview seats");
      expectStatus(await http.call("GET", "/credits/wallet"), 200, "wallet");
      const top = await http.call("POST", "/credits/usage-bundles/starter/purchase", {});
      check(top.status === 403 || top.status === 404 || top.status === 402, `top-up must be refused while its flag is off, got ${top.status}`);
      const tail = `wallet read; usage top-up refused (${top.status}), the flag is not enabled by this journey`;
      // Finding of the seed path: the seeded subscription carries no plan price, so the seat preview cannot be priced. Recorded as PARTIAL, never green.
      if (noPrice) return { status: "PARTIAL", detail: `subscription ${sub.status}; seat preview refused ("Subscription has no plan price": the seeded subscription is unpriced); ${tail}` };
      return `subscription ${sub.status}, seat preview ok, ${tail}`;
    });
    await step("S17", "Process notification fixtures", async () => {
      const provRes = await http.call("GET", "/health/providers", undefined, { headers: healthHeaders() });
      // W512: on TEST the public edge answers 403 INTERNAL_ONLY for this route. The mode of the provider cannot be proven, so nothing is paid or sent: BLOCKED, never green and never a FAIL of the product.
      if (provRes.status === 403 && /INTERNAL_ONLY/.test(JSON.stringify(provRes.json))) return { status: "BLOCKED", detail: "provider mode is not readable from outside (health/providers is internal-only): no message was sent" };
      const prov = expectStatus(provRes, 200, "providers");
      const msg = (prov.providers ?? prov).filter((p) => /sms|messag|whatsapp/i.test(p.provider));
      if (!msg.length || msg.some((p) => p.mode !== "mock")) return { status: "BLOCKED", detail: "a messaging provider is not the mock in this environment: no message was sent" };
      const wa = await http.call("POST", "/messaging/send", { patientId: st.patientId, channel: "WHATSAPP", toPhone: "+201066600264", body: "Synthetic" });
      check(wa.status === 400, `an untemplated WhatsApp message must be refused, got ${wa.status}`);
      const sms = expectStatus(await http.call("POST", "/messaging/send", { patientId: st.patientId, channel: "SMS", toPhone: "+201066600264", body: "Synthetic reminder" }), 201, "send sms");
      check(["QUEUED", "SENT"].includes(sms.status), `sms status ${sms.status}`);
      check(items(expectStatus(await http.call("GET", "/messaging/outbound"), 200, "outbound")).some((m) => m.id === sms.id), "message not in the outbound list");
      return "templated-channel rule enforced, SMS queued on the mock provider and listed";
    });
    await step("S18", "Generate reports", async () => {
      for (const p of ["/reports/operations", "/reports/profit-loss", "/reports/performance", "/reports/ar-aging", "/revenue/totals", "/dashboards/today", "/dashboards/money-position"]) expectStatus(await http.call("GET", p), 200, `report ${p}`);
      return "operations, profit and loss, performance, receivables, revenue totals, today and money position all answer 200";
    });
  }

  if (phase === "P") {
    // S16T: a priced subscription lifecycle on the synthetic TEST_ONLY fixture (seeded through the db-seed Lambda payload kxTestOnlyPlan), isolated from every real price.
    await step("S16T", "Synthetic TEST_ONLY pricing lifecycle", async () => runPricingLifecycle({ makeHttp: () => recordingHttp(Http, base, ev), email: PRICING_FIXTURE_EMAIL, password: pricingFixturePassword(owner.password) }));
  }

  if (phase === "S04") {
    // S04 provider half on the fixture applicant (seeded by kxTestOnlyPlan). The review decision is a human platform-admin step with step-up MFA: never performed here.
    await step("S04", "Verify documents with synthetic fixtures (provider half)", async () => {
      const r = await runDocumentSubmission({ makeHttp: () => recordingHttp(Http, base, ev), password: pricingFixturePassword(owner.password), stamp: `${st.stamp}`, withNationalId: false });
      return { status: "PARTIAL", detail: r };
    });
  }

  const snap = async () => ({
    patients: total(expectStatus(await http.call("GET", "/patients?limit=1"), 200, "patients")),
    appointments: total(expectStatus(await http.call("GET", "/appointments?limit=1"), 200, "appointments")),
    invoices: total(expectStatus(await http.call("GET", "/invoices?limit=1"), 200, "invoices")),
  });
  if (phase === "snapshot") {
    await step("SNAPSHOT", "Counts before the upgrade", async () => { await ownerLogin(); st.snapshot = await snap(); return `patients ${st.snapshot.patients}, appointments ${st.snapshot.appointments}, invoices ${st.snapshot.invoices}`; });
  }
  if (phase.startsWith("verify:")) {
    const label = phase.slice("verify:".length);
    await step(`VERIFY-${label.toUpperCase()}`, `Clinic API after ${label}`, async () => {
      check(st.snapshot, "no snapshot recorded before the upgrade");
      const r = await http.call("GET", "/health/ready");
      expectStatus(r, 200, "ready");
      ev.note(`build-id-${label}`, r.headers.get("x-kiorly-web-build-id") ?? "(none)");
      await ownerLogin();
      const now = await snap();
      check(JSON.stringify(now) === JSON.stringify(st.snapshot), `data changed across ${label}: ${JSON.stringify(st.snapshot)} -> ${JSON.stringify(now)}`);
      return `ready, owner can sign in again, counts identical (${JSON.stringify(now)})`;
    });
  }
  if (!["A", "B", "P", "S04", "snapshot"].includes(phase) && !phase.startsWith("verify:")) throw new Error(`unknown phase ${phase}`);
  return st;
}

// ---- CLI -------------------------------------------------------------------------------------------------------------------------------------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const val = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
  const phase = a[0];
  const base = val("--base-url");
  if (!phase || !base) { console.error("usage: remote-journey.mjs <A|B|snapshot|verify:label> --base-url <url> --evidence-dir <dir> --run-id <id> [--state <file>] --execute"); process.exit(2); }
  if (!a.includes("--execute")) { console.log(`[dry-run] would run phase ${phase} against ${base.replace(/\/\/[^/]*@/, "//")} (nothing was called; add --execute)`); process.exit(0); }
  if (process.env.CI || process.env.GITHUB_ACTIONS) { console.error("REFUSED: never from CI"); process.exit(3); }
  if (!isTestBaseUrl(base)) { console.error("REFUSED: the base URL does not look like TEST or a local stack"); process.exit(3); }
  const email = process.env.BO_OWNER_EMAIL, password = process.env.BO_OWNER_PASSWORD ?? (process.env.BO_OWNER_PASSWORD_FILE ? fs.readFileSync(process.env.BO_OWNER_PASSWORD_FILE, "utf8").trim() : "");
  if (!email || !password) { console.error("BO_OWNER_EMAIL and BO_OWNER_PASSWORD (or BO_OWNER_PASSWORD_FILE) are required (environment only)"); process.exit(2); }
  const dir = val("--evidence-dir", path.join(process.env.HOME ?? ".", "kiorly-fi-evidence"));
  const ev = new Evidence({ dir, runId: val("--run-id", "adhoc"), environment: val("--environment", "TEST"), file: val("--evidence-file") });
  const stateFile = val("--state");
  const state = stateFile && fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : {};
  const out = await runPhase(phase, { base, owner: { email, password }, ev, state });
  if (stateFile) fs.writeFileSync(stateFile, JSON.stringify(out, null, 2));
  const failed = ev.doc.steps.filter((s) => s.status === "FAIL").length;
  ev.flush(); // the orchestrator finalizes the evidence file once all phases are done
  console.log(`phase ${phase}: ${JSON.stringify(ev.summary())} evidence=${ev.file}`);
  process.exit(failed ? 1 : 0);
}
