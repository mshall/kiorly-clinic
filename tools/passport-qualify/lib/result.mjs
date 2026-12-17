// Result model shared by every PASSPORT_SCALE_01 qualification tool (ps-08).
// Rule from Part A section 28: a missing device, SDK, credential or flag gate is UNVERIFIED (or BLOCKED), never PASS.
export const STATUS = Object.freeze({
  PASS: 'PASS',
  FAIL: 'FAIL',
  UNVERIFIED: 'UNVERIFIED',
  BLOCKED: 'BLOCKED',
  NOT_APPLICABLE: 'NOT_APPLICABLE',
});

/** PASS always carries a non-empty evidence reference. A PASS without evidence is turned into a FAIL. */
export function pass(evidence, note = '') {
  if (!evidence || String(evidence).trim() === '') return { status: STATUS.FAIL, evidence: null, note: 'PASS claimed without evidence' };
  return { status: STATUS.PASS, evidence: String(evidence), note };
}
export const fail = (evidence, note) => ({ status: STATUS.FAIL, evidence: evidence ?? null, note });
export const unverified = (note) => ({ status: STATUS.UNVERIFIED, evidence: null, note });
export const blocked = (note, unblock) => ({ status: STATUS.BLOCKED, evidence: null, note, unblock });
export const notApplicable = (note) => ({ status: STATUS.NOT_APPLICABLE, evidence: null, note });

const ORDER = [STATUS.FAIL, STATUS.BLOCKED, STATUS.UNVERIFIED, STATUS.PASS, STATUS.NOT_APPLICABLE];
/** Weakest status wins; NOT_APPLICABLE never weakens a result. */
export function weakest(statuses) {
  const real = statuses.filter((s) => s !== STATUS.NOT_APPLICABLE);
  if (real.length === 0) return STATUS.NOT_APPLICABLE;
  return real.reduce((a, b) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b));
}
export function tally(statuses) {
  const t = { PASS: 0, FAIL: 0, UNVERIFIED: 0, BLOCKED: 0, NOT_APPLICABLE: 0 };
  for (const s of statuses) t[s] += 1;
  return t;
}
export const LOCALES = Object.freeze(['ar', 'en', 'fr', 'es']);
export const isRtl = (l) => l === 'ar';
