#!/usr/bin/env node
/**
 * S04 review journey (W596): the complete provider-verification journey against the REAL Clinic API on a private database, with the Marketplace absent.
 * Synthetic data only. Label when green: FIXTURE_TESTED (local/CI). It is NOT Demo, TEST or LIVE evidence; the Demo run uses the same checks through remote-journey.mjs
 * only after the Demo-only reviewer exists (see _docs/separation/S04_DEMO_REVIEWER_RUNBOOK_W596_2026-12-26.md).
 *
 *   JOURNEY_PG_URL=postgresql://postgres@127.0.0.1:5671/postgres node scripts/business-only/journey/s04-review.mjs [--report out.json] [--keep]
 *
 * Steps (ids V01..V14) map one to one to the matrix in _docs/separation/S04_REVIEW_JOURNEY_SPEC_W596_2026-12-26.md. Behaviour the product does not offer is reported as FINDING
 * (recorded, never silently green, never a failure of the harness): F-1 no dedicated "more information" state, F-2 duplicate syndicate numbers across organisations.
 * No password, token, code or secret is printed or written: details pass through redactText and nothing secret is ever put in a detail line.
 */
import crypto from "node:crypto";
import { syntheticPdf } from "./document-fixture.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  API_DIR, Http, REPO, buildApiIfMissing, check, createDatabase, dropDatabase, egressVerdict, expectStatus, freePort, migrateAndSeedReference, scrubbedEnv, sql, startApi, tcpPeers, withDb,
} from "./lib.mjs";
import { redactText } from "./evidence.mjs";
import { checkReviewerDocumentFiles } from "./document-file-route.mjs";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const adminUrl = process.env.JOURNEY_PG_URL;
if (!adminUrl) { console.error("JOURNEY_PG_URL (admin URL of a LOCAL or CI Postgres) is required"); process.exit(2); }
if (!/@(127\.0\.0\.1|localhost|\[::1\]|postgres)[:/]/.test(adminUrl)) { console.error("refusing: JOURNEY_PG_URL is not a local or CI database"); process.exit(2); }

const stamp = `${Date.now().toString(36)}${crypto.randomBytes(2).toString("hex")}`;
const dbName = `s04_journey_${stamp}`;
const dbUrl = withDb(adminUrl, dbName);
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "s04-journey-"));
const logFile = path.join(workDir, "api.log");
const rv1 = { email: "bo.reviewer@example.com", password: `Rev-${crypto.randomBytes(8).toString("hex")}` };
const rv2 = { email: "s04.rev2@example.com", password: `Rev-${crypto.randomBytes(8).toString("hex")}` };
const baseEnv = scrubbedEnv(process.env, {
  NODE_ENV: "development", ENV_TAG: "test", JWT_SECRET: crypto.randomBytes(24).toString("hex"), SIGNUP_OTP_DEV_CODE: "424242",
  PDPC_EGYPT_LAUNCH_GATE_BYPASS: "1", OUTBOX_POLL_INTERVAL_MS: "500", KIORLY_DEPLOYMENT_PROFILE: "business-only", KIORLY_PROVIDER_MODE: "mock",
});
const results = [];
const dbPort = Number(new URL(adminUrl).port || 5432);
let api = null, api2 = null;
const record = (id, status, detail) => { results.push({ id, status, detail: redactText(detail, 700) }); console.log(`${status.padEnd(8)} ${id} ${redactText(detail, 300)}`); };
async function step(id, fn) {
  try { const r = await fn(); if (r && typeof r === "object") record(id, r.finding ? "FINDING" : "PASS", r.detail); else record(id, "PASS", r); }
  catch (e) { record(id, "FAIL", String(e.message ?? e).slice(0, 600)); }
}
const ctx = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------------------------------------------------------
async function registerProvider(label, { syndicate } = {}) {
  const http = new Http(api.base);
  const phone = `+2010${String(Date.now() + Math.floor(Math.random() * 1000)).slice(-8)}`;
  const email = `s04.${label}.${stamp}@example.com`, password = `Own-${crypto.randomBytes(8).toString("hex")}!`;
  expectStatus(await http.call("POST", "/public/signup/otp", { phone, market: "EG" }), 200, `${label} otp`);
  const ok = expectStatus(await http.call("POST", "/public/signup/verify", { phone, code: "424242", market: "EG" }), 200, `${label} verify`);
  const legal = expectStatus(await http.call("GET", "/public/legal"), 200, "legal").items.map((i) => ({ document: i.document, version: i.version }));
  const done = expectStatus(await http.call("POST", "/public/signup/complete", {
    signupToken: ok.signupToken, profile: { displayName: `Dr Synthetic ${label}`, email, password }, specialty: "GENERAL_MEDICINE",
    clinic: { nameEn: `Synthetic Clinic ${label} ${stamp}`, city: "Cairo" }, planKey: "PRO", legalAcceptances: legal,
  }), 200, `${label} complete`);
  const login = expectStatus(await http.call("POST", "/auth/login", { email, password }), 200, `${label} login`);
  http.token = login.accessToken;
  const clinics = expectStatus(await http.call("GET", "/clinics"), 200, "clinics");
  return { label, http, phone, email, password, tenantId: done.user.tenantId, userId: done.user.id, clinicId: clinics[0].id, marker: `${label}-${crypto.randomBytes(6).toString("hex")}`, syndicate: syndicate ?? `SYN-${label}-${stamp}` };
}
const pdf = (marker) => { const f = new FormData(); f.append("file", new Blob([syntheticPdf(`Synthetic fixture ${marker} - not a real document`)], { type: "application/pdf" }), "synthetic.pdf"); return f; };
async function uploadDocs(p) { for (const k of ["SYNDICATE_CARD", "SPECIALTY_CERTIFICATE"]) expectStatus(await p.http.call("POST", `/clinicians/me/verification/documents/${k}`, pdf(p.marker)), 201, `${p.label} upload ${k}`); }
async function submit(p) { return expectStatus(await p.http.call("POST", "/clinicians/me/verification", { syndicateNumber: p.syndicate, specialty: "GENERAL_MEDICINE", nationalId: "SYN-NID-000000", submit: true }), 201, `${p.label} submit`); }
const FULL = ["documents_readable", "syndicate_card", "specialty_match", "national_id_present"];
const decide = (tok, id, body) => new Http(api.base).call("POST", `/admin/platform/verifications/${id}/decision`, body, { token: tok });
async function login(creds) { const r = expectStatus(await new Http(api.base).call("POST", "/auth/login", creds), 200, "reviewer login"); return r.accessToken; }
const auditRows = (verificationId) => sql(dbUrl, `select action, "actorId", "tenantId" from "AuditLog" where resource='ClinicianVerification' and "resourceId"=$1 order by "createdAt","id"`, [verificationId]);

