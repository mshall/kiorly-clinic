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
  if (row.id === 14) Object.assign(m, { direct_push_class_a: 0, direct_push_class_b: 0, direct_push_class_c: 0 }); // D7b: a C14 record carries the classifier result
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
    executedAtUtc: EXECUTED, validUntilUtc: VALID_UNTIL, ...(row.id === 14 ? { notes: `classifier baseline ${'1'.repeat(64)} rules ${'2'.repeat(64)} report ${'3'.repeat(64)}; direct 0; B/C (repo:sha:class:path, dispositioned marked): none` } : {}), ...(row.id === 9 || row.id === 10 ? TEST_CLASS_FIELDS : {}), ...over,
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

// Hermetic manifests (c4 tests) take the N7 entry and the row 2 knownGap from here so they stay valid under the fail-closed N7 rule.
export const N7_ROW2_KNOWN_GAP = 'N7 (old login role retirement) is a mandatory C15 prerequisite; fixture.';
export const n7Entry = () => clone(JSON.parse(readFileSync(REAL_MANIFEST, 'utf8')).c15Prerequisites[0]);
// SEP-N7-H0 Option 2: a valid, head-bound, independently verified N7 record (synthetic) for the C15 prerequisite.
export const N7_CHECKS_TRUE = Object.freeze({ revocationExecuted: true, legacyRoleCannotAuthenticate: true, independentServicesOperational: true, noUnauthorizedCrossDatabaseAccess: true, rollbackPrepared: true, runtimeEvidenceRecorded: true, dependenciesVerifiedBeforeRevocation: true });
export function n7Body(manifest, over = {}) {
  const pr = manifest.c15Prerequisites[0];
  const shaSet = {};
  for (const r of pr.applicableRepos) shaSet[r] = manifest.candidate.repos[r].sha;
  return {
    prerequisite: 'N7', kind: 'MEASURED', environment: 'TEST', command: 'synthetic-command-n7', expected: 'expected-n7', actual: 'expected-n7', skipped: 0, mockOnly: false,
    ...TEST_CLASS_FIELDS, executionEnvironment: 'AWS_TEST_RUNTIME', evidenceClass: 'TEST_RUNTIME_VERIFIED',
    checks: { ...N7_CHECKS_TRUE }, shaSet, executedAtUtc: EXECUTED, validUntilUtc: VALID_UNTIL,
    executedBy: { agent: 'claude-n7-exec', session: 'session-n7-exec' }, verifiedBy: { agent: 'kimi-n7-verify', session: 'session-n7-verify' }, ...over,
  };
}
export function addN7Record(ctx) {
  const pr = ctx.manifest.c15Prerequisites[0];
  const file = 'evidence/n7.json';
  ctx.files[file] = JSON.stringify(n7Body(ctx.manifest));
  pr.evidence = [{ file, sha256: sha(ctx.files[file]) }];
  for (let i = ctx.reviews.length - 1; i >= 0; i -= 1) if (ctx.reviews[i].criterion === 'N7') ctx.reviews.splice(i, 1);
  for (const repo of pr.applicableRepos) ctx.reviews.push({ criterion: 'N7', 'review-repo': repo, 'review-head': ctx.manifest.candidate.repos[repo].sha, 'review-verdict': 'APPROVE', 'review-reviewer': 'kimi-n7-verify', 'review-session': 'session-n7-verify', source: ctx.manifest.policy.trustedReviewSource, at: '2026-12-28T11:00:00Z' });
  return ctx;
}
export function rewriteN7(ctx, fn) {
  const pr = ctx.manifest.c15Prerequisites[0];
  const file = pr.evidence[0].file;
  ctx.files[file] = JSON.stringify(fn(JSON.parse(ctx.files[file])));
  pr.evidence[0].sha256 = sha(ctx.files[file]);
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
  addN7Record({ manifest, files, reviews });
  const remoteHeads = Object.fromEntries(repos.map((r) => [r, manifest.candidate.repos[r].sha]));
  return { manifest, files, reviews, remoteHeads, now: NOW };
}

