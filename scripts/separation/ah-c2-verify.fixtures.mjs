// Synthetic fixtures for the AH-C2 verifier (W644). FIXTURE_TESTED only: every number, SHA, agent session and
// review record here is invented for the test; none is evidence of AH-C2 and none ships in the real manifest.
// The positive fixture is derived from the REAL manifest rows (thresholds, authors, risk, repos) so a threshold or
// a family rule changed there is exercised here too.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stampRecord, C07_DATABASES } from './ah-c2-record-provenance.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REAL_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const clone = (o) => JSON.parse(JSON.stringify(o));
export const hex40 = (seed) => createHash('sha1').update(`w644-fixture-${seed}`).digest('hex');

const NOW = '2026-12-28T12:00:00Z';
const EXECUTED = '2026-12-28T10:00:00Z';
const VALID_UNTIL = '2026-12-31T10:00:00Z';

function measuredFor(row) {
  const m = {};
  for (const c of row.threshold.checks) m[c.metric] = c.value; // boundary value satisfies ==, >= and <=
  return m;
}

function familyOfAgent(policy, agent) {
  return policy.families.find((f) => f.prefixes.some((p) => agent === p || agent.startsWith(`${p}-`)));
}

// Rows 9 and 10 require an evidence class (Q-476, ruling R7): a TEST_VERIFIED run on the isolated TEST environment.
const TEST_CLASS_FIELDS = { evidenceClass: 'TEST_VERIFIED', sourceEnvironment: 'TEST', executionEnvironment: 'AWS_TEST_ISOLATED', snapshotId: null, snapshotSha256: null, schemaVersions: { platform: 'prisma-6' }, migrationVersions: { platform: '20261227120000_ledger_refs' } };

// Row 7 (D-b): the tool-written scratch facts a stamped LOCAL record carries.
export const GOOD_SCRATCH = Object.freeze({ freshEmptyPerRun: true, builtBy: 'migrate deploy', runsPerDatabase: Object.freeze(Object.fromEntries(C07_DATABASES.map((d) => [d, 3]))), restoredDump: false, testOrLiveContact: false });

export function evidenceBody(row, candidate, over = {}) {
  const shaSet = {};
  for (const r of row.applicableRepos) shaSet[r] = candidate.repos[r].sha;
  const body = {
    criterion: row.id, kind: row.requiredEvidenceKinds[0], environment: row.allowedEnvironments[0],
    command: `synthetic-command-c${row.id}`, expected: `expected-c${row.id}`, actual: `expected-c${row.id}`,
    skipped: 0, mockOnly: false, measured: measuredFor(row), shaSet,
    executedAtUtc: EXECUTED, validUntilUtc: VALID_UNTIL, ...(row.id === 9 || row.id === 10 ? TEST_CLASS_FIELDS : {}), ...over,
  };
  return row.id === 7 ? stampRecord(body, GOOD_SCRATCH) : body;
}

export function rewriteEvidence(ctx, id, fn) {
  const row = ctx.manifest.rows.find((r) => r.id === id);
  const file = row.evidence[0].file;
  const body = fn(JSON.parse(ctx.files[file]));
  ctx.files[file] = JSON.stringify(body);
  row.evidence[0].sha256 = sha(ctx.files[file]);
  return ctx;
}

export function buildPositive() {
  const manifest = JSON.parse(readFileSync(REAL_MANIFEST, 'utf8'));
  const repos = Object.keys(manifest.candidate.repos);
  repos.forEach((r) => { manifest.candidate.repos[r].sha = hex40(r); });
  const families = manifest.policy.families.filter((f) => f.reviewerEligible).map((f) => f.family);
  const files = {};
  const reviews = [];
  for (const row of manifest.rows) {
    row.blocker = null;
    const body = evidenceBody(row, manifest.candidate);
    const file = `evidence/c${row.id}.json`;
    files[file] = JSON.stringify(body);
    row.evidence = [{ file, sha256: sha(files[file]) }];
    const authorFamilies = new Set(row.authors.map((a) => familyOfAgent(manifest.policy, a.agent).family));
    const foreign = families.filter((f) => !authorFamilies.has(f));
    row.verifiers = [];
    for (let i = 0; i < row.verifierRequirement.minVerifiers; i += 1) {
      const fam = foreign[i % foreign.length];
      const v = { agent: `${fam}-v${i}`, session: `session-c${row.id}-${fam}-${i}` };
      row.verifiers.push(v);
      for (const repo of row.applicableRepos) {
        reviews.push({ criterion: row.id, 'review-repo': repo, 'review-head': manifest.candidate.repos[repo].sha, 'review-verdict': 'APPROVE', 'review-reviewer': v.agent, 'review-session': v.session, source: manifest.policy.trustedReviewSource, at: '2026-12-28T11:00:00Z' });
      }
    }
  }
  const remoteHeads = Object.fromEntries(repos.map((r) => [r, manifest.candidate.repos[r].sha]));
  return { manifest, files, reviews, remoteHeads, now: NOW };
}

