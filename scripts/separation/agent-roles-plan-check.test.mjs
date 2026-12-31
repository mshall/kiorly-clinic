import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { hashDocs, workingTreeFs, gitFs, parseFixtureStrict } from './agent-roles-doc-hash.mjs';
import { EXPECTED_ADD, EXPECTED_CHANGE, EXPECTED_COUNTS, DEFERRED_N7, checkAgentRolesPlan, formatReport, printTargets } from './agent-roles-plan-check.mjs';

const SHA = 'b'.repeat(64);
const D = dirname(fileURLToPath(import.meta.url));
const rc = (name, actions, type = 'aws_ssm_document', extra = {}) => ({ address: `${type}.${name}`, type, change: { actions, before: {}, after: {}, ...extra } });
const good = () => [...EXPECTED_ADD.map((n) => rc(n, ['create'])), ...EXPECTED_CHANGE.map((n) => rc(n, ['update'])), rc('other_doc', ['no-op'])];
const run = (changes, o = {}, top = {}) => checkAgentRolesPlan(JSON.stringify({ resource_changes: changes, ...top }), { planSha256: SHA, ...o });
const codes = (r) => r.violations.map((x) => x.code);

test('expected set: 19 add + 17 change, unique, 36 targets (includes b4-verify from PR 1056, the platform rolecheck from PR 1096 and the 3 platform switch documents from PR 1115)', () => {
  assert.equal(EXPECTED_ADD.length, 19); assert.equal(EXPECTED_CHANGE.length, 17);
  assert.equal(new Set([...EXPECTED_ADD, ...EXPECTED_CHANGE]).size, 36);
  assert.equal(printTargets().length, 36);
  assert.ok(EXPECTED_ADD.includes('marketplace_split_b4_verify'), 'Q-835 b4-verify document must be in the add set');
  assert.ok(printTargets().includes('-target=aws_ssm_document.marketplace_split_b4_verify'));
});
test('the platform rolecheck document (PR 1096) is KNOWN: in the add set, in the targets, exact name resolves; a plan without it stops and a plan creating it passes', () => {
  assert.ok(EXPECTED_ADD.includes('platform_split_rolecheck') && !EXPECTED_CHANGE.includes('platform_split_rolecheck'));
  assert.ok(printTargets().includes('-target=aws_ssm_document.platform_split_rolecheck'));
  assert.equal(run(good()).verdict, 'PASS'); assert.ok(run(good()).adds.includes('aws_ssm_document.platform_split_rolecheck'));
  const without = good().filter((x) => x.address !== 'aws_ssm_document.platform_split_rolecheck');
  const r = run(without); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('COUNT_MISMATCH')); assert.deepEqual(r.missing, ['aws_ssm_document.platform_split_rolecheck']);
  assert.equal(run([...without, rc('platform_split_rolecheck', ['update'])]).verdict, 'STOP', 'created as an in-place change is refused');
  assert.equal(run([...good(), rc('platform_split_rolecheck', ['delete'])]).verdict, 'STOP', 'the zero destroy rule still applies to it');
  assert.equal(run([...good(), rc('platform_split_rolecheck', ['delete', 'create'])], { looseCounts: true }).verdict, 'STOP', 'replace is refused even with --loose-counts');
  assert.equal(run([...good(), rc('platform_split_rolecheck_x', ['create'])]).verdict, 'STOP', 'a sibling name is not widened in');
});
test('a plan that omits b4-verify (the stale 14 add / 28) stops on count and missing', () => {
  const stale = good().filter((x) => x.address !== 'aws_ssm_document.marketplace_split_b4_verify');
  const r = run(stale); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('COUNT_MISMATCH'));
  assert.deepEqual(r.missing, ['aws_ssm_document.marketplace_split_b4_verify']);
});
test('exact 19 add / 17 change / 0 destroy passes; no-op ignored', () => {
  const r = run(good()); assert.equal(r.verdict, 'PASS'); assert.deepEqual(r.counts, { add: 19, change: 17, destroy: 0, noop: 1, other: 0 });
  assert.match(formatReport(r), /^PASS agent-roles plan: 19 add, 17 change/);
});
test('the stale "1 add" plan stops on count', () => {
  const r = run([rc('platform_split_rolesplit', ['create'])]); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('COUNT_MISMATCH'));
});
test('any destroy or replace stops', () => {
  assert.ok(codes(run([...good(), rc('db_split_read', ['delete'])])).includes('DESTROY'));
  assert.ok(codes(run([...good(), rc('db_split_read', ['delete', 'create'])])).includes('REPLACE'));
  assert.equal(run([...good(), rc('db_split_read', ['create', 'delete'])]).verdict, 'STOP');
});
test('a document outside the allowed set stops', () => {
  const r = run([...good(), rc('db_split_create_db', ['update'])]); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('OUTSIDE_SET'));
});
test('IAM, KMS and bucket policy changes are POLICY_CHANGE and stop', () => {
  for (const t of ['aws_iam_role', 'aws_iam_policy', 'aws_kms_key_policy', 'aws_s3_bucket_policy', 'aws_iam_role_policy_attachment']) {
    const r = run([...good(), rc('x', ['update'], t)]); assert.equal(r.verdict, 'STOP', t); assert.ok(codes(r).includes('POLICY_CHANGE'), t);
  }
  assert.ok(codes(run([...good(), rc('x', ['create'], 'aws_sns_topic_policy')])).includes('POLICY_CHANGE'));
});
test('other non-document resources stop as OUTSIDE_SET', () => {
  assert.ok(codes(run([...good(), rc('x', ['create'], 'aws_ssm_association')])).includes('OUTSIDE_SET'));
});
test('create/update confusion and missing documents stop', () => {
  const swapped = good().map((x) => (x.address.endsWith('.db_split_read') ? rc('db_split_read', ['create']) : x));
  assert.ok(codes(run(swapped)).includes('CREATE_EXPECTED_AS_CHANGE'));
  assert.equal(run(good().slice(1)).verdict, 'STOP');
});
test('import, moved state, errored, incomplete, deferred stop', () => {
  assert.ok(codes(run([...good(), rc('x', ['no-op'], 'aws_ssm_document', { importing: { id: 'x' } })])).includes('STATE_CHANGE'));
  assert.ok(codes(run([...good(), { ...rc('x', ['no-op']), previous_address: 'a.b' }])).includes('STATE_CHANGE'));
  assert.equal(run(good(), {}, { errored: true }).verdict, 'STOP');
  assert.equal(run(good(), {}, { complete: false }).verdict, 'STOP');
  assert.equal(run(good(), {}, { deferred_changes: [{}] }).verdict, 'STOP');
});
test('a malformed entry beside 36 good ones stops, also with --loose-counts', () => {
  const bad = [
    { address: 'aws_ssm_document.db_split_read', type: 'aws_ssm_document', change: { actions: [] } },
    { address: 'aws_ssm_document.db_split_read', type: 'aws_ssm_document', change: { actions: [1] } },
    { address: 'aws_ssm_document.has space', type: 'aws_ssm_document', change: { actions: ['update'] } },
    { address: 42, change: { actions: ['update'] } },
    { address: 'aws_ssm_document.x' },
    null,
    'text',
  ];
  for (const m of bad) {
    for (const o of [{}, { looseCounts: true }]) {
      const r = run([...good(), m], o);
      assert.equal(r.verdict, 'STOP', JSON.stringify(m));
      assert.ok(codes(r).includes('MALFORMED_ENTRY'), JSON.stringify(m));
      assert.ok(r.counts.other >= 1, JSON.stringify(m));
    }
  }
});
test('--loose-counts relaxes only the count, never destroy or policy', () => {
  assert.equal(run(good().slice(1), { looseCounts: true }).verdict, 'PASS');
  assert.equal(run([...good(), rc('db_split_read', ['delete'])], { looseCounts: true }).verdict, 'STOP');
  assert.equal(run([...good(), rc('r', ['update'], 'aws_iam_role')], { looseCounts: true }).verdict, 'STOP');
});
test('--loose-counts never widens the exact names: sibling, prefix and suffix names of known documents stay OUTSIDE_SET and hard (review 277 G1)', () => {
  for (const name of ['platform_split_rolecheck_x', 'platform_split_rolecheck2', 'platform_split_rolechec', 'xplatform_split_rolecheck', 'platform_split_rolesplit_x', 'marketplace_split_b4_verify_x']) {
    const r = run([...good(), rc(name, ['create'])], { looseCounts: true }); assert.equal(r.verdict, 'STOP', name); assert.ok(codes(r).includes('OUTSIDE_SET'), `${name}: ${codes(r)}`);
    const u = run([...good(), rc(name, ['update'])], { looseCounts: true }); assert.equal(u.verdict, 'STOP', `update ${name}`); assert.ok(codes(u).includes('OUTSIDE_SET'), `update ${name}: ${codes(u)}`);
  }
  assert.equal(run([...good().filter((x) => x.address !== 'aws_ssm_document.platform_split_rolecheck'), rc('platform_split_rolecheck_x', ['create'])], { looseCounts: true }).verdict, 'STOP', 'a sibling cannot stand in for the missing document');
  assert.equal(run(good(), { looseCounts: true }).verdict, 'PASS');
});
test('report never prints values; invalid input rejected', () => {
  const r = run([...good(), { address: 'aws_iam_role.r', type: 'aws_iam_role', change: { actions: ['update'], before: { secret: 'S3CRET' }, after: { secret: 'T0P' } } }]);
  assert.ok(!formatReport(r).includes('S3CRET') && !formatReport(r).includes('T0P'));
  assert.throws(() => checkAgentRolesPlan('{}', { planSha256: 'x' }));
  assert.throws(() => checkAgentRolesPlan('not json', { planSha256: SHA }));
  assert.equal(checkAgentRolesPlan('{}', { planSha256: SHA }).verdict, 'INVALID');
});
test('CLI: exit codes 0, 1, 2 and --print-targets', () => {
  const d = mkdtempSync(join(tmpdir(), 'arpc-'));
  try {
    const ok = join(d, 'ok.json'); const bad = join(d, 'bad.json');
    writeFileSync(ok, JSON.stringify({ resource_changes: good() })); writeFileSync(bad, JSON.stringify({ resource_changes: [...good(), rc('r', ['delete'], 'aws_iam_role')] }));
    const S = join(D, 'agent-roles-plan-check.mjs');
    assert.equal(spawnSync('node', [S, '--plan-json', ok, '--plan-sha256', SHA]).status, 0);
    assert.equal(spawnSync('node', [S, '--plan-json', bad, '--plan-sha256', SHA]).status, 1);
    assert.equal(spawnSync('node', [S, '--plan-json', ok]).status, 2);
    const t = spawnSync('node', [S, '--print-targets'], { encoding: 'utf8' });
    assert.equal(t.status, 0); assert.equal(t.stdout.trim().split('\n').length, 36);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

// ---- A7: counts are exact and every stack document is classified exactly once ----
const stackDir = join(D, '..', '..', 'infra', 'tofu', 'live', 'staging', 'frankfurt', 'agent-roles');
const stackDocs = () => {
  const out = [];
  for (const f of readdirSync(stackDir).filter((x) => x.endsWith('.tf'))) for (const m of readFileSync(join(stackDir, f), 'utf8').matchAll(/^resource "aws_ssm_document" "([a-z0-9_]+)"/gm)) out.push(m[1]);
  return out;
};
/** Documents in the stack that are neither created nor changed by the sitting (already in state, content unchanged). A new document must be classified in the checker or here. */
const UNCHANGED = [
  'analytics_smoke_read', 'analytics_smoke_write', 'db_split_append_host_list', 'db_split_create_db',
  'host_triage_diskwatch', 'host_triage_safe_clean', 'host_triage_grow_root', 'host_triage_read', 'host_triage_patch_reconcile', 'host_triage_clean',
  'pay_owner_port_e2e', 'provider_flags_read', 'provider_flags_register', 'provider_flags_verify',
  'provider_split_restore_drill', 'provider_split_services_state', 'provider_split_rehearsal', 'provider_split_env',
  'provider_split_snapshot', 'provider_split_read',
];
test('A7 literal counts equal the list lengths (changing a list or a count alone fails)', () => {
  assert.deepEqual({ ...EXPECTED_COUNTS }, { add: 19, change: 17, destroy: 0, documents: 36 });
  assert.equal(EXPECTED_ADD.length, EXPECTED_COUNTS.add); assert.equal(EXPECTED_CHANGE.length, EXPECTED_COUNTS.change);
  assert.equal(EXPECTED_ADD.length + EXPECTED_CHANGE.length, EXPECTED_COUNTS.documents);
  assert.equal(new Set(EXPECTED_ADD).size, EXPECTED_ADD.length, 'no duplicate add name');
  assert.equal(new Set([...EXPECTED_ADD, ...EXPECTED_CHANGE, ...DEFERRED_N7]).size, EXPECTED_ADD.length + EXPECTED_CHANGE.length + DEFERRED_N7.length, 'no name in two sets');
});
test('A7 every aws_ssm_document in the stack .tf files is classified exactly once (add, change, deferred N7 or unchanged); no unknown, no stale name', () => {
  const docs = stackDocs();
  assert.equal(new Set(docs).size, docs.length, 'no duplicate resource name in the stack');
  const classified = [...EXPECTED_ADD, ...EXPECTED_CHANGE, ...DEFERRED_N7, ...UNCHANGED];
  assert.equal(new Set(classified).size, classified.length, 'a name is classified once');
  assert.deepEqual([...docs].sort(), [...classified].sort());
  assert.equal(docs.length, 58);
  assert.deepEqual(DEFERRED_N7, ['n7_legacy_login_retire', 'n7_legacy_login_restore']);
});
test('A7 the 3 platform switch documents (A5) are in the add set and targets; the 2 N7 documents (A6) are never targeted and stop a plan', () => {
  for (const n of ['platform_split_switch_write_env', 'platform_split_switch_remove_env', 'platform_split_switch_verify']) {
    assert.ok(EXPECTED_ADD.includes(n) && !EXPECTED_CHANGE.includes(n), n); assert.ok(printTargets().includes(`-target=aws_ssm_document.${n}`), n);
    const r = run(good().filter((x) => x.address !== `aws_ssm_document.${n}`)); assert.equal(r.verdict, 'STOP', n); assert.deepEqual(r.missing, [`aws_ssm_document.${n}`]);
  }
  for (const n of DEFERRED_N7) {
    assert.ok(!printTargets().some((t) => t.includes(n)), `${n} is never a sitting target`);
    for (const a of ['create', 'update']) for (const o of [{}, { looseCounts: true }]) {
      const r = run([...good(), rc(n, [a])], o); assert.equal(r.verdict, 'STOP', `${n} ${a}`); assert.ok(codes(r).includes('OUTSIDE_SET'), `${n} ${a}`);
    }
  }
});
test('A7 mutants: dropping a name, off-by-one counts and add/change swaps are all refused', () => {
  const dropOne = good().filter((x) => x.address !== 'aws_ssm_document.platform_split_switch_verify');
  assert.equal(run(dropOne).verdict, 'STOP'); assert.ok(codes(run(dropOne)).includes('COUNT_MISMATCH'));
  assert.equal(run([...good(), rc('extra_doc', ['create'])]).verdict, 'STOP', 'one extra add');
  assert.equal(run(good().filter((x) => x.address !== 'aws_ssm_document.db_split_read')).verdict, 'STOP', 'one change fewer');
  const swapAdd = good().map((x) => (x.address.endsWith('.platform_split_switch_verify') ? rc('platform_split_switch_verify', ['update']) : x));
  assert.ok(codes(run(swapAdd)).includes('CHANGE_EXPECTED_AS_CREATE'));
  const swapChg = good().map((x) => (x.address.endsWith('.provider_split_p5') ? rc('provider_split_p5', ['create']) : x));
  assert.ok(codes(run(swapChg)).includes('CREATE_EXPECTED_AS_CHANGE'));
  assert.equal(run(good().map((x) => (x.address.endsWith('.platform_split_migrate') ? rc('platform_split_migrate', ['update']) : x))).verdict, 'STOP');
  assert.equal(run(good().map((x) => (x.address.endsWith('.provider_split_p5') ? rc('provider_split_p5', ['update']) : x))).verdict, 'PASS');
  assert.equal(run([...good(), rc('platform_split_switch_verify', ['delete'])]).verdict, 'STOP');
});

// ---- A7 round 1: the classification is proven from content against the recorded baseline hashes, not from a hand-written list ----
const FIX_TEXT = readFileSync(join(D, 'fixtures', 'agent-roles-doc-hashes.json'), 'utf8');
const FIX = parseFixtureStrict(FIX_TEXT);
const fixClass = (n) => { const x = FIX.documents[n]; return x.baseline === null ? (DEFERRED_N7.includes(n) ? 'deferred' : 'add') : x.baseline !== x.head ? 'change' : 'unchanged'; };
test('A7 content proof: recorded head hashes equal the working tree (a document edit forces a regenerated table)', () => {
  const head = hashDocs(workingTreeFs(stackDir));
  assert.deepEqual(Object.keys(head).sort(), Object.keys(FIX.documents).sort());
  for (const n of Object.keys(head)) assert.equal(head[n], FIX.documents[n].head, `${n}: regenerate with agent-roles-doc-hash.mjs --baseline ${FIX.baselineRev}`);
  assert.equal(FIX.baselineRev, 'd9004ccba');
});
const repoRoot = join(D, '..', '..');
const gitHas = (rev) => { try { execFileSync('git', ['-C', repoRoot, 'cat-file', '-e', `${rev}^{commit}`], { stdio: 'ignore' }); return true; } catch { return false; } };
test('A7 F4 reproducible: the BASELINE column recomputed from git (git show <baseline>:<path>, external files at the baseline too) equals the committed fixture', { skip: !gitHas(FIX.baselineRev) && 'SKIPPED: baseline commit not present (shallow checkout). Runs locally only; the CI checkout is shallow, so CI skips it (confirmed in the static job log).' }, () => {
  const base = hashDocs(gitFs(repoRoot, FIX.baselineRev));
  for (const n of Object.keys(FIX.documents)) assert.equal(base[n] ?? null, FIX.documents[n].baseline, `${n}: baseline column drifted; regenerate with agent-roles-doc-hash.mjs --baseline ${FIX.baselineRev}`);
});
test('A7 F3 external script files are part of the fingerprint: an edit to p5-ivg-driver.mjs or vertical-booking-p5-parity.mjs changes the affected documents', () => {
  const real = workingTreeFs(stackDir); const head = hashDocs(real);
  for (const [file, docs] of [['../../../../../../scripts/separation/p5-ivg-driver.mjs', ['provider_split_p5']], ['../../../../../../scripts/separation/vertical-booking-p5-parity.mjs', ['provider_split_parity']]]) {
    const mut = { list: real.list, read: (n) => (n === file ? Buffer.from('MUTATED') : real.read(n)) };
    const h = hashDocs(mut);
    for (const d of docs) assert.notEqual(h[d], head[d], `${d} must depend on ${file}`);
    for (const d of Object.keys(head)) if (!docs.includes(d)) assert.equal(h[d], head[d], `${d} must not depend on ${file}`);
  }
  assert.ok(real.read('../../../../../../scripts/separation/p5-ivg-driver.mjs'), 'the climbing path resolves to a real file');
});
test('A7 F5 a duplicate fixture key is a failure (strict reader)', () => {
  const dup = FIX_TEXT.replace(/^ "documents": \{\n/m, ' "documents": {\n  "analytics_smoke_read": {"baseline": null, "head": "x"},\n');
  assert.notEqual(dup, FIX_TEXT);
  assert.throws(() => parseFixtureStrict(dup), /duplicate key "analytics_smoke_read"/);
  assert.doesNotThrow(() => parseFixtureStrict(FIX_TEXT));
});
test('A7 content proof: add, change, deferred and unchanged sets equal the classification derived from baseline vs head content', () => {
  const names = Object.keys(FIX.documents).sort(); const by = (c) => names.filter((n) => fixClass(n) === c);
  assert.deepEqual(by('add').sort(), [...EXPECTED_ADD].sort());
  assert.deepEqual(by('change').sort(), [...EXPECTED_CHANGE].sort());
  assert.deepEqual(by('deferred').sort(), [...DEFERRED_N7].sort());
  assert.deepEqual(by('unchanged').sort(), [...UNCHANGED].sort());
  assert.deepEqual([by('add').length, by('change').length, by('deferred').length, by('unchanged').length, names.length], [19, 17, 2, 20, 58]);
  for (const n of ['provider_split_run', 'provider_split_delta', 'provider_split_replay']) assert.equal(fixClass(n), 'change', `${n} changed in A4 (5fdaa3e25)`);
});
test('A7 content proof mutant: a mis-listed unchanged document or a flipped hash is detected', () => {
  const t = JSON.parse(JSON.stringify(FIX));
  t.documents.provider_split_run.baseline = t.documents.provider_split_run.head;
  const cls = (n) => { const x = t.documents[n]; return x.baseline === null ? 'add' : x.baseline !== x.head ? 'change' : 'unchanged'; };
  assert.equal(cls('provider_split_run'), 'unchanged'); assert.ok(!UNCHANGED.includes('provider_split_run'), 'the recorded table (baseline moved to unchanged) would disagree with EXPECTED_CHANGE');
  const head = hashDocs(workingTreeFs(stackDir)); head.provider_split_run = 'f'.repeat(64);
  assert.notEqual(head.provider_split_run, FIX.documents.provider_split_run.head);
});
test('A7 an empty plan fails, also with --loose-counts', () => {
  for (const o of [{}, { looseCounts: true }]) { const r = run([], o); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('EMPTY_PLAN')); }
  assert.equal(run([rc('db_split_read', ['no-op'])], { looseCounts: true }).verdict, 'STOP');
});

test('A7 round 3: case-variant plan addresses and types are refused (no case folding)', () => {
  const variants = [['aws_ssm_document.PLATFORM_SPLIT_MIGRATE', 'aws_ssm_document'], ['aws_ssm_document.Platform_Split_Migrate', 'aws_ssm_document'], ['AWS_SSM_DOCUMENT.platform_split_migrate', 'AWS_SSM_DOCUMENT']];
  for (const [address, type] of variants) {
    const ch = good().filter((c) => c.address !== 'aws_ssm_document.platform_split_migrate'); ch.push({ address, type, change: { actions: ['create'], before: {}, after: {} } });
    const r = run(ch); assert.equal(r.verdict, 'STOP', address); assert.ok(codes(r).includes('OUTSIDE_SET'), address); assert.ok(r.missing.includes('aws_ssm_document.platform_split_migrate'), address);
  }
});
test('A7 round 3: the hash tool fails (never hashes as MISSING) when a referenced file is unreadable', () => {
  const real = workingTreeFs(stackDir);
  const f = '../../../../../../scripts/separation/p5-ivg-driver.mjs';
  assert.throws(() => hashDocs({ list: real.list, read: (n) => (n === f ? null : real.read(n)) }), /unreadable file referenced by document provider_split_p5/);
  const local = 'providersplit-roles-check.sh';
  assert.ok(real.read(local), 'sanity: a stack-local file exists');
  assert.throws(() => hashDocs({ list: real.list, read: (n) => (n === local ? null : real.read(n)) }), /unreadable file referenced by document/);
});
test('A7 round 3: G2 procedure section 1 table lists exactly the 36 checker targets, once each', () => {
  const doc = readFileSync(join(D, '..', '..', '_docs', 'separation', 'G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md'), 'utf8');
  const sec = doc.slice(doc.indexOf('| Group | Names (full document name) |'), doc.indexOf('Tightening versus card G-2'));
  const listed = [];
  for (const row of sec.split('\n').filter((l) => /^\| \d+ (new|changed)/.test(l))) {
    const [, , cell] = row.split('|').map((x) => x.trim()); const toks = [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const prefix = toks.find((t) => t.endsWith('-')); if (prefix) for (const t of toks) { if (t !== prefix) listed.push(prefix + t); } else listed.push(...toks);
  }
  const want = [...EXPECTED_ADD, ...EXPECTED_CHANGE].map((n) => `kiorly-test-${n.replace(/_/g, '-')}`).sort();
  assert.deepEqual(listed.sort(), want); assert.equal(want.length, 36);
});
test('A7 round 5: only rc.type lower or mixed-cased (address exact) is refused', () => {
  for (const type of ['AWS_SSM_DOCUMENT', 'Aws_Ssm_Document']) {
    const ch = good().filter((c) => c.address !== 'aws_ssm_document.platform_split_migrate'); ch.push({ address: 'aws_ssm_document.platform_split_migrate', type, change: { actions: ['create'], before: {}, after: {} } });
    const r = run(ch); assert.equal(r.verdict, 'STOP', type); assert.ok(codes(r).includes('OUTSIDE_SET'), type);
  }
});