export function evaluateFixture(mod, ctx) {
  return mod.evaluate(ctx.manifest, {
    now: ctx.now, reviews: ctx.reviews, remoteHeads: ctx.remoteHeads,
    readEvidence: (f) => (f in ctx.files ? ctx.files[f] : null), manifestSha256: 'f'.repeat(64),
    c14Recheck: () => [], // H3: fixtures stand in for a clean recheck; c14-recheck.test.mjs runs the real one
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

// SEP-N7-H0 Option 2 negatives: each must leave criterion 15 BLOCKED with N7_PREREQUISITE_UNMET (or the manifest INVALID, exit 2).
const n7 = (name, mutate, extra = {}) => neg(name, 15, 'N7_PREREQUISITE_UNMET', mutate, extra);
const n7Code = (name, code, mutate) => ({ name, n7Code: code, row: 15, code: 'N7_PREREQUISITE_UNMET', build() { const c = buildPositive(); mutate(c); return c; } });
export const N7_NEGATIVES = [
  n7('n7_prerequisite_removed_from_manifest', (c) => { delete c.manifest.c15Prerequisites; }, { exitCode: 2 }),
  n7('n7_prerequisite_id_renamed', (c) => { c.manifest.c15Prerequisites[0].id = 'N8'; }, { exitCode: 2 }),
  n7('n7_required_check_removed_from_manifest', (c) => { c.manifest.c15Prerequisites[0].requiredChecks.pop(); }, { exitCode: 2 }),
  n7('n7_row2_blocker_nulled_without_prerequisite', (c) => { c.manifest.c15Prerequisites = []; c.manifest.rows[1].blocker = null; }, { exitCode: 2 }),
  n7('n7_row2_knowngap_stops_naming_n7', (c) => { c.manifest.rows[1].knownGap = 'Phase B roles not applied on TEST.'; }, { exitCode: 2 }),
  n7Code('n7_record_missing', 'N7_RECORD_MISSING', (c) => { c.manifest.c15Prerequisites[0].evidence = []; }),
  n7Code('n7_record_file_missing', 'N7_RECORD_MISSING', (c) => { delete c.files['evidence/n7.json']; }),
  n7Code('n7_record_hash_mismatch', 'N7_HASH_MISMATCH', (c) => { c.files['evidence/n7.json'] = c.files['evidence/n7.json'].replace('expected-n7', 'tampered'); }),
  n7Code('n7_record_for_wrong_head', 'N7_STALE_HEAD', (c) => rewriteN7(c, (e) => { e.shaSet.clinic = hex40('older-n7-head'); return e; })),
  n7Code('n7_review_bound_to_older_head', 'N7_REVIEW_NOT_VALID', (c) => { for (const r of c.reviews) if (r.criterion === 'N7') r['review-head'] = hex40('older-n7-review'); }),
  n7Code('n7_no_independent_verifier_record', 'N7_NO_INDEPENDENT_VERIFIER', (c) => rewriteN7(c, (e) => { delete e.verifiedBy; return e; })),
  n7Code('n7_verifier_same_as_executor', 'N7_NO_INDEPENDENT_VERIFIER', (c) => rewriteN7(c, (e) => { e.verifiedBy = { ...e.executedBy }; return e; })),
  n7Code('n7_verifier_same_family_as_executor', 'N7_NO_INDEPENDENT_VERIFIER', (c) => rewriteN7(c, (e) => { e.verifiedBy = { agent: 'claude-other', session: 'session-other' }; return e; })),
  n7Code('n7_verifier_is_c02_author', 'N7_NO_INDEPENDENT_VERIFIER', (c) => rewriteN7(c, (e) => { e.verifiedBy = { agent: c.manifest.rows[1].authors[0].agent, session: 'session-x' }; return e; })),
  n7('n7_applicable_repos_narrowed_to_clinic', (c) => { c.manifest.c15Prerequisites[0].applicableRepos = ['clinic']; }, { exitCode: 2 }),
  n7('n7_requirements_shrunk_to_one', (c) => { c.manifest.c15Prerequisites[0].requirements = ['x']; }, { exitCode: 2 }),
  n7Code('n7_stale_marketplace_head_in_record', 'N7_STALE_HEAD', (c) => rewriteN7(c, (e) => { e.shaSet.marketplace = hex40('old-mp'); e.shaSet['provider-services'] = hex40('old-ps'); return e; })),
  n7Code('n7_review_verdict_changes_requested', 'N7_REVIEW_NOT_VALID', (c) => { for (const r of c.reviews) if (r.criterion === 'N7') r['review-verdict'] = 'CHANGES_REQUESTED'; }),
  n7Code('n7_review_source_untrusted', 'N7_REVIEW_NOT_VALID', (c) => { for (const r of c.reviews) if (r.criterion === 'N7') r.source = 'local-dir'; }),
  n7Code('n7_record_not_labelled_n7', 'N7_WRONG_RECORD', (c) => rewriteN7(c, (e) => { e.prerequisite = 'N8'; return e; })),
  n7Code('n7_environment_not_allowed', 'N7_ENV_NOT_ALLOWED', (c) => rewriteN7(c, (e) => { e.environment = 'LOCAL'; return e; })),
  n7Code('n7_executor_unrecognised_agent_fails_closed', 'N7_NO_INDEPENDENT_VERIFIER', (c) => rewriteN7(c, (e) => { e.executedBy = { agent: 'mystery-bot', session: 'session-mystery' }; return e; })),
  n7Code('n7_review_record_missing', 'N7_NO_REVIEW_RECORD', (c) => { c.reviews = c.reviews.filter((r) => r.criterion !== 'N7'); }),
  n7Code('n7_not_run_record', 'N7_CHECK_NOT_TRUE', (c) => rewriteN7(c, (e) => { e.checks = {}; return e; })),
  n7Code('n7_partial_fields', 'N7_CHECK_NOT_TRUE', (c) => rewriteN7(c, (e) => { delete e.checks.noUnauthorizedCrossDatabaseAccess; return e; })),
  n7Code('n7_one_field_flipped', 'N7_CHECK_NOT_TRUE', (c) => rewriteN7(c, (e) => { e.checks.legacyRoleCannotAuthenticate = false; return e; })),
  n7Code('n7_truthy_string_is_not_true', 'N7_CHECK_NOT_TRUE', (c) => rewriteN7(c, (e) => { e.checks.revocationExecuted = 'true'; return e; })),
  n7Code('n7_stale_evidence', 'N7_EXPIRED', (c) => rewriteN7(c, (e) => { e.validUntilUtc = '2026-12-28T11:00:00Z'; return e; })),
  n7Code('n7_mock_evidence', 'N7_KIND_NOT_ACCEPTED', (c) => rewriteN7(c, (e) => { e.mockOnly = true; return e; })),
  n7Code('n7_wrong_evidence_class', 'N7_EVIDENCE_CLASS', (c) => rewriteN7(c, (e) => { e.evidenceClass = 'LOCAL_VERIFIED'; return e; })),
  n7Code('n7_skipped_step', 'N7_SKIPPED', (c) => rewriteN7(c, (e) => { e.skipped = 1; return e; })),
  n7Code('n7_c02_not_met_blocks', 'N7_C02_NOT_MET', (c) => { c.manifest.rows[1].evidence = []; }),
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
  N7_NEGATIVES.forEach((n) => attempt('n7', n.name, () => {
    const rep = evaluateFixture(mod, n.build());
    if (rep.verdict === 'ELIGIBLE_FOR_FOUNDER_SIGNATURE') return 'verdict stayed eligible';
    if (n.exitCode === 2) return rep.exitCode === 2 ? true : `exit ${rep.exitCode}`;
    const r15 = rep.rows.find((r) => r.id === 15);
    if (rep.exitCode !== 1 || r15.state === 'MET') return `exit ${rep.exitCode}, C15 ${r15.state}`;
    // named reason on the prerequisite itself, and criterion 15 blocked by it (unless C02 itself is the cause: C15 is then NOT_MET)
    const pr = rep.c15Prerequisites?.[0];
    if (!pr || pr.state !== 'N7_PREREQUISITE_UNMET' || !pr.reasons.some((x) => x.code === n.n7Code)) return `prerequisite ${JSON.stringify(pr?.reasons?.map((x) => x.code))}`;
    if (n.n7Code !== 'N7_C02_NOT_MET' && !r15.reasons.some((x) => x.code === n.code)) return `C15 reasons ${r15.reasons.map((x) => x.code)}`;
    return true;
  }));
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