export function evaluateFixture(mod, ctx) {
  return mod.evaluate(ctx.manifest, {
    now: ctx.now, reviews: ctx.reviews, remoteHeads: ctx.remoteHeads,
    readEvidence: (f) => (f in ctx.files ? ctx.files[f] : null), manifestSha256: 'f'.repeat(64),
  });
}

const rowIn = (ctx, id) => ctx.manifest.rows.find((r) => r.id === id);
const neg = (name, row, code, mutate, extra = {}) => ({ name, row, code, ...extra, build() { const c = buildPositive(); mutate(c); return c; } });

// The 8 negative fixtures required by the W639 design T15a.
export const NEGATIVES = [
  neg('author_equals_verifier', 11, 'SELF_APPROVAL', (c) => { const r = rowIn(c, 11); r.verifiers[0].agent = r.authors[0].agent; }),
  neg('same_family_single_verifier_risk4', 10, 'SAME_FAMILY', (c) => {
    const r = rowIn(c, 10); // risk 4, author family deepseek
    const v = { agent: 'deepseek-other', session: 'session-c10-other' };
    r.verifiers = [v];
    for (const repo of r.applicableRepos) c.reviews.push({ criterion: 10, 'review-repo': repo, 'review-head': c.manifest.candidate.repos[repo].sha, 'review-verdict': 'APPROVE', 'review-reviewer': v.agent, 'review-session': v.session, source: 'origin/main', at: '2026-12-28T11:30:00Z' });
  }),
  neg('stale_head', 11, 'STALE_HEAD', (c) => rewriteEvidence(c, 11, (e) => { e.shaSet.marketplace = hex40('older-head'); return e; })),
  neg('moved_remote_head', 11, 'MOVED_REMOTE', (c) => { c.remoteHeads.marketplace = hex40('moved-head'); }),
  neg('skipped_step', 3, 'SKIPPED', (c) => rewriteEvidence(c, 3, (e) => { e.skipped = 1; return e; })),
  neg('mock_only_evidence', 5, 'MOCK_ONLY', (c) => rewriteEvidence(c, 5, (e) => { e.mockOnly = true; return e; })),
  neg('missing_review_record', 8, 'NO_REVIEW_RECORD', (c) => {
    const v = rowIn(c, 8).verifiers[0];
    c.reviews = c.reviews.filter((r) => !(r.criterion === 8 && r['review-reviewer'] === v.agent));
  }),
  neg('review_record_for_older_head', 13, 'OLD_REVIEW_HEAD', (c) => {
    const rec = c.reviews.find((r) => r.criterion === 13);
    rec['review-head'] = hex40('older-review-head');
  }),
];

// Additional negatives that guard the remaining rule logic (each has a mutant in the test file).
export const EXTRA_NEGATIVES = [
  neg('same_session_alias_counts_once', 11, 'SAME_SESSION', (c) => {
    const r = rowIn(c, 11);
    r.verifiers[1].session = r.verifiers[0].session;
    for (const rec of c.reviews) if (rec.criterion === 11 && rec['review-reviewer'] === r.verifiers[1].agent) rec['review-session'] = r.verifiers[0].session;
  }),
  neg('expired_evidence', 11, 'EXPIRED', (c) => { c.now = '2026-12-31T11:00:00Z'; }),
  neg('hash_mismatch', 6, 'HASH_MISMATCH', (c) => { const f = rowIn(c, 6).evidence[0].file; c.files[f] = c.files[f].replace('expected-c6', 'tampered-c6'); }),
  neg('later_review_request_changes_decides', 9, 'REVIEW_NOT_APPROVED', (c) => {
    const first = c.reviews.find((r) => r.criterion === 9);
    c.reviews.push({ ...first, 'review-verdict': 'REQUEST_CHANGES', at: '2026-12-28T11:45:00Z' });
  }),
  neg('criterion_15_needs_1_to_14', 15, 'CRITERIA_1_14_NOT_ALL_MET', (c) => { rowIn(c, 4).evidence = []; }),
  neg('typed_status_is_invalid', 1, 'INVALID', (c) => { c.manifest.rows[0].status = 'MET'; }, { exitCode: 2 }),
];

