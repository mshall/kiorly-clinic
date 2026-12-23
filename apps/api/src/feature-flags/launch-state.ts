/**
 * Launch-day opening of launch-locked flags on the live pilot / production (founder 23 Dec 2026: all flags end ON everywhere,
 * the gates only decide WHEN).
 *
 * The live stack declares no test environment (see `unmanaged-env-declaration.ts`), so launch-locked flags stay closed until a SIGNED
 * launch-state file produced by the release evaluator (`launch-gates/tools/sign-launch-state.mjs`) says the candidate is ready:
 *   - evaluator verdict ELIGIBLE_FOR_FOUNDER_REVIEW with every G01-G20 a current PASS,
 *   - recorded founder approval naming this target, repository and exact build SHA, not expired,
 *   - Ed25519 signature verified with the public keyring (key ids, validity windows, revocation list) baked into the image next to the state file.
 * Both files live at a fixed path inside the build (no environment variable chooses a path, a key or a verdict), so changing them needs a
 * merged commit and a new image. A missing or invalid file, an expired approval, a different SHA or a missing key = CLOSED.
 *
 * MFA-gated flags (gate text names an MFA step-up) are NEVER opened by this path: they stay human-only through the Control Center.
 * An explicit OFF at any scope (kill switch) still wins; managed mode is unchanged (snapshots decide).
 */
import { createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

export const LAUNCH_STATE_TARGET = "clinic-live-pilot";
export const LAUNCH_STATE_REPO = "kiorly-clinic";
export const LAUNCH_STATE_VERDICT = "ELIGIBLE_FOR_FOUNDER_REVIEW";
const MANDATORY = Array.from({ length: 20 }, (_, i) => `G${String(i + 1).padStart(2, "0")}`);

export type LaunchState = {
  version: 1;
  /** Id of the signing key in the public keyring (rotation: overlapping ids). */
  kid: string;
  candidateId: string;
  target: string;
  repo: string;
  sha: string;
  verdict: string;
  gates: Record<string, string>;
  founderApproved: boolean;
  issuedAtUtc: string;
  expiresAtUtc: string;
};
export type LaunchStateFile = { state: LaunchState; signature: string };
/** PUBLIC verification material only (shipped in the image). `revoked` must be present (an array, possibly empty) or the verifier fails closed. */
export type LaunchKeyring = { keys: Array<{ kid: string; publicKeyPem: string; notBeforeUtc: string; notAfterUtc: string }>; revoked: string[] };

/** Canonical bytes that are signed: the state object with sorted keys. Shared with the signer tool (same algorithm). */
export function canonicalLaunchState(state: LaunchState): string {
  const sort = (v: unknown): unknown => (Array.isArray(v) ? v.map(sort) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])])) : v);
  return JSON.stringify(sort(state));
}

export function verifyLaunchState(file: LaunchStateFile | null, keyring: LaunchKeyring | null, ctx: { now?: number; buildSha?: string }): boolean {
  try {
    if (!file || !keyring || !file.state || typeof file.signature !== "string" || !Array.isArray(keyring.keys) || !Array.isArray(keyring.revoked)) return false;
    const s = file.state;
    const now = ctx.now ?? Date.now();
    const key = keyring.keys.find((k) => k.kid === s.kid);
    if (!s.kid || !key || keyring.revoked.includes(s.kid)) return false; // unknown/unauthorised signer or revoked key
    if (!(Date.parse(key.notBeforeUtc) <= now) || !(Date.parse(key.notAfterUtc) > now)) return false; // key outside its validity window
    const ok = verify(null, Buffer.from(canonicalLaunchState(s)), createPublicKey(key.publicKeyPem), Buffer.from(file.signature, "base64"));
    if (!ok) return false;
    if (s.version !== 1 || s.target !== LAUNCH_STATE_TARGET || s.repo !== LAUNCH_STATE_REPO) return false;
    if (s.verdict !== LAUNCH_STATE_VERDICT || s.founderApproved !== true) return false;
    if (!MANDATORY.every((g) => s.gates?.[g] === "PASS")) return false;
    if (!(Date.parse(s.expiresAtUtc) > now) || !(Date.parse(s.issuedAtUtc) <= now)) return false;
    if (!ctx.buildSha || ctx.buildSha !== s.sha) return false;
    return true;
  } catch {
    return false;
  }
}

type Source = () => { file: LaunchStateFile | null; keyring: LaunchKeyring | null };
const DIR = path.join(__dirname, "..", "..", "..", "launch-state"); // apps/api/launch-state (src/feature-flags -> apps/api, same depth in dist/src/feature-flags)
const defaultSource: Source = () => {
  const read = (n: string): string | null => {
    try {
      return readFileSync(path.join(DIR, n), "utf8");
    } catch {
      return null;
    }
  };
  const raw = read("launch-state.json");
  const ring = read("launch-state.keyring.json");
  return { file: raw ? (JSON.parse(raw) as LaunchStateFile) : null, keyring: ring ? (JSON.parse(ring) as LaunchKeyring) : null };
};
let source: Source = defaultSource;

/** Test seam: refused outside NODE_ENV=test so no runtime path can swap the source. */
export function setLaunchStateSourceForTests(s: Source | null): void {
  if (process.env.NODE_ENV !== "test") throw new Error("setLaunchStateSourceForTests is only available when NODE_ENV=test");
  source = s ?? defaultSource;
}

/** True only when a valid, current, signed launch state names this exact build. Never throws. */
export function launchStateOpen(now = Date.now()): boolean {
  try {
    const { file, keyring } = source();
    return verifyLaunchState(file, keyring, { now, buildSha: process.env.WEB_BUILD_ID?.trim() });
  } catch {
    return false;
  }
}

/** MFA-gated flags are human-only: the launch state never opens them. */
export function isMfaGatedFlag(def: { gate: string | null }): boolean {
  return /mfa/i.test(def.gate ?? "");
}
