#!/usr/bin/env node
/**
 * Business-only journey step S11 (Q-440 G6, condition C-G6), called by aws-test-journey.sh after its guard. Evidence label: BUILT (FIXTURE_TESTED by
 * aws-test-journey.test.sh; never executed against any environment by its author).
 *
 * Routes and codes read from apps/api/src/direct-site/direct-site.controller.ts (controller `direct/v1` under the global prefix `api/v1`, main.ts):
 *   GET  direct/v1/clinics/:clinicId/slots        200 (slot list with channel DIRECT)
 *   POST direct/v1/holds                           201 (Nest POST default; the same Idempotency-Key and slot returns the same hold, again 201)
 *   POST direct/v1/bookings                        201 (same key = idempotent replay of the same appointment, again 201; source always CLINIC_LINK)
 *   GET  direct/v1/bookings/:externalRef           200 (read by the key the booking was confirmed with; never a new key)
 *   POST direct/v1/bookings/:externalRef/cancel    200 (@HttpCode(200))
 *   flag OFF: 403 { code: FEATURE_DISABLED, key: clinic.direct_site_api_v1, scope } (feature-disabled.exception.ts, require-feature.ts)
 * Every call is signed with `signKiorlyRequest` from @kiorly/contracts (the scheme DirectSiteAuthGuard verifies: full path with the global prefix, no query).
 *
 * BO_DIRECT_PHASE=n0: before the founder gate, signed slots for clinic A must be the 403 FEATURE_DISABLED scope global shape (row S11-N0).
 * BO_DIRECT_PHASE=booking (default): P1 slots, P2 hold twice, P3 confirm twice, P4 read by ref, N1 slots for clinic B (tenant B org OFF: 403 scope org).
 * S11 is PASS only when all of those hold AND S11-N0 PASS is recorded earlier in the same run dir (current journey.tsv or a rotated journey.<n>.tsv from
 * test-window.sh aws_phase; regular files only, never symlinks/other folders); then the synthetic booking is cancelled (row S11c).
 * Direct exit code: 0 ONLY when an S11 PASS row was emitted and every emitted row in this run is PASS. Phase n0 alone (S11-N0 only, no S11 row) exits 1
 * by design; aws-test-journey.sh ignores the helper exit code and grades its own journey.tsv rows, so a clean N0 shell step still exits 0 there.
 * Prints `ROW <id> <status> <detail>` lines; appends step, method, route template, status and ms to requests.tsv. The client secret comes from the environment,
 * stays in memory and is never printed or recorded; ids, bodies and headers are never recorded.
 */
import { appendFileSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const DIRECT_SITE_FLAG_KEY = "clinic.direct_site_api_v1";
export const S11_EXPECT = Object.freeze({ slots: 200, hold: 201, confirm: 201, read: 200, cancel: 200, featureDisabled: 403 });
const TIMEOUT_MS = 20_000;
const REPO = join(dirname(fileURLToPath(import.meta.url)), "../../..");

const env = process.env;
const emittedRows = [];
const row = (id, status, detail) => { emittedRows.push({ id, status }); process.stdout.write(`ROW\t${id}\t${status}\t${String(detail).replace(/[\t\r\n]+/g, " ")}\n`); };
const isFeatureDisabled = (r, scope) => r.status === S11_EXPECT.featureDisabled && r.json?.code === "FEATURE_DISABLED" && r.json?.key === DIRECT_SITE_FLAG_KEY && r.json?.scope === scope;
const shape = (r) => `${r.status || "000"}${r.json?.code ? ` ${r.json.code}` : ""}${r.json?.scope ? ` scope ${r.json.scope}` : ""}`;

async function loadSigner() {
  try {
    const req = createRequire(join(REPO, "apps/api/package.json"));
    const { signKiorlyRequest } = await import(pathToFileURL(req.resolve("@kiorly/contracts")).href);
    return typeof signKiorlyRequest === "function" ? signKiorlyRequest : null;
  } catch {
    return null;
  }
}

function client(sign, base, requestsFile) {
  const basePath = new URL(base).pathname.replace(/\/+$/, "");
  return async function call(method, route, template, { body, idem, query } = {}) {
    const url = new URL(base.replace(/\/+$/, "") + route);
    if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const raw = body === undefined ? undefined : JSON.stringify(body);
    const signed = sign({ clientKey: env.BO_DIRECT_CLIENT_KEY, clientSecret: env.BO_DIRECT_CLIENT_SECRET, method, path: url.pathname, body: raw });
    const headers = { ...signed.headers, ...(raw === undefined ? {} : { "content-type": "application/json" }), ...(idem ? { "Idempotency-Key": idem } : {}) };
    const t0 = Date.now();
    let status = 0;
    let json = null;
    try {
      const r = await fetch(url, { method, headers, body: raw, signal: AbortSignal.timeout(TIMEOUT_MS) });
      status = r.status;
      json = await r.json().catch(() => null);
    } catch {
      status = 0;
    }
    appendFileSync(requestsFile, `S11\t${method}\t${basePath}${template}\t${status || "000"}\t${Date.now() - t0}\n`);
    return { status, json };
  };
}

function missing(names) {
  return names.filter((n) => !(env[n] ?? "").trim());
}

function slotQuery() {
  const day = 86_400_000;
  return {
    clinicianId: env.BO_DIRECT_CLINICIAN_A,
    typeId: env.BO_DIRECT_TYPE_A,
    from: env.BO_DIRECT_FROM || new Date(Date.now() + day).toISOString(),
    to: env.BO_DIRECT_TO || new Date(Date.now() + 8 * day).toISOString(),
  };
}

const slotsRoute = (clinicId) => `/direct/v1/clinics/${encodeURIComponent(clinicId)}/slots`;
const SLOTS_T = "/direct/v1/clinics/:clinicId/slots";

async function phaseN0(call) {
  const r = await call("GET", slotsRoute(env.BO_DIRECT_CLINIC_A), SLOTS_T, { query: slotQuery() });
  if (isFeatureDisabled(r, "global")) row("S11-N0", "PASS", `before the gate: signed slots 403 FEATURE_DISABLED key ${DIRECT_SITE_FLAG_KEY} scope global`);
  else row("S11-N0", "FAIL", `before the gate: signed slots answered ${shape(r)} (want 403 FEATURE_DISABLED scope global)`);
}

function n0Recorded() {
  if (!env.FI_OUT) return false;
  let names;
  try { names = readdirSync(env.FI_OUT); } catch { return false; }
  const archives = names.filter((n) => /^journey(?:\.\d+)?\.tsv$/.test(n)).sort();
  for (const name of archives) {
    try {
      const full = join(env.FI_OUT, name);
      if (!lstatSync(full).isFile()) continue;
      if (readFileSync(full, "utf8").split("\n").some((l) => l.startsWith("S11-N0\tPASS\t"))) return true;
    } catch { /* unreadable entry ignored; never read outside FI_OUT */ }
  }
  return false;
}

async function phaseBooking(call) {
  const problems = [];
  const want = (cond, msg) => { if (!cond) problems.push(msg); };
  const key = (env.BO_DIRECT_BOOKING_ID || `kx-s11-${env.FI_RUN_ID || "run"}-${Date.now()}`).trim();

  const p1 = await call("GET", slotsRoute(env.BO_DIRECT_CLINIC_A), SLOTS_T, { query: slotQuery() });
  want(p1.status === S11_EXPECT.slots, `P1 slots ${shape(p1)} (want 200)`);
  want(p1.json?.channel === "DIRECT", "P1 slots channel is not DIRECT");
  const slot = Array.isArray(p1.json?.slots) ? p1.json.slots[0] : undefined;
  let appointmentId = null;
  let confirmed = false;
  if (p1.status !== S11_EXPECT.slots || !slot?.startsAt) {
    want(false, "P1 returned no bookable slot; P2-P4 not run");
  } else {
    const holdBody = { clinicId: env.BO_DIRECT_CLINIC_A, clinicianId: env.BO_DIRECT_CLINICIAN_A, typeId: env.BO_DIRECT_TYPE_A, startsAt: slot.startsAt, ...(slot.endsAt ? { endsAt: slot.endsAt } : {}) };
    const h1 = await call("POST", "/direct/v1/holds", "/direct/v1/holds", { body: holdBody, idem: key });
    const h2 = await call("POST", "/direct/v1/holds", "/direct/v1/holds", { body: holdBody, idem: key });
    want(h1.status === S11_EXPECT.hold && Boolean(h1.json?.id) && h1.json?.externalRef === key, `P2 hold ${shape(h1)} (want 201 with the key echoed)`);
    want(h2.status === S11_EXPECT.hold && h2.json?.id === h1.json?.id, `P2 repeat ${shape(h2)} (want 201, the same hold)`);

    const bookBody = {
      ...holdBody,
      holdExternalRef: key,
      patient: { phone: env.BO_DIRECT_PATIENT_PHONE, firstNameEn: env.BO_DIRECT_PATIENT_FIRST || "[TEST] S11", lastNameEn: env.BO_DIRECT_PATIENT_LAST || "Synthetic" },
      marketplaceConsentGranted: true,
      remindersConsentGranted: true,
    };
    const c1 = await call("POST", "/direct/v1/bookings", "/direct/v1/bookings", { body: bookBody, idem: key });
    const c2 = await call("POST", "/direct/v1/bookings", "/direct/v1/bookings", { body: bookBody, idem: key });
    confirmed = c1.status === S11_EXPECT.confirm && Boolean(c1.json?.appointmentId);
    appointmentId = c1.json?.appointmentId ?? null;
    want(confirmed && c1.json?.bookingSource === "CLINIC_LINK" && c1.json?.externalReference === key, `P3 confirm ${shape(c1)} source ${c1.json?.bookingSource ?? "-"} (want 201 CLINIC_LINK)`);
    const distinct = new Set([c1.json?.appointmentId, c2.json?.appointmentId].filter(Boolean)).size;
    want(c2.status === S11_EXPECT.confirm && distinct === 1, `P3 repeat ${shape(c2)}, ${distinct} distinct bookings (want 201 and 1)`);

    const ref = `/direct/v1/bookings/${encodeURIComponent(key)}`;
    const p4 = await call("GET", ref, "/direct/v1/bookings/:externalRef");
    want(p4.status === S11_EXPECT.read && p4.json?.appointmentId === appointmentId && p4.json?.bookingSource === "CLINIC_LINK", `P4 read by ref ${shape(p4)} (want 200, the same CLINIC_LINK booking)`);
  }

  const n1 = await call("GET", slotsRoute(env.BO_DIRECT_CLINIC_B), SLOTS_T, { query: slotQuery() });
  want(isFeatureDisabled(n1, "org"), `N1 tenant B slots ${shape(n1)} (want 403 FEATURE_DISABLED scope org)`);
  want(n0Recorded(), "N0 (403 FEATURE_DISABLED scope global before the gate) is not recorded as PASS earlier in this run id");

  if (problems.length) row("S11", "FAIL", problems.join("; "));
  else row("S11", "PASS", "signed P1 slots 200, P2 hold 201 x2 same hold, P3 confirm 201 x2 one CLINIC_LINK booking, P4 read 200; N0 403 scope global, N1 403 scope org");

  if (confirmed) {
    const x = await call("POST", `/direct/v1/bookings/${encodeURIComponent(key)}/cancel`, "/direct/v1/bookings/:externalRef/cancel", { body: {} });
    row("S11c", x.status === S11_EXPECT.cancel ? "PASS" : "FAIL", `synthetic booking cancelled: ${shape(x)} (want 200)`);
  }
}

async function main() {
  if (env.FI_GUARDED !== "1" || !env.FI_OUT) { process.stderr.write("s11-direct: run through aws-test-journey.sh --execute (guard not passed)\n"); process.exit(3); }
  const phase = (env.BO_DIRECT_PHASE || "booking").trim();
  const id = phase === "n0" ? "S11-N0" : "S11";
  if (phase !== "n0" && phase !== "booking") return row(id, "FAIL", `BO_DIRECT_PHASE must be n0 or booking (got ${phase})`);
  const need = ["BO_DIRECT_BASE_URL", "BO_DIRECT_CLIENT_KEY", "BO_DIRECT_CLIENT_SECRET", "BO_DIRECT_CLINIC_A", "BO_DIRECT_CLINICIAN_A", "BO_DIRECT_TYPE_A",
    ...(phase === "booking" ? ["BO_DIRECT_CLINIC_B", "BO_DIRECT_PATIENT_PHONE"] : [])];
  const gaps = missing(need);
  if (gaps.length) return row(id, "BLOCKED", `missing ${gaps.join(", ")} (synthetic DIRECT_SITE client, [TEST] clinics A and B, synthetic patient phone); not green`);
  const sign = await loadSigner();
  if (!sign) return row(id, "FAIL", "signer unavailable: @kiorly/contracts not resolvable from apps/api (npm ci); no unsigned call is made");
  const call = client(sign, env.BO_DIRECT_BASE_URL, join(env.FI_OUT, "requests.tsv"));
  if (phase === "n0") await phaseN0(call);
  else await phaseBooking(call);
}

main().catch((e) => { row((env.BO_DIRECT_PHASE || "").trim() === "n0" ? "S11-N0" : "S11", "FAIL", `helper error ${e?.name ?? "Error"}`); })
  .then(() => {
    const hasS11Pass = emittedRows.some((r) => r.id === "S11" && r.status === "PASS");
    const allPass = emittedRows.length > 0 && emittedRows.every((r) => r.status === "PASS");
    if (!hasS11Pass || !allPass) {
      process.exitCode = 1;
      process.stderr.write("s11-direct: direct exit requires an S11 PASS row and zero non-PASS rows (n0 phase records S11-N0 only)\n");
    }
  });