// Evidence-handling negatives (review PR 750, W693): silently skipping either would otherwise pass.
export const EVIDENCE_NEGATIVES = [
  neg('evidence_file_missing', 11, 'EVIDENCE_FILE_MISSING', (c) => { delete c.files[rowIn(c, 11).evidence[0].file]; }),
  neg('evidence_unparseable', 11, 'EVIDENCE_UNREADABLE', (c) => {
    const row = rowIn(c, 11); const f = row.evidence[0].file;
    c.files[f] = '{ not json'; row.evidence[0].sha256 = sha(c.files[f]); // hash matches, content is not JSON
  }),
  // Q-901 (open definition D-b): the criterion 7 LOCAL record must be tool-written MEASURED evidence.
  neg('c07_hand_written_record', 7, 'C07_PROVENANCE_MISSING', (c) => rewriteEvidence(c, 7, (e) => { delete e.provenance; return e; })),
  neg('c07_edited_after_stamp', 7, 'C07_PROVENANCE_DIGEST_MISMATCH', (c) => rewriteEvidence(c, 7, (e) => { e.measured.services_booted += 1; return e; })),
  neg('c07_fixture_tested_alone', 7, 'C07_NO_TOOL_WRITTEN_MEASURED_RECORD', (c) => rewriteEvidence(c, 7, (e) => ({ ...e, kind: 'FIXTURE_TESTED' }))),
  neg('manifest_typed_reduced_independence', 11, 'REDUCED_INDEPENDENCE', (c) => { rowIn(c, 11).reducedIndependence = true; }),
];

// Risk 2 row 4 with a single verifier of the SAME family as the author (floor minForeignFamily 0): the verifier must
// label it itself, with the manifest boolean left false.
export function buildSameFamilyRisk2() {
  const c = buildPositive();
  const row = rowIn(c, 4);
  row.verifierRequirement = { minVerifiers: 1, minForeignFamily: 0 };
  row.reducedIndependence = false;
  const v = { agent: 'deepseek-peer', session: 'session-c4-peer' };
  row.verifiers = [v];
  c.reviews = c.reviews.filter((r) => r.criterion !== 4);
  for (const repo of row.applicableRepos) c.reviews.push({ criterion: 4, 'review-repo': repo, 'review-head': c.manifest.candidate.repos[repo].sha, 'review-verdict': 'APPROVE', 'review-reviewer': v.agent, 'review-session': v.session, source: c.manifest.policy.trustedReviewSource, at: '2026-12-28T11:00:00Z' });
  return c;
}

// Runs the positive and negative fixtures against a verifier module (the real one or a mutant).
export async function runBattery(mod) {
  const results = [];
  const attempt = (kind, name, fn) => {
    try { const detail = fn(); results.push({ kind, name, ok: detail === true, detail: detail === true ? '' : detail }); }
    catch (e) { results.push({ kind, name, ok: false, detail: `threw ${e.message}` }); }
  };
  attempt('positive', 'all_rows_met_and_eligible', () => {
    const rep = evaluateFixture(mod, buildPositive());
    return rep.verdict === 'ELIGIBLE_FOR_FOUNDER_SIGNATURE' && rep.exitCode === 0 && rep.summary.metOf14 === 14 ? true : `verdict ${rep.verdict}`;
  });
  const check = (kind, n) => attempt(kind, n.name, () => {
    const rep = evaluateFixture(mod, n.build());
    if (rep.verdict === 'ELIGIBLE_FOR_FOUNDER_SIGNATURE') return 'verdict stayed eligible';
    if (rep.exitCode !== (n.exitCode ?? 1)) return `exit ${rep.exitCode}`;
    if (n.exitCode === 2) return true;
    const row = rep.rows.find((r) => r.id === n.row);
    if (!row || row.state === 'MET') return `row ${n.row} state ${row?.state}`;
    return row.reasons.some((r) => r.code === n.code) ? true : `missing ${n.code}, got ${row.reasons.map((r) => r.code)}`;
  });
  NEGATIVES.forEach((n) => check('negative', n));
  EXTRA_NEGATIVES.forEach((n) => check('extra', n));
  EVIDENCE_NEGATIVES.forEach((n) => check('evidence', n));
  attempt('label', 'same_family_risk2_is_labelled_derived', () => {
    const rep = evaluateFixture(mod, buildSameFamilyRisk2());
    const row = rep.rows.find((r) => r.id === 4);
    if (row.state !== 'MET') return `row 4 state ${row.state}`;
    return row.reasons.some((r) => r.code === 'SAME_FAMILY_REDUCED_INDEPENDENCE') && row.reducedIndependenceDerived === true ? true : 'label missing';
  });
  attempt('label', 'foreign_family_is_not_labelled', () => {
    const rep = evaluateFixture(mod, buildPositive());
    return rep.rows.some((r) => r.reasons.some((x) => x.code === 'SAME_FAMILY_REDUCED_INDEPENDENCE')) ? 'positive fixture wrongly labelled' : true;
  });
  return results;
}