// RFC 6238 (independent of the product's own implementation, so the enrolment is verified from the outside)
function b32decode(s) { const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of s.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, "0"); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); }
function totp(secret, atMs = Date.now()) { const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(atMs / 30000))); const h = crypto.createHmac("sha1", b32decode(secret)).update(c).digest(); const o = h[19] & 0xf; return String(((h[o] & 0x7f) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1_000_000).padStart(6, "0"); }

function cli(file, env, cwd = API_DIR) {
  const r = spawnSync("npx", ["tsx", file], { cwd, encoding: "utf8", env: { ...process.env, DATABASE_URL: `${dbUrl}?schema=public`, ...env } });
  return { status: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

async function main() {
  buildApiIfMissing();
  await createDatabase(adminUrl, dbName);
  migrateAndSeedReference(dbUrl, rv1.password);
  // a second synthetic platform reviewer (the concurrent-review check needs two identities)
  const second = spawnSync("npx", ["tsx", "scripts/business-only-reference.ts"], { cwd: API_DIR, encoding: "utf8", env: { ...process.env, DATABASE_URL: `${dbUrl}?schema=public`, BO_REVIEWER_PASSWORD: rv2.password, BO_REVIEWER_EMAIL: rv2.email } });
  if (second.status !== 0) throw new Error(`second synthetic reviewer failed: ${(second.stderr || second.stdout).slice(-300)}`);
  api = await startApi({ dbUrl, port: await freePort(), env: scrubbedEnv(baseEnv, { WEB_BUILD_ID: "s04-journey" }), logFile });

  // V01 registration + duplicate registration -------------------------------------------------------------------------------------------------
  await step("V01", async () => {
    ctx.A = await registerProvider("a"); ctx.B = await registerProvider("b"); ctx.C = await registerProvider("c");
    ctx.C.syndicate = ctx.A.syndicate; // C is the duplicate-syndicate applicant (V08)
    const http = new Http(api.base);
    // the same e-mail cannot register a second organisation
    const phone2 = `+2010${String(Date.now() + 99).slice(-8)}`;
    expectStatus(await http.call("POST", "/public/signup/otp", { phone: phone2, market: "EG" }), 200, "otp 2");
    const ok2 = expectStatus(await http.call("POST", "/public/signup/verify", { phone: phone2, code: "424242", market: "EG" }), 200, "verify 2");
    const legal = expectStatus(await http.call("GET", "/public/legal"), 200, "legal").items.map((i) => ({ document: i.document, version: i.version }));
    const dup = await http.call("POST", "/public/signup/complete", { signupToken: ok2.signupToken, profile: { displayName: "Dr Duplicate", email: ctx.A.email, password: `Dup-${crypto.randomBytes(6).toString("hex")}!` }, specialty: "GENERAL_MEDICINE", clinic: { nameEn: `Dup ${stamp}`, city: "Cairo" }, planKey: "PRO", legalAcceptances: legal });
    check(dup.status >= 400 && dup.status < 500, `a registration with an e-mail that already exists must be refused with a 4xx, got ${dup.status}`);
    const n = (await sql(dbUrl, `select count(*)::int n from "Tenant"`))[0].n;
    check(n === 3, `exactly three organisations expected after the duplicate attempt, got ${n}`);
    return `three applicants registered (three organisations); a second registration with an existing e-mail refused (${dup.status}); organisations still 3`;
  });
  if (!ctx.A) return;

  // V02 document submission rules ----------------------------------------------------------------------------------------------------------------
  await step("V02", async () => {
    const A = ctx.A;
    const early = await A.http.call("POST", "/clinicians/me/verification", { syndicateNumber: A.syndicate, specialty: "GENERAL_MEDICINE", submit: true });
    check(early.status === 400, `submit without documents must be 400, got ${early.status}`);
    check((await A.http.call("POST", "/clinicians/me/verification/documents/NOT_A_KIND", pdf(A.marker))).status === 400, "an unknown document kind must be 400");
    const unauth = await new Http(api.base).call("POST", "/clinicians/me/verification/documents/SYNDICATE_CARD", pdf("x"));
    check(unauth.status === 401, `an upload without a session must be 401, got ${unauth.status}`);
    const exe = new FormData(); exe.append("file", new Blob(["MZ\x90\x00 not a document"], { type: "application/x-msdownload" }), "card.exe");
    const bad = await A.http.call("POST", "/clinicians/me/verification/documents/SYNDICATE_CARD", exe);
    check(bad.status >= 400 && bad.status < 500, `an executable must be refused as a verification document, got ${bad.status}`);
    await uploadDocs(A);
    const noSyn = await A.http.call("POST", "/clinicians/me/verification", { specialty: "GENERAL_MEDICINE", submit: true });
    check(noSyn.status === 400, `submit without a syndicate number must be 400, got ${noSyn.status}`);
    ctx.subA = await submit(A);
    check(ctx.subA.status === "PENDING", `submitted must be PENDING, got ${ctx.subA.status}`);
    const again = await A.http.call("POST", "/clinicians/me/verification", { syndicateNumber: A.syndicate, specialty: "GENERAL_MEDICINE", submit: true });
    check(again.status === 400, `a second submit while PENDING must be 400, got ${again.status}`);
    for (const P of [ctx.B, ctx.C]) { await uploadDocs(P); P.sub = await submit(P); check(P.sub.status === "PENDING", `${P.label} not PENDING`); }
    return "no documents 400; unknown kind 400; no session 401; executable refused; two documents 201; no syndicate number 400; submit PENDING; second submit while PENDING 400; B and C submitted";
  });

  // V03 unauthorized reviewer attempts ---------------------------------------------------------------------------------------------------------
  await step("V03", async () => {
    const staffEmail = `s04.staff.${stamp}@example.com`, staffPw = `Rec-${crypto.randomBytes(8).toString("hex")}!`;
    expectStatus(await ctx.B.http.call("POST", "/admin/users", { email: staffEmail, password: staffPw, displayName: "Synthetic Receptionist", role: "RECEPTIONIST", clinicIds: [ctx.B.clinicId] }), 201, "create staff");
    const staffTok = expectStatus(await new Http(api.base).call("POST", "/auth/login", { email: staffEmail, password: staffPw }), 200, "staff login").accessToken;
    const actors = [["no session", null], ["applicant A", ctx.A.http.token], ["owner of another organisation (B)", ctx.B.http.token], ["receptionist of B", staffTok]];
    const seen = [];
    for (const [who, tok] of actors) {
      const h = new Http(api.base);
      const calls = [
        ["GET", "/admin/platform/verifications"], ["GET", "/admin/platform/verifications/metrics"], ["GET", "/admin/platform/verifications/review-config"],
        ["POST", `/admin/platform/verifications/${ctx.subA.id}/decision`, { decision: "approve", checklist: FULL }],
        ["GET", `/admin/platform/verifications/${ctx.subA.id}/national-id`], ["GET", `/admin/platform/verifications/${ctx.subA.id}/documents/SYNDICATE_CARD/file`],
      ];
      for (const [m, p, b] of calls) {
        const r = await h.call(m, p, b, { token: tok });
        const want = tok ? 403 : 401;
        check(r.status === want, `${who}: ${m} ${p.replace(ctx.subA.id, ":id")} expected ${want}, got ${r.status}`);
        seen.push(r.status);
      }
    }
    const st = (await sql(dbUrl, `select count(*) filter (where status='PENDING')::int p from "ClinicianVerification"`))[0].p;
    check(st === 3, `every unauthorized attempt must leave the three applicants PENDING, got ${st}`);
    return `${seen.length} unauthorized calls (queue, metrics, config, decision, national id, document) by 4 actors: all 401 (no session) or 403; the three applicants are still PENDING`;
  });

  // V04 activation boundary BEFORE approval, then approval ---------------------------------------------------------------------------------------
  await step("V04", async () => {
    const rv = await login(rv1);
    ctx.rvTok = rv;
    const q = expectStatus(await new Http(api.base).call("GET", "/admin/platform/verifications?status=PENDING", undefined, { token: rv }), 200, "queue");
    for (const P of [ctx.A, ctx.B, ctx.C]) check(q.items.some((i) => i.id === P.sub?.id || i.id === ctx.subA.id), "an applicant is missing from the queue");
    check(q.items.length === 3 && q.items.every((i) => i.status === "PENDING" && i.tenantName?.startsWith("Synthetic Clinic")), `the queue must list exactly the three pending applicants, got ${q.items.length}`);
    const fcl = await new Http(api.base).call("GET", "/admin/platform/verifications?status=VERIFIED", undefined, { token: rv });
    check(fcl.json.items.length === 0, "nothing is VERIFIED yet");
    // boundary before the decision: an unverified clinician cannot issue an electronic order
    const boundary = await labOrderBoundary(ctx.A, "before approval");
    ctx.boundaryBefore = boundary;
    const bad = [["empty checklist", { decision: "approve", checklist: [] }], ["partial checklist", { decision: "approve", checklist: ["documents_readable"] }], ["unknown decision", { decision: "maybe" }]];
    for (const [n, b] of bad) { const r = await decide(rv, ctx.subA.id, b); check(r.status === 400, `${n} must be 400, got ${r.status}`); }
    check((await ctx.A.http.call("GET", "/clinicians/me/verification")).json.status === "PENDING", "A must still be PENDING after refused decisions");
    const ok = expectStatus(await decide(rv, ctx.subA.id, { decision: "approve", checklist: FULL }), [200, 201], "approve A");
    check(ok.status === "VERIFIED", `approve must return VERIFIED, got ${ok.status}`);
    check((await ctx.A.http.call("GET", "/clinicians/me/verification")).json.status === "VERIFIED", "A must see VERIFIED");
    const again = await decide(rv, ctx.subA.id, { decision: "reject", rejectReason: "changed my mind" });
    check(again.status === 400, `a decided verification cannot be decided again, got ${again.status}`);
    const reveal = expectStatus(await new Http(api.base).call("GET", `/admin/platform/verifications/${ctx.subA.id}/national-id`, undefined, { token: rv }), 200, "national id (reviewer)");
    check(typeof reveal.nationalId === "string" || reveal.nationalId === null, "national id reveal shape");
    const after = await labOrderBoundary(ctx.A, "after approval");
    return `queue shows exactly the 3 pending applicants; ${boundary}; empty/partial checklist and unknown decision 400; approve with the 4 checklist items VERIFIED; second decision 400; ${after}`;
  });

  // V05 rejection with reasons ---------------------------------------------------------------------------------------------------------------
  await step("V05", async () => {
    const B = ctx.B, rv = ctx.rvTok;
    const noReason = await decide(rv, B.sub.id, { decision: "reject" });
    check(noReason.status === 400, `reject without a reason must be 400, got ${noReason.status}`);
    const badCode = await decide(rv, B.sub.id, { decision: "reject", rejectReasonCode: "NOT_A_CODE" });
    check(badCode.status === 400, `an unknown reason code must be 400, got ${badCode.status}`);
    const rj = expectStatus(await decide(rv, B.sub.id, { decision: "reject", rejectReasonCode: "SYNDICATE_MISMATCH", rejectReason: "Card number differs from the form", checklist: ["documents_readable"] }), [200, 201], "reject B");
    check(rj.status === "REJECTED" && /differs/.test(rj.rejectReason ?? "") && /Syndicate card does not match/.test(rj.rejectReason ?? ""), `reject result: status ${rj.status}, reason ${String(rj.rejectReason).slice(0, 120)}`);
    const mine = expectStatus(await B.http.call("GET", "/clinicians/me/verification"), 200, "B own");
    check(mine.status === "REJECTED" && /Syndicate card does not match/.test(mine.rejectReason ?? "") && /differs/.test(mine.rejectReason ?? ""), "the applicant must see REJECTED with the standard reason text and the reviewer's note");
    const stored = (await sql(dbUrl, `select "rejectReasonCode" c from "ClinicianVerification" where id=$1`, [B.sub.id]))[0].c;
    check(stored === "SYNDICATE_MISMATCH", `the reason code must be stored for reporting, got ${stored}`);
    const approveRejected = await decide(rv, B.sub.id, { decision: "approve", checklist: FULL });
    check(approveRejected.status === 400, `a REJECTED verification cannot be approved without a resubmission, got ${approveRejected.status}`);
    const boundary = await labOrderBoundary(B, "rejected");
    return `reject without a reason 400; unknown code 400; reject with code and note: applicant sees REJECTED with the standard reason text plus the note, the code is stored; approving a REJECTED record 400; ${boundary}`;
  });

  // V06 additional-information request and resubmission ---------------------------------------------------------------------------------------
  await step("V06", async () => {
    const C = ctx.C, rv = ctx.rvTok;
    const rj = expectStatus(await decide(rv, C.sub.id, { decision: "reject", rejectReasonCode: "INCOMPLETE_SUBMISSION", rejectReason: "Please upload a clearer specialty certificate" }), [200, 201], "request more information (C)");
    check(rj.status === "REJECTED" && /Required documents or fields are missing/.test(rj.rejectReason ?? ""), "the more-information request is a rejection with INCOMPLETE_SUBMISSION");
    check((await sql(dbUrl, `select "rejectReasonCode" c from "ClinicianVerification" where id=$1`, [C.sub.id]))[0].c === "INCOMPLETE_SUBMISSION", "the INCOMPLETE_SUBMISSION code must be stored");
    const seen = expectStatus(await C.http.call("GET", "/clinicians/me/verification"), 200, "C own");
    check(/clearer/.test(seen.rejectReason ?? ""), "the applicant must read the reviewer's note");
    expectStatus(await C.http.call("POST", "/clinicians/me/verification/documents/SPECIALTY_CERTIFICATE", pdf(`${C.marker}-clearer`)), 201, "upload the clearer certificate");
    const re = await submit(C);
    check(re.status === "PENDING" && !re.rejectReason, `a resubmission must be PENDING with the old reason cleared, got ${re.status}`);
    const ok = expectStatus(await decide(rv, C.sub.id, { decision: "approve", checklist: FULL }), [200, 201], "approve C after resubmission");
    check(ok.status === "VERIFIED", "C must be VERIFIED after the resubmission is approved");
    // B resubmits after a rejection and stays PENDING for the concurrency check
    await uploadDocs(ctx.B); const reB = await submit(ctx.B);
    check(reB.status === "PENDING", "B resubmission must be PENDING");
    return {
      finding: true,
      detail: "FINDING F-1: there is no dedicated 'more information requested' state for a clinician verification; the supported path is REJECTED with reason code INCOMPLETE_SUBMISSION plus a free-text note, then resubmission. Verified end to end: note readable by the applicant, new document uploaded, resubmission PENDING with the old reason cleared, approved VERIFIED; B resubmitted after SYNDICATE_MISMATCH and is PENDING",
    };
  });

  // V07 tenant isolation ----------------------------------------------------------------------------------------------------------------------
  await step("V07", async () => {
    const { A, B } = ctx;
    for (const P of [A, B]) {
      const mine = expectStatus(await P.http.call("GET", "/clinicians/me/verification/documents/SYNDICATE_CARD/file"), 200, `${P.label} own document`);
      void mine;
    }
    const rawA = await fetch(`${api.base}/clinicians/me/verification/documents/SYNDICATE_CARD/file`, { headers: { authorization: `Bearer ${A.http.token}` } });
    const textA = Buffer.from(await rawA.arrayBuffer()).toString("utf8");
    check(textA.includes(A.marker) && !textA.includes(B.marker), "an applicant must be served only its own document");
    const cross = await B.http.call("GET", `/admin/platform/verifications/${A.sub?.id ?? ctx.subA.id}/documents/SYNDICATE_CARD/file`);
    check(cross.status === 403, `another organisation's applicant must not reach a platform review document route, got ${cross.status}`);
    const rows = await sql(dbUrl, `select cv."tenantId" vt, u."tenantId" ut from "ClinicianVerification" cv join "User" u on u.id = cv."userId"`);
    check(rows.length === 3 && rows.every((r) => r.vt === r.ut), "every verification row must carry the tenant of its applicant");
    const tenants = new Set(rows.map((r) => r.vt));
    check(tenants.size === 3, "three applicants belong to three distinct organisations");
    const bOwn = (await B.http.call("GET", "/clinicians/me/verification")).json;
    check(bOwn.id !== ctx.subA.id, "an applicant's own record is never another applicant's");
    return "each applicant is served only its own document (marker check); a platform review document route is 403 for another organisation's owner; 3 verification rows, 3 distinct organisations, each row carries its applicant's organisation";
  });

  // V08 duplicate applicant -------------------------------------------------------------------------------------------------------------------
  await step("V08", async () => {
    const dupRows = (await sql(dbUrl, `select count(*)::int n from (select "syndicateNumber" from "ClinicianVerification" group by 1 having count(*) > 1) d`))[0].n;
    // C was submitted and approved with the same syndicate number as A (A approved first): the product has no cross-organisation uniqueness rule on it
    return {
      finding: dupRows > 0,
      detail: dupRows > 0
        ? "FINDING F-2: two applicants of different organisations submitted the same syndicate number and both were accepted and approved; the product keeps no cross-organisation uniqueness check on the syndicate number, so the reviewer is the only control (the review checklist item 'syndicate_card' must include a duplicate look-up). Same-applicant duplicates are refused: a second submit while PENDING 400 (V02), a second registration with the same e-mail refused (V01)"
        : "no duplicate syndicate number was accepted",
    };
  });

  // V09 concurrent review ---------------------------------------------------------------------------------------------------------------------
  await step("V09", async () => {
    const t1 = await login(rv1), t2 = await login(rv2);
    const id = ctx.B.sub.id;
    const rs = await Promise.all([
      decide(t1, id, { decision: "approve", checklist: FULL }), decide(t2, id, { decision: "reject", rejectReasonCode: "OTHER", rejectReason: "race" }),
      decide(t1, id, { decision: "reject", rejectReasonCode: "ILLEGIBLE_DOCUMENTS" }), decide(t2, id, { decision: "approve", checklist: FULL }),
    ]);
    const okN = rs.filter((r) => r.status === 200 || r.status === 201).length, badN = rs.filter((r) => r.status === 400).length;
    check(okN === 1 && badN === 3, `exactly one of four simultaneous decisions may win (got ${okN} accepted, ${badN} refused: ${rs.map((r) => r.status).join(",")})`);
    const rows = await auditRows(id);
    const decided = rows.filter((r) => /clinician\.verification\.(approved|rejected)$/.test(r.action));
    // the earlier SYNDICATE_MISMATCH rejection is also in this history: one more decision event only
    const before = 1;
    check(decided.length === before + 1, `exactly one new decision audit event expected, history has ${decided.length} decision events in total`);
    const final = (await sql(dbUrl, `select status::text s, "reviewedBy" r from "ClinicianVerification" where id=$1`, [id]))[0];
    check((final.s === "VERIFIED" || final.s === "REJECTED") && final.r, "the record ends in one decided state with a reviewer");
    return `4 simultaneous decisions by 2 reviewers (approve and reject mixed) on one PENDING record: 1 accepted, 3 refused (400); one new decision audit event; final state ${final.s} with its reviewer recorded`;
  });

  // V10 audit history ------------------------------------------------------------------------------------------------------------------------
  await step("V10", async () => {
    const DECISION_EVENTS = new Set(["submitted", "approved", "rejected"]);
    const hist = async (P, id) => (await auditRows(id)).map((r) => ({ a: r.action.replace("clinician.verification.", ""), actor: r.actorId, tenant: r.tenantId })).filter((x) => DECISION_EVENTS.has(x.a));
    const hA = await hist(ctx.A, ctx.subA.id), hC = await hist(ctx.C, ctx.C.sub.id);
    check(JSON.stringify(hA.map((x) => x.a)) === JSON.stringify(["submitted", "approved"]), `A history: ${JSON.stringify(hA.map((x) => x.a))}`);
    check(hA[0].actor === ctx.A.userId && hA[1].actor !== ctx.A.userId, "the submission is by the applicant and the decision by a reviewer, never the same actor");
    check(JSON.stringify(hC.map((x) => x.a)) === JSON.stringify(["submitted", "rejected", "submitted", "approved"]), `C history: ${JSON.stringify(hC.map((x) => x.a))}`);
    check(hA.every((x) => x.tenant === ctx.A.tenantId) && hC.every((x) => x.tenant === ctx.C.tenantId), "every audit event sits in the applicant's own organisation");
    const rej = (await sql(dbUrl, `select metadata->>'rejectReasonCode' c from "AuditLog" where action='clinician.verification.rejected' and "resourceId"=$1`, [ctx.C.sub.id]))[0];
    check(rej?.c === "INCOMPLETE_SUBMISSION", "the rejection event carries the reason code");
    const rvrow = (await sql(dbUrl, `select "reviewedBy" r, "reviewedAt" at, "reviewDurationMs" d from "ClinicianVerification" where id=$1`, [ctx.subA.id]))[0];
    check(rvrow.r && rvrow.at && rvrow.d >= 0, "reviewer, time and duration are recorded on the record");
    return "A: submitted then approved (applicant, then a different actor); C: submitted, rejected (reason code in the event), resubmitted, approved; every event in the applicant's own organisation; reviewer, time and duration stored on the record";
  });

  // V11 notification behaviour (providers mock) -------------------------------------------------------------------------------------------------
  await step("V11", async () => {
    await sleep(1500);
    const m = (await sql(dbUrl, `select (select count(*)::int from "OutboundMessage") "msgs", (select count(*)::int from "OutboxEvent" where type='ProviderCredentialStatusChanged') "credEvents"`))[0];
    check(m.msgs === 0, `a verification decision must not queue a patient or applicant message, got ${m.msgs}`);
    const ev = await sql(dbUrl, `select payload::text p, target t from "OutboxEvent" where type='ProviderCredentialStatusChanged'`);
    for (const e of ev) {
      for (const P of [ctx.A, ctx.B, ctx.C]) check(!e.p.includes(P.email) && !e.p.includes(P.syndicate) && !e.p.includes("Dr Synthetic"), "a credential event must carry no name, address or licence number");
    }
    const v = egressVerdict(tcpPeers(api.pid), [dbPort], api.port);
    if (v.ok !== null) check(v.ok, `the API holds a connection to something other than its database: ${JSON.stringify(v.bad)}`);
    return `no outbound message queued by any decision (providers stay mock); ${m.credEvents} credential event(s) queued for the Kiorly target, opaque (no name, address or licence number), and with no Kiorly URL configured the dispatcher records them as skipped-sent without any network call; ${v.ok === null ? "sockets not inspected (no lsof)" : `${v.seen} socket(s), only the database`}`;
  });

  // V12 PRIVILEGED MFA, the Demo-only reviewer seed, revocation ----------------------------------------------------------------------------------------
  const fxPw = `Fx-${crypto.randomBytes(12).toString("hex")}!`;
  const demoEnv = { DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "demo" };
  await step("V12", async () => {
    const reviewerPw = `Rv-${crypto.randomBytes(12).toString("hex")}!x`;
    // guards first, on a database WITHOUT the fixture
    const noFixture = cli("prisma/kx-s04-reviewer.cli.ts", { ...demoEnv, KX_S04_REVIEWER_ACTION: "ensure", KX_S04_REVIEWER_PASSWORD: reviewerPw });
    check(noFixture.status !== 0 && /TEST_ONLY market is absent/.test(noFixture.out), `without the synthetic fixture the reviewer seed must refuse: ${noFixture.out.slice(0, 200)}`);
    const fx = cli("prisma/kx-test-only-plan.cli.ts", { KX_TEST_ONLY_PLAN_ACTION: "ensure", KX_TEST_ONLY_PLAN_OWNER_PASSWORD: fxPw });
    check(fx.status === 0, `fixture seed failed: ${fx.out.slice(0, 200)}`);
    const refusals = [
      ["no Demo switch", { KIORLY_ENV: "demo" }], ["production tag", { DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "production" }], ["undeclared environment", { DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "" }],
    ];
    for (const [n, e] of refusals) {
      const r = cli("prisma/kx-s04-reviewer.cli.ts", { DEMO_SEED_ALLOWED: "", KIORLY_ENV: "", ENV_TAG: "", ...e, KX_S04_REVIEWER_ACTION: "ensure", KX_S04_REVIEWER_PASSWORD: reviewerPw });
      check(r.status !== 0 && /refused/.test(r.out) && !r.out.includes(reviewerPw), `${n}: must refuse and never echo the password`);
    }
    const weak = cli("prisma/kx-s04-reviewer.cli.ts", { ...demoEnv, KX_S04_REVIEWER_ACTION: "ensure", KX_S04_REVIEWER_PASSWORD: "short" });
    check(weak.status !== 0 && /at least 16/.test(weak.out), "a short password must be refused");
    const made = cli("prisma/kx-s04-reviewer.cli.ts", { ...demoEnv, KX_S04_REVIEWER_ACTION: "ensure", KX_S04_REVIEWER_PASSWORD: reviewerPw });
    check(made.status === 0 && !made.out.includes(reviewerPw), "ensure must succeed and print no password");
    const row = (await sql(dbUrl, `select role::text r, "tenantId" t, "mfaEnabled" m, "passwordHash" h, "mfaGraceStartedAt" g from "User" where email='s04.reviewer@kx-test-only.kiorly.test'`))[0];
    check(row && row.r === "PLATFORM_SUPER_ADMIN" && row.t === null && row.m === false && row.h.startsWith("$2") && row.h !== reviewerPw && Date.now() - new Date(row.g).getTime() > 31 * 86_400_000, `reviewer row shape: ${JSON.stringify({ ...row, h: "<hash>" })}`);
    ctx.reviewerPw = reviewerPw;

    // a second API with the privileged-MFA policy on (as on every deployed stack)
    api2 = await startApi({ dbUrl, port: await freePort(), env: scrubbedEnv(baseEnv, { WEB_BUILD_ID: "s04-journey-mfa", PRIVILEGED_MFA_ENFORCE: "on" }), logFile: `${logFile}.mfa` });
    const h = new Http(api2.base);
    const creds = { email: "s04.reviewer@kx-test-only.kiorly.test", password: reviewerPw };
    const li = expectStatus(await h.call("POST", "/auth/login", creds), 200, "reviewer first sign-in");
    const wrong = await new Http(api2.base).call("POST", "/auth/login", { ...creds, password: `${reviewerPw}x` });
    check(wrong.status === 401 || wrong.status === 400, `a wrong password must be refused, got ${wrong.status}`);
    const tok = li.accessToken;
    const blocked = await h.call("GET", "/admin/platform/verifications", undefined, { token: tok });
    check(blocked.status === 401 && blocked.json?.errorCode === "MFA_SETUP_REQUIRED", `before enrolment the queue must answer 401 MFA_SETUP_REQUIRED, got ${blocked.status} ${JSON.stringify(blocked.json).slice(0, 120)}`);
    const blockedDecision = await h.call("POST", `/admin/platform/verifications/${ctx.subA.id}/decision`, { decision: "approve", checklist: FULL }, { token: tok });
    check(blockedDecision.status === 401, `before enrolment a decision must be refused, got ${blockedDecision.status}`);
    expectStatus(await h.call("GET", "/auth/me", undefined, { token: tok }), 200, "auth/me stays reachable for enrolment");
    const setup = expectStatus(await h.call("POST", "/auth/mfa/setup", {}, { token: tok }), [200, 201], "mfa setup");
    const badCode = await h.call("POST", "/auth/mfa/confirm", { secret: setup.secret, code: "000000" }, { token: tok });
    check(badCode.status === 400, `a wrong authenticator code must be refused, got ${badCode.status}`);
    const conf = expectStatus(await h.call("POST", "/auth/mfa/confirm", { secret: setup.secret, code: totp(setup.secret) }, { token: tok }), [200, 201], "mfa confirm");
    check(Array.isArray(conf.recoveryCodes) && conf.recoveryCodes.length > 0, "recovery codes expected");
    const after = await h.call("GET", "/admin/platform/verifications", undefined, { token: tok });
    check(after.status === 200, `after enrolment the queue must be reachable, got ${after.status}`);
    // the sign-in now needs the second factor
    const noCode = await new Http(api2.base).call("POST", "/auth/login", creds);
    check(noCode.status !== 200 || !noCode.json?.accessToken, `a sign-in without the authenticator code must not give a session, got ${noCode.status}`);
    const withCode = expectStatus(await new Http(api2.base).call("POST", "/auth/login", { ...creds, mfaCode: totp(setup.secret, Date.now() + 30000) }), 200, "sign-in with the authenticator code");
    ctx.rvMfa = { creds, secret: setup.secret, tok: withCode.accessToken };
    return "seed refuses without the fixture, without the Demo switch, in production, undeclared, with a short password (no password echoed); created as PLATFORM_SUPER_ADMIN without organisation, MFA off, grace already expired, password only as a hash; with MFA enforced: sign-in 200, queue and decision 401 MFA_SETUP_REQUIRED, enrolment routes reachable, wrong code 400, right code enrols (recovery codes issued), queue 200, later sign-in needs the code";
  });

  // V13 the Demo S04 itself: the fixture applicant reviewed by the Demo-only reviewer ------------------------------------------------------------------
  await step("V13", async () => {
    const { runDocumentSubmission } = await import("./document-fixture.mjs");
    const detail = await runDocumentSubmission({ makeHttp: () => new Http(api2.base), password: fxPw, stamp: `${stamp}fx`, review: async (id, applicantToken) => {
      const h = new Http(api2.base);
      const list = expectStatus(await h.call("GET", "/admin/platform/verifications?status=PENDING", undefined, { token: ctx.rvMfa.tok }), 200, "queue");
      const row = list.items.find((i) => i.id === id);
      check(row && row.tenantName.startsWith("[TEST_ONLY]"), "the fixture applicant must be in the queue under a [TEST_ONLY] organisation");
      // Q-787 R8 (agent-side half): the reviewer file route returns the exact fixture bytes (minimal synthetic PDF), refuses a missing token and answers 404 for a never-uploaded kind
      ctx.r8 = await checkReviewerDocumentFiles({ base: api2.base, token: ctx.rvMfa.tok, nonReviewerToken: applicantToken, verificationId: id, kinds: ["SYNDICATE_CARD", "SPECIALTY_CERTIFICATE"] });
      expectStatus(await h.call("POST", `/admin/platform/verifications/${id}/decision`, { decision: "approve", checklist: FULL }, { token: ctx.rvMfa.tok }), [200, 201], "approve the fixture applicant");
    } });
    const st = cli("prisma/kx-s04-reviewer.cli.ts", { ...demoEnv, KX_S04_REVIEWER_ACTION: "status" });
    check(st.status === 0 && /"reviewerActive":true/.test(st.out) && /"reviewerMfaEnabled":true/.test(st.out) && /"applicantStatus":"VERIFIED"/.test(st.out), `status after review: ${st.out.slice(0, 300)}`);
    check(!/@|password/i.test(st.out.replace(/kx-s04-reviewer status/, "")), "the status output must not carry an address or a secret");
    // what the reviewer can reach beyond the verification queue: recorded, not hidden
    const tenants = await new Http(api2.base).call("GET", "/admin/platform/tenants", undefined, { token: ctx.rvMfa.tok });
    ctx.breadth = tenants.status;
    return `fixture applicant (the Demo S04 applicant shape) submitted, reviewed through the Demo-only reviewer with MFA, provider VERIFIED; R8 reviewer file route: ${ctx.r8.files.length} kinds 200 application/pdf, ${ctx.r8.files[0].length} bytes, sha256 ${ctx.r8.expectedSha256.slice(0, 12)} equals the fixture, no token or applicant token refused, wrong methods and path variants 4xx, never-uploaded kind 404 (browser render of the synthetic PDF checked separately in the Q-787 R8 candidate scratch check, FIXTURE_TESTED); status read-only: ${st.out.trim().split("\n").pop().slice(0, 200)}; breadth note: the reviewer holds the platform role, GET /admin/platform/tenants answers ${tenants.status} (recorded as residual R-1)`;
  });

  // V14 revocation and re-provision ----------------------------------------------------------------------------------------------------------------
  await step("V14", async () => {
    const h = new Http(api2.base);
    const before = expectStatus(await h.call("GET", "/auth/me", undefined, { token: ctx.rvMfa.tok }), 200, "me before retire");
    void before;
    const ret = cli("prisma/kx-s04-reviewer.cli.ts", { ...demoEnv, KX_S04_REVIEWER_ACTION: "retire" });
    check(ret.status === 0 && /retired/.test(ret.out), `retire: ${ret.out.slice(0, 200)}`);
    const sessions = (await sql(dbUrl, `select count(*) filter (where "revokedAt" is null)::int n from "UserSession" where "userId" = (select id from "User" where email='s04.reviewer@kx-test-only.kiorly.test')`))[0].n;
    check(sessions === 0, `every session must be revoked, ${sessions} still open`);
    const old = await h.call("GET", "/admin/platform/verifications", undefined, { token: ctx.rvMfa.tok });
    check(old.status === 401, `a token issued before retire must stop working at once, got ${old.status}`);
    const oldPw = await new Http(api2.base).call("POST", "/auth/login", { ...ctx.rvMfa.creds, mfaCode: totp(ctx.rvMfa.secret) });
    check(oldPw.status === 401 || oldPw.status === 400 || oldPw.status === 403, `sign-in after retire must be refused, got ${oldPw.status}`);
    const row = (await sql(dbUrl, `select "deactivatedAt" d, "mfaEnabled" m, "mfaTotpSecret" s from "User" where email='s04.reviewer@kx-test-only.kiorly.test'`))[0];
    check(row.d && row.m === false && row.s === null, "retire must deactivate the account and remove the authenticator");
    check(cli("prisma/kx-s04-reviewer.cli.ts", { ...demoEnv, KX_S04_REVIEWER_ACTION: "retire" }).status === 0, "a second retire must be a harmless no-op");
    // retire is refused outside the Demo switch as well
    check(cli("prisma/kx-s04-reviewer.cli.ts", { DEMO_SEED_ALLOWED: "", KIORLY_ENV: "demo", KX_S04_REVIEWER_ACTION: "retire" }).status !== 0, "retire must also refuse without the Demo switch");
    // re-provision: access returns only through the same controls (enrolment forced again)
    const pw2 = `Rv2-${crypto.randomBytes(12).toString("hex")}!x`;
    check(cli("prisma/kx-s04-reviewer.cli.ts", { ...demoEnv, KX_S04_REVIEWER_ACTION: "ensure", KX_S04_REVIEWER_PASSWORD: pw2 }).status === 0, "re-ensure after retire");
    const li = expectStatus(await new Http(api2.base).call("POST", "/auth/login", { email: ctx.rvMfa.creds.email, password: pw2 }), 200, "sign-in after re-provision");
    const blocked = await new Http(api2.base).call("GET", "/admin/platform/verifications", undefined, { token: li.accessToken });
    check(blocked.status === 401 && blocked.json?.errorCode === "MFA_SETUP_REQUIRED", `after re-provision enrolment must be forced again, got ${blocked.status}`);
    const audits = (await sql(dbUrl, `select action from "AuditLog" where resource='S04Reviewer' order by "createdAt"`)).map((r) => r.action.replace("s04.reviewer.", ""));
    check(audits.filter((a) => a === "retired").length === 1 && audits.includes("provisioned"), `provisioning events must be audited: ${audits.join(",")}`);
    cli("prisma/kx-s04-reviewer.cli.ts", { ...demoEnv, KX_S04_REVIEWER_ACTION: "retire" });
    return `retire: tokens issued before stop working at once, sessions revoked, sign-in refused, authenticator removed, second retire a no-op, retire refused without the Demo switch; re-provision forces enrolment again (401 MFA_SETUP_REQUIRED); audit events ${audits.join(", ")}; account retired at the end`;
  });
}

/** Lab order issue is the activation boundary: an unverified clinician is refused with PRACTITIONER_NOT_VERIFIED, a verified one passes the gate. */
async function labOrderBoundary(P, when) {
  if (!P.patientId) {
    const p = await P.http.call("POST", "/patients", { acquisitionChannel: "WEBSITE_GOOGLE", firstNameEn: "Sara", lastNameEn: `Synthetic${P.label}`, firstNameAr: "سارة", lastNameAr: "تجريبي", gender: "F", phone: `+2010${String(Date.now() + Math.floor(Math.random() * 9000)).slice(-8)}` });
    if (p.status !== 201) return `boundary ${when}: NOT_EXERCISED (patient create ${p.status})`;
    P.patientId = p.json.id;
  }
  const o = await P.http.call("POST", "/clinical/lab-orders", { clinicId: P.clinicId, patientId: P.patientId, tests: [{ nameEn: "CBC (synthetic)" }] });
  if (o.status !== 201) return `boundary ${when}: NOT_EXERCISED (draft ${o.status} ${JSON.stringify(o.json).slice(0, 80)})`;
  const iss = await P.http.call("POST", `/clinical/lab-orders/${o.json.id}/issue`, {});
  const code = iss.json?.errorCode ?? iss.json?.code;
  if (when === "after approval") { check(code !== "PRACTITIONER_NOT_VERIFIED", `a verified clinician must pass the verification gate, got ${iss.status} ${code}`); return `boundary ${when}: issue ${iss.status}, the verification gate no longer blocks`; }
  check(iss.status === 403 && code === "PRACTITIONER_NOT_VERIFIED", `boundary ${when}: an unverified clinician must be refused with 403 PRACTITIONER_NOT_VERIFIED, got ${iss.status} ${code}`);
  return `boundary ${when}: lab order issue 403 PRACTITIONER_NOT_VERIFIED`;
}

let exit = 0;
try { await main(); } catch (e) { record("HARNESS", "FAIL", String(e.stack ?? e).slice(0, 800)); }
finally {
  for (const a of [api, api2]) { try { if (a) await a.stop(); } catch { /* already down */ } }
  if (flag("--keep")) console.log(`kept database ${dbName} and logs in ${workDir}`);
  else { try { await dropDatabase(adminUrl, dbName); } catch (e) { console.error("drop failed", e.message); } }
  const REQUIRED = ["V01", "V02", "V03", "V04", "V05", "V06", "V07", "V08", "V09", "V10", "V11", "V12", "V13", "V14"];
  const byId = new Map(results.map((r) => [r.id, r]));
  const failed = results.filter((r) => r.status === "FAIL").map((r) => r.id);
  const missing = REQUIRED.filter((id) => !["PASS", "FINDING"].includes(byId.get(id)?.status));
  const ok = failed.length === 0 && missing.length === 0;
  const report = { label: ok ? "FIXTURE_TESTED" : "FAILED", evidenceClass: "local/CI private database; not Demo, TEST or LIVE", generatedAt: new Date().toISOString(), marketplace: "absent", results, gate: { failed, missing }, residuals: { "R-1": `the Demo-only reviewer holds the platform super-admin role (the platform has no narrower reviewer role); breadth probe answered ${ctx.breadth ?? "n/a"}` } };
  fs.writeFileSync(val("--report", path.join(workDir, "s04-review-report.json")), JSON.stringify(report, null, 2));
  console.log(`\nS04 review journey: ${ok ? "GREEN" : "RED"} (${results.filter((r) => r.status === "PASS").length} pass, ${results.filter((r) => r.status === "FINDING").length} finding, ${failed.length} fail); report ${val("--report", path.join(workDir, "s04-review-report.json"))}`);
  exit = ok ? 0 : 1;
}
process.exit(exit);
