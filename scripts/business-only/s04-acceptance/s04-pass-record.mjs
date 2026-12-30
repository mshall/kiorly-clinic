#!/usr/bin/env node
/**
 * S04 PASS recording (Q-836, plan G-D). Decides whether the S04 step may be recorded PASS. OFFLINE and pure: it reads two JSON files, calls nothing.
 *
 * PASS only if ALL hold, otherwise PARTIAL with the reasons (fail closed; a missing, stale, malformed or Demo input is never PASS):
 *   - the evidence is labelled TEST_VERIFIED, class TEST, and names exactly the INJECTED designated environment (name, host, function);
 *   - it was measured within maxEvidenceAgeMs and not in the future;
 *   - the applicant is VERIFIED, the review queue is still 403 for the applicant, one approval was audited, the checklist is non-empty, reviewer MFA was on.
 * Demo is NOT TEST for formal acceptance (REG-DEMO-NOT-TEST): Demo evidence cannot match the designated environment and its class/label are refused outright.
 * The agent cannot read the audit object, so `measuredBy: founder-paste` is accepted and carried into the record as such; this script is not the AH-C2 verifier
 * and marks no criterion MET (scripts/separation/ah-c2-verify.mjs stays the only source of MET).
 *
 * CLI: s04-pass-record.mjs --designated-config <cfg.json> --evidence <evidence.json> [--out <record.json>]   (the record file is written ONLY on PASS)
 * Exit: 0 PASS; 3 not PASS; 2 usage or configuration error.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseDesignatedEnv, ConfigError } from "./designated-env.mjs";

export const MAX_EVIDENCE_BYTES = 4096;
const SCHEMA = "s04-pass-evidence/1";
const TOP = ["schema", "label", "environmentClass", "environmentName", "host", "functionName", "measuredAt", "measuredBy", "applicantStatus", "applicantReviewQueueStatus", "summary"];
const SUM = ["approvedCount", "checklistKeys", "reviewerMfaEnabled"];
const MEASURED_BY = new Set(["founder-paste", "agent-read"]);
const KEY_RE = /^[a-z][a-z0-9_]{0,39}$/;
const SKEW_MS = 5 * 60_000;

export function evaluatePass({ designated, evidence, now = Date.now() }) {
  const reasons = [];
  const no = (id, why) => reasons.push(`${id}: ${why}`);
  const done = () => ({ status: reasons.length ? "PARTIAL" : "PASS", reasons, evidenceLabel: reasons.length ? null : "TEST_VERIFIED", measuredBy: reasons.length ? null : evidence.measuredBy, environmentName: reasons.length ? null : designated.name, measuredAt: reasons.length ? null : evidence.measuredAt });
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) { no("EVIDENCE_MISSING", "no evidence object"); return done(); }
  let size = 0; try { size = Buffer.byteLength(JSON.stringify(evidence)); } catch { no("EVIDENCE_FORMAT", "not serialisable"); return done(); }
  if (size > MAX_EVIDENCE_BYTES) { no("EVIDENCE_SIZE", `over ${MAX_EVIDENCE_BYTES} bytes`); return done(); }
  for (const k of Object.keys(evidence)) if (!TOP.includes(k)) no("EVIDENCE_KEYS", `unknown field '${k.slice(0, 24)}'`);
  const sm = evidence.summary;
  if (sm && typeof sm === "object" && !Array.isArray(sm)) for (const k of Object.keys(sm)) if (!SUM.includes(k)) no("EVIDENCE_KEYS", `unknown summary field '${k.slice(0, 24)}'`);
  if (evidence.schema !== SCHEMA) no("SCHEMA", `expected ${SCHEMA}`);

  if (evidence.label !== "TEST_VERIFIED") no("LABEL", "evidence must be labelled TEST_VERIFIED (Demo or supplementary evidence never counts)");
  if (evidence.environmentClass !== "TEST") no("CLASS", "environmentClass must be TEST");
  if (evidence.environmentName !== designated.name) no("ENV_NAME", "does not name the designated environment");
  if (String(evidence.host ?? "").toLowerCase() !== designated.host) no("HOST", "does not match the designated host");
  if (evidence.functionName !== designated.functionName) no("FUNCTION", "does not match the designated function");

  const t = typeof evidence.measuredAt === "string" && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(evidence.measuredAt) ? Date.parse(evidence.measuredAt) : NaN;
  if (!Number.isFinite(t)) no("MEASURED_AT", "missing or not an ISO UTC time");
  else if (t > now + SKEW_MS) no("MEASURED_AT", "is in the future");
  else if (now - t > designated.maxEvidenceAgeMs) no("STALE", "older than the injected maxEvidenceAgeMs");
  if (!MEASURED_BY.has(evidence.measuredBy)) no("MEASURED_BY", "must be founder-paste or agent-read");

  if (evidence.applicantStatus !== "VERIFIED") no("APPLICANT_STATUS", "applicant is not VERIFIED");
  if (evidence.applicantReviewQueueStatus !== 403) no("QUEUE_DENIED", "the review queue must answer 403 to the applicant");
  if (!sm || typeof sm !== "object" || Array.isArray(sm)) no("SUMMARY", "missing");
  else {
    if (sm.approvedCount !== 1) no("APPROVED_COUNT", "exactly one clinician.verification.approved audit row is required");
    const ck = sm.checklistKeys;
    if (!Array.isArray(ck) || ck.length < 1 || ck.length > 32 || !ck.every((x) => typeof x === "string" && KEY_RE.test(x))) no("CHECKLIST", "1 to 32 checklist keys (lower_snake) required");
    if (sm.reviewerMfaEnabled !== true) no("REVIEWER_MFA", "reviewer MFA must be true");
  }
  return done();
}

function usage(m) { console.error(`usage error: ${m}`); return 2; }

export function main(argv) {
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!["--designated-config", "--evidence", "--out"].includes(a)) return usage(`unknown or unsafe option '${String(a).slice(0, 20)}'`);
    if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) return usage(`${a} needs a value`);
    opt[a.slice(2)] = argv[++i];
  }
  if (!opt["designated-config"]) return usage("--designated-config is required (the designated environment is injected, never defaulted)");
  if (!opt.evidence) return usage("--evidence is required");
  let designated, evidence;
  try { designated = parseDesignatedEnv(JSON.parse(readFileSync(opt["designated-config"], "utf8"))); } catch (e) { return usage(e instanceof ConfigError ? e.message : "cannot read or parse the designated config"); }
  try { evidence = JSON.parse(readFileSync(opt.evidence, "utf8")); } catch { evidence = undefined; }
  const r = evaluatePass({ designated, evidence });
  const rec = { ...r, recordedAt: new Date().toISOString(), note: "offline decision; not the AH-C2 verifier, marks no criterion MET" };
  console.log(JSON.stringify(rec));
  if (r.status !== "PASS") return 3;
  if (opt.out) writeFileSync(opt.out, JSON.stringify(rec, null, 2));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
