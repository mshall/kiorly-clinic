// AH-C2 evidence record provenance (Q-901; open definition D-b of criterion 7, class A). ONE module imported by both
// `ah-c2-evidence-record.mjs` (writer side: stampRecord) and `ah-c2-verify.mjs` (verifier side: validateProvenance).
// Pure functions, no I/O, no imports from either. FIXTURE_TESTED only.
//
// What this proves and what it does not: a stamped record carries the writer name, the record version, the scratch facts of
// the D-b clauses and a digest over its own body. The verifier recomputes the digest, so a record that was typed by hand
// without the stamp, or edited after stamping, is refused. It is NOT a signature: someone who deliberately recomputes the
// digest can forge it, which is why the two independent verifiers still check the run itself (review records on the exact
// head). Fail closed: anything missing or odd-typed is a problem, never a pass.
import { createHash } from 'node:crypto';

export const PROVENANCE_VERSION = 'ah-c2-evidence-record/1';
export const PROVENANCE_WRITER = 'ah-c2-evidence-record.mjs';
export const C07_DATABASES = Object.freeze(['kiorly_clinic', 'kiorly_marketplace', 'kiorly_provider', 'platform']);
export const C07_MIN_RUNS_PER_DATABASE = 3;
const PROVENANCE_KEYS = ['recordVersion', 'writtenBy', 'bodyDigest', 'scratch'];
const SCRATCH_KEYS = ['freshEmptyPerRun', 'builtBy', 'runsPerDatabase', 'restoredDump', 'testOrLiveContact'];
const HEX64 = /^[0-9a-f]{64}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const sameKeys = (obj, keys) => Object.keys(obj).length === keys.length && keys.every((k) => Object.hasOwn(obj, k));

// Canonical JSON: keys sorted at every depth, so the digest does not depend on key order.
export function canonicalJson(v) {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

// Digest over the record without provenance.bodyDigest (the digest cannot cover itself).
export function bodyDigest(ev) {
  const copy = JSON.parse(JSON.stringify(ev));
  if (isObj(copy.provenance)) delete copy.provenance.bodyDigest;
  return createHash('sha256').update(canonicalJson(copy)).digest('hex');
}

// Writer side: the only function that produces a provenance block.
export function stampRecord(body, scratch) {
  const out = JSON.parse(JSON.stringify(body));
  out.provenance = { recordVersion: PROVENANCE_VERSION, writtenBy: PROVENANCE_WRITER, bodyDigest: '', scratch: JSON.parse(JSON.stringify(scratch)) };
  out.provenance.bodyDigest = bodyDigest(out);
  return out;
}

// Verifier side. Returns { state, code } where state is null when the record is a tool-written, untampered record that
// satisfies every machine-checkable D-b clause. Fixed codes only: nothing taken from the record is ever echoed.
//   BLOCKED  = unproven (missing or odd-typed block, digest not matching): the record cannot be treated as tool-written
//   NOT_MET  = proven violation of a D-b clause (restored dump, TEST or LIVE contact, fewer than 3 runs, not fresh/empty)
export function checkProvenance(ev) {
  const p = isObj(ev) ? ev.provenance : undefined;
  if (!isObj(p)) return { state: 'BLOCKED', code: 'C07_PROVENANCE_MISSING' };
  if (!sameKeys(p, PROVENANCE_KEYS) || p.recordVersion !== PROVENANCE_VERSION || p.writtenBy !== PROVENANCE_WRITER) return { state: 'BLOCKED', code: 'C07_PROVENANCE_MALFORMED' };
  if (typeof p.bodyDigest !== 'string' || !HEX64.test(p.bodyDigest)) return { state: 'BLOCKED', code: 'C07_PROVENANCE_MALFORMED' };
  const s = p.scratch;
  if (!isObj(s) || !sameKeys(s, SCRATCH_KEYS) || typeof s.freshEmptyPerRun !== 'boolean' || typeof s.restoredDump !== 'boolean' || typeof s.testOrLiveContact !== 'boolean' || s.builtBy !== 'migrate deploy') return { state: 'BLOCKED', code: 'C07_PROVENANCE_MALFORMED' };
  const runs = s.runsPerDatabase;
  if (!isObj(runs) || !sameKeys(runs, C07_DATABASES) || !C07_DATABASES.every((d) => Number.isInteger(runs[d]) && runs[d] >= 0)) return { state: 'BLOCKED', code: 'C07_PROVENANCE_MALFORMED' };
  if (p.bodyDigest !== bodyDigest(ev)) return { state: 'BLOCKED', code: 'C07_PROVENANCE_DIGEST_MISMATCH' };
  if (s.restoredDump !== false) return { state: 'NOT_MET', code: 'C07_RESTORED_DUMP' };
  if (s.testOrLiveContact !== false) return { state: 'NOT_MET', code: 'C07_TEST_OR_LIVE_CONTACT' };
  if (s.freshEmptyPerRun !== true) return { state: 'NOT_MET', code: 'C07_SCRATCH_NOT_FRESH' };
  if (!C07_DATABASES.every((d) => runs[d] >= C07_MIN_RUNS_PER_DATABASE)) return { state: 'NOT_MET', code: 'C07_TOO_FEW_RUNS' };
  return { state: null, code: null };
}
