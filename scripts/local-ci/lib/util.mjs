// Small shared helpers for the Kiorly Local CI runner. Zero dependencies (Node >= 24).
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

export const KCI_VERSION = '0.1.0';
export const CLASSES = [
  'FAST_PR_VALIDATION', 'AFFECTED_TESTS', 'FULL_REGRESSION', 'SECURITY_SCAN', 'ARCHITECTURE', 'INTEGRATION',
  'E2E_BROWSER', 'VISUAL', 'SCIENTIFIC_VALIDATION', 'RELEASE_QUALIFICATION', 'DEVICE_COMPATIBILITY',
];
/** Root of all private, per-device runner state. Never inside a repository. */
export const home = () => process.env.KCI_HOME || path.join(os.homedir(), '.kiorly-local-ci');

/** Deterministic JSON (sorted keys) so a signature or hash never depends on key order. */
export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Synchronous command without a shell. Returns { status, stdout, stderr }. */
export function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opts });
  return { status: r.status ?? (r.error ? 127 : 1), stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}
export const git = (cwd, args) => sh('git', args, { cwd });
export const isSha = (s) => /^[0-9a-f]{40}$/.test(String(s ?? ''));
