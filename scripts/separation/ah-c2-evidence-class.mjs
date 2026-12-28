// AH-C2 evidence classes (founder decision 28 Dec 2026, ANSWER 20261228T1105Z; Q-387, Q-476). ONE module imported by both
// `ah-c2-evidence-record.mjs` (writer side) and `ah-c2-verify.mjs` (verifier side). It imports nothing from either (no cycle).
// Pure functions, no I/O.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// Evidence classes (founder decision 28 Dec 2026, ANSWER 20261228T1105Z, Q-387). Optional and additive: a record without
// evidenceClass validates exactly as before; once present, every CLASS_FIELDS key is required and must agree with the class.
// `environment` is the value matched against the manifest allowedEnvironments; a snapshot record never says TEST, so its
// acceptance by a row is a manifest text change the coordinator registers.
export const CLASS_FIELDS = Object.freeze(['evidenceClass', 'sourceEnvironment', 'executionEnvironment', 'snapshotId', 'snapshotSha256', 'schemaVersions', 'migrationVersions']);
export const SOURCE_ENVIRONMENTS = Object.freeze(['TEST', 'SYNTHETIC']);
export const EXECUTION_ENVIRONMENTS = Object.freeze(['LOCAL_LOOPBACK', 'AWS_TEST_ISOLATED', 'AWS_TEST_RUNTIME']);
export const EVIDENCE_CLASSES = Object.freeze({
  LOCAL_VERIFIED: Object.freeze({ source: 'SYNTHETIC', execution: Object.freeze(['LOCAL_LOOPBACK']), environment: 'LOCAL', snapshotRequired: false, criterionEvidence: false }),
  TEST_SNAPSHOT_VERIFIED: Object.freeze({ source: 'TEST', execution: Object.freeze(['LOCAL_LOOPBACK']), environment: 'TEST_SNAPSHOT', snapshotRequired: true, criterionEvidence: true }),
  TEST_VERIFIED: Object.freeze({ source: 'TEST', execution: Object.freeze(['AWS_TEST_ISOLATED']), environment: 'TEST', snapshotRequired: false, criterionEvidence: true }),
  TEST_RUNTIME_VERIFIED: Object.freeze({ source: 'TEST', execution: Object.freeze(['AWS_TEST_RUNTIME']), environment: 'TEST', snapshotRequired: false, criterionEvidence: true }),
});
const HEX64 = /^[0-9a-f]{64}$/;
const SNAPSHOT_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/;
const DB_NAME = /^[a-z][a-z0-9_-]{0,62}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,127}$/;
// Class fields only; `ev.environment` is read for the class agreement. Returns [] for a record without any class field.
export function validateEvidenceClass(ev) {
  if (!isObj(ev)) return ['record must be a JSON object'];
  const errs = [];
  const has = (k) => Object.hasOwn(ev, k);
  if (!has('evidenceClass')) {
    for (const k of CLASS_FIELDS) if (has(k)) errs.push(`${k} requires evidenceClass (${Object.keys(EVIDENCE_CLASSES).join('|')}); a half-classed record is refused`);
    if (ev.environment === EVIDENCE_CLASSES.TEST_SNAPSHOT_VERIFIED.environment) errs.push(`environment ${ev.environment} is reserved for evidenceClass TEST_SNAPSHOT_VERIFIED`);
    return errs;
  }
  const cls = ev.evidenceClass;
  if (typeof cls !== 'string' || !Object.hasOwn(EVIDENCE_CLASSES, cls)) return [`evidenceClass must be one of ${Object.keys(EVIDENCE_CLASSES).join('|')}`];
  const spec = EVIDENCE_CLASSES[cls];
  for (const k of CLASS_FIELDS) if (!has(k)) errs.push(`missing key "${k}" (required with evidenceClass)`);
  if (has('sourceEnvironment')) {
    if (!SOURCE_ENVIRONMENTS.includes(ev.sourceEnvironment)) errs.push(`sourceEnvironment must be one of ${SOURCE_ENVIRONMENTS.join('|')}`);
    else if (ev.sourceEnvironment !== spec.source) errs.push(`evidenceClass ${cls} needs sourceEnvironment ${spec.source}, got ${ev.sourceEnvironment}`);
  }
  if (has('executionEnvironment')) {
    if (!EXECUTION_ENVIRONMENTS.includes(ev.executionEnvironment)) errs.push(`executionEnvironment must be one of ${EXECUTION_ENVIRONMENTS.join('|')}`);
    else if (!spec.execution.includes(ev.executionEnvironment)) errs.push(`evidenceClass ${cls} cannot run on executionEnvironment ${ev.executionEnvironment} (allowed: ${spec.execution.join('|')}); a LOCAL_LOOPBACK run carries only LOCAL_VERIFIED or TEST_SNAPSHOT_VERIFIED`);
  }
  if (ev.environment !== spec.environment) errs.push(`evidenceClass ${cls} must carry environment ${spec.environment}, got ${JSON.stringify(ev.environment)}`);
  if (has('snapshotId') && ev.snapshotId !== null && !(typeof ev.snapshotId === 'string' && SNAPSHOT_ID.test(ev.snapshotId) && !ev.snapshotId.split('/').includes('..'))) errs.push('snapshotId must be null or 1..200 characters of A-Za-z0-9._:/- without ".." segments');
  if (has('snapshotSha256') && ev.snapshotSha256 !== null && !(typeof ev.snapshotSha256 === 'string' && HEX64.test(ev.snapshotSha256))) errs.push('snapshotSha256 must be null or 64 lowercase hex');
  if (has('snapshotId') && has('snapshotSha256') && (ev.snapshotId === null) !== (ev.snapshotSha256 === null)) errs.push('snapshotId and snapshotSha256 are both set or both null');
  if (spec.snapshotRequired) {
    if (has('snapshotId') && ev.snapshotId === null) errs.push(`evidenceClass ${cls} requires a snapshotId`);
    if (has('snapshotSha256') && ev.snapshotSha256 === null) errs.push(`evidenceClass ${cls} requires a 64-hex snapshotSha256`);
  }
  for (const k of ['schemaVersions', 'migrationVersions']) {
    if (!has(k)) continue;
    const v = ev[k];
    if (!isObj(v) || Object.keys(v).length === 0 || !Object.entries(v).every(([db, ver]) => DB_NAME.test(db) && typeof ver === 'string' && VERSION.test(ver))) errs.push(`${k} must be a non-empty map of database name (a-z0-9_-) to version string (A-Za-z0-9._:+-)`);
  }
  return errs;
}

