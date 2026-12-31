import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { N7_DOC_NAMES, DOC_NAMES, buildPolicy, validatePolicy, lintPolicyText, policySha256, probeInputs } from './g2-policy-build.mjs';
import { printTargets, EXPECTED_ADD, EXPECTED_CHANGE } from './agent-roles-plan-check.mjs';
import { runProbe } from './agent-roles-authz-probe.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const stackDir = join(here, '..', '..', 'infra', 'tofu', 'live', 'staging', 'frankfurt', 'agent-roles');
const clone = (x) => JSON.parse(JSON.stringify(x));
const stmt = (p, sid) => p.Statement.find((s) => s.Sid === sid);

test('the 33 names equal the plan checker targets resolved through the stack .tf files', () => {
  const byAddr = {};
  for (const f of readdirSync(stackDir).filter((x) => x.endsWith('.tf'))) {
    const t = readFileSync(join(stackDir, f), 'utf8');
    for (const m of t.matchAll(/resource "aws_ssm_document" "([a-z0-9_]+)" \{\s*\n\s*name\s*=\s*"([^"]+)"/g)) byAddr[m[1]] = m[2];
  }
  const names = printTargets().map((l) => l.replace('-target=aws_ssm_document.', '')).map((a) => byAddr[a]);
  assert.equal(names.length, 33);
  assert.ok(names.every(Boolean), 'every target resolves to a document name');
  assert.deepEqual([...DOC_NAMES].sort(), [...names].sort());
  assert.ok(!DOC_NAMES.includes('kiorly-test-db-split-append-host-list') && !DOC_NAMES.includes('kiorly-test-db-split-create-db'));
});

test('built policy validates and is placeholder form (no account id, no key id, no digits run of 12)', () => {
  const p = buildPolicy();
  assert.deepEqual(validatePolicy(p), []);
  const txt = JSON.stringify(p);
  assert.ok(txt.includes('<ACCOUNT>') && txt.includes('<state-bucket>') && txt.includes('<state-kms-key-id>'));
  assert.equal(/\d{12}/.test(txt), false);
  assert.equal(policySha256(p), policySha256(buildPolicy()), 'deterministic');
  assert.match(policySha256(p), /^[0-9a-f]{64}$/);
});

test('one table row = one statement, with the Condition only where the procedure puts it', () => {
  const p = buildPolicy();
  const withCond = p.Statement.filter((s) => s.Condition).map((s) => s.Sid);
  assert.deepEqual(withCond, ['BucketList']);
  assert.deepEqual(stmt(p, 'BucketList').Condition, { StringLike: { 's3:prefix': 'staging/frankfurt/agent-roles/*' } });
  assert.deepEqual(stmt(p, 'BucketVersioning').Action, 's3:GetBucketVersioning');
  assert.equal(stmt(p, 'BucketVersioning').Condition, undefined);
  assert.equal(stmt(p, 'DenyStateObjectDelete').Resource.endsWith('/terraform.tfstate'), true);
});

test('validator rejects each unsafe mutation (mutation proof)', () => {
  const mut = (fn) => { const p = clone(buildPolicy()); fn(p); return validatePolicy(p); };
  assert.ok(mut((p) => { stmt(p, 'DenyAccountActions').Action.push('s3:DeleteObject'); }).some((e) => /lock/.test(e)), 'DeleteObject on * deny');
  assert.ok(mut((p) => { stmt(p, 'DocumentWrite').Resource.push('arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-db-split-create-db'); }).length > 0, '31st document');
  assert.ok(mut((p) => { stmt(p, 'DocumentWrite').Resource = '*'; }).length > 0, 'ssm write on *');
  assert.ok(mut((p) => { stmt(p, 'DocumentWrite').Action.push('ssm:SendCommand'); }).length > 0, 'forbidden allow action');
  assert.ok(mut((p) => { stmt(p, 'BucketVersioning').Condition = { StringLike: { 's3:prefix': 'x/*' } }; }).length > 0, 'prefix cond on versioning');
  assert.ok(mut((p) => { stmt(p, 'StateObject').Resource = 'arn:aws:s3:::<state-bucket>/*'; }).length > 0, 'state key widened');
  assert.ok(mut((p) => { stmt(p, 'LockObject').Action = ['s3:GetObject', 's3:PutObject']; }).length > 0, 'lock release lost');
  assert.ok(mut((p) => { p.Statement.pop(); }).length > 0, 'deny belt removed');
  assert.ok(mut((p) => { stmt(p, 'StateObject').Resource = 'arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate'.replace('<state-bucket>', 'real-bucket-name'); }).length > 0, 'real bucket name');
  assert.ok(mut((p) => { stmt(p, 'Kms').Resource = 'arn:aws:kms:eu-central-1:123456789012:key/abc'; }).length > 0, 'real account id');
  assert.ok(mut((p) => { stmt(p, 'StateObject').NotAction = 'x'; }).length > 0, 'NotAction');
});

test('offline probe (PR 1044 model) meets every section 5a expectation, positive and negative', () => {
  const { policies, expectations } = probeInputs();
  const r = runProbe(policies, expectations);
  assert.ok(expectations.length >= 50, `expectations ${expectations.length}`);
  const bad = r.results.filter((x) => x.actual !== x.expect);
  assert.deepEqual(bad.map((x) => `${x.id}:${x.actual}`), []);
  assert.ok(expectations.some((e) => e.expect === 'allow') && expectations.some((e) => e.expect === 'deny'));
});

test('probe total is pinned: 73 expectations (22 allow, 51 deny), so a dropped or silently skipped probe fails (review 277 G2)', () => {
  const { policies, expectations } = probeInputs();
  assert.equal(expectations.length, 73);
  assert.equal(expectations.filter((x) => x.expect === 'allow').length, 22); assert.equal(expectations.filter((x) => x.expect === 'deny').length, 51);
  assert.equal(new Set(expectations.map((x) => x.id)).size, 73, 'ids are unique');
  assert.equal(expectations.filter((x) => /^neg-delete-doc-/.test(x.id)).length, DOC_NAMES.length, 'one DeleteDocument deny per planned document');
  assert.equal(DOC_NAMES.length, 33);
  assert.ok(expectations.some((x) => x.expect === 'deny' && /rolecheck-x/.test(x.id)), 'the sibling name probe is present');
  assert.equal(runProbe(policies, expectations).results.length, 73);
});
test('probe model sees the lock-delete trap: a Deny of s3:DeleteObject on * would flip the lock expectation', () => {
  const { policies, expectations } = probeInputs();
  const p = clone(policies);
  p.principals['kiorly-g2-founder-set'].identityPolicies[0].Statement.push({ Effect: 'Deny', Action: 's3:DeleteObject', Resource: '*' });
  const r = runProbe(p, expectations);
  assert.ok(r.results.some((x) => x.actual !== x.expect && /lock/i.test(x.id)));
});

test('CLI: prints policy JSON and sha256 on stderr line; --check exits 1 on a bad file, 0 on good', () => {
  const run = (...a) => spawnSync(process.execPath, [join(here, 'g2-policy-build.mjs'), ...a], { encoding: 'utf8' });
  const r = run();
  assert.equal(r.status, 0);
  assert.deepEqual(JSON.parse(r.stdout), buildPolicy());
  assert.match(r.stderr, /policy-sha256=[0-9a-f]{64}/);
  assert.equal(run('--probe').status, 0);
});

// ---- exact allow-list linter: table-driven adversarial mutations (every one MUST be rejected) ----
const canon = () => clone(buildPolicy());
const idx = (p, sid) => p.Statement.findIndex((s) => s.Sid === sid);
const MUTATIONS = {
  'add an Allow statement': (p) => { p.Statement.push({ Sid: 'Extra', Effect: 'Allow', Action: 's3:GetObject', Resource: 'arn:aws:s3:::<state-bucket>/x' }); },
  'add an Allow statement without Sid': (p) => { p.Statement.push({ Effect: 'Allow', Action: 'iam:CreateRole', Resource: '*' }); },
  'flip Allow to Deny': (p) => { stmt(p, 'StateObject').Effect = 'Deny'; },
  'flip Deny to Allow': (p) => { stmt(p, 'DenyAccountActions').Effect = 'Allow'; },
  'Effect lower-case': (p) => { stmt(p, 'StateObject').Effect = 'allow'; },
  'case-change an Allow action': (p) => { stmt(p, 'StateObject').Action[0] = 'S3:GetObject'; },
  'case-change an Allow action (lower)': (p) => { stmt(p, 'Kms').Action[0] = 'kms:decrypt'; },
  'case-change a Deny action': (p) => { stmt(p, 'DenyAccountActions').Action[0] = 'SSM:DeleteDocument'; },
  'case-change a document resource': (p) => { stmt(p, 'DocumentWrite').Resource[0] = stmt(p, 'DocumentWrite').Resource[0].toUpperCase(); },
  'add NotAction': (p) => { stmt(p, 'StateObject').NotAction = 'iam:*'; },
  'add NotResource': (p) => { stmt(p, 'StateObject').NotResource = '*'; },
  'add NotAction to a new Allow': (p) => { p.Statement.push({ Sid: 'N', Effect: 'Allow', NotAction: 'iam:*', Resource: '*' }); },
  'add Principal': (p) => { stmt(p, 'StateObject').Principal = '*'; },
  'Resource wildcard on Allow': (p) => { stmt(p, 'DocumentWrite').Resource = '*'; },
  'Resource wildcard inside array': (p) => { stmt(p, 'DocumentWrite').Resource.push('arn:aws:ssm:eu-central-1:<ACCOUNT>:document/*'); },
  'Action wildcard on Allow': (p) => { stmt(p, 'DocumentRead').Action.push('ssm:*'); },
  'Action star-only': (p) => { stmt(p, 'StateObject').Action = '*'; },
  'drop the BucketList Condition': (p) => { delete stmt(p, 'BucketList').Condition; },
  'alter the BucketList Condition prefix': (p) => { stmt(p, 'BucketList').Condition.StringLike['s3:prefix'] = '*'; },
  'alter the Condition operator': (p) => { stmt(p, 'BucketList').Condition = { StringLike: {}, StringEquals: { 's3:prefix': 'staging/frankfurt/agent-roles/*' } }; },
  'add a Condition to an unconditioned statement': (p) => { stmt(p, 'BucketVersioning').Condition = { StringLike: { 's3:prefix': 'x/*' } }; },
  'add the 31st document': (p) => { stmt(p, 'DocumentWrite').Resource.push('arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-db-split-create-db'); },
  'add the 31st document (read)': (p) => { stmt(p, 'DocumentRead').Resource.push('arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-db-split-append-host-list'); },
  'drop a document': (p) => { stmt(p, 'DocumentWrite').Resource.pop(); },
  'add an action outside the set': (p) => { stmt(p, 'DocumentWrite').Action.push('ssm:SendCommand'); },
  'add an s3 action': (p) => { stmt(p, 'StateObject').Action.push('s3:DeleteObject'); },
  'drop an action': (p) => { stmt(p, 'LockObject').Action.pop(); },
  'reorder statements': (p) => { p.Statement.reverse(); },
  'swap two statements': (p) => { [p.Statement[0], p.Statement[1]] = [p.Statement[1], p.Statement[0]]; },
  'reorder actions inside a statement': (p) => { stmt(p, 'Kms').Action.reverse(); },
  'duplicate a statement': (p) => { p.Statement.push(clone(p.Statement[0])); },
  'duplicate a Sid with other content': (p) => { p.Statement.push({ ...clone(p.Statement[0]), Resource: 'arn:aws:s3:::<state-bucket>/other' }); },
  'duplicate an action in an array': (p) => { stmt(p, 'StateObject').Action.push('s3:GetObject'); },
  'extra top-level key': (p) => { p.Id = 'x'; },
  'extra statement key': (p) => { stmt(p, 'StateObject').Extra = 1; },
  'Version change': (p) => { p.Version = '2008-10-17'; },
  'Version missing': (p) => { delete p.Version; },
  'empty Statement array': (p) => { p.Statement = []; },
  'empty Action array': (p) => { stmt(p, 'StateObject').Action = []; },
  'empty Resource array': (p) => { stmt(p, 'StateObject').Resource = []; },
  'Statement not an array': (p) => { p.Statement = p.Statement[0]; },
  'remove a Deny statement': (p) => { p.Statement.splice(idx(p, 'DenyStateObjectDelete'), 1); },
  'remove a Sid': (p) => { delete stmt(p, 'Kms').Sid; },
  'real account id': (p) => { stmt(p, 'Kms').Resource = 'arn:aws:kms:eu-central-1:123456789012:key/abc'; },
  'real bucket name': (p) => { stmt(p, 'StateObject').Resource = stmt(p, 'StateObject').Resource.replace('<state-bucket>', 'real-bucket'); },
  'widen the state key': (p) => { stmt(p, 'StateObject').Resource = 'arn:aws:s3:::<state-bucket>/*'; },
  'Deny of DeleteObject on * (lock trap)': (p) => { stmt(p, 'DenyAccountActions').Action.push('s3:DeleteObject'); },
  'Condition on a Deny': (p) => { stmt(p, 'DenyBucketActions').Condition = { Bool: { 'aws:SecureTransport': 'false' } }; },
  'non-object document (null)': () => null,
  'non-object document (array)': () => [],
};
test('exact allow-list: the canonical policy passes, and EVERY mutation is rejected (validatePolicy)', () => {
  assert.deepEqual(validatePolicy(canon()), []);
  const survivors = [];
  for (const [name, fn] of Object.entries(MUTATIONS)) {
    const p = canon(); const out = fn(p);
    const doc = name.startsWith('non-object') ? out : p;
    if (validatePolicy(doc).length === 0) survivors.push(name);
  }
  assert.deepEqual(survivors, [], 'mutations the linter accepted');
});
test('exact allow-list: the CLI --check on each mutation exits non-zero and never prints OK', async () => {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'g2lint-'));
  try {
    const run = (text) => { const f = join(dir, 'p.json'); writeFileSync(f, text); return spawnSync(process.execPath, [join(here, 'g2-policy-build.mjs'), '--check', f], { encoding: 'utf8' }); };
    const good = run(JSON.stringify(canon(), null, 2));
    assert.equal(good.status, 0); assert.match(good.stdout, /^OK /);
    const bad = [];
    for (const [name, fn] of Object.entries(MUTATIONS)) {
      const p = canon(); const out = fn(p);
      const r = run(JSON.stringify(name.startsWith('non-object') ? out : p));
      if (r.status === 0 || /(^|\n)OK /.test(r.stdout)) bad.push(name);
    }
    assert.deepEqual(bad, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('fail closed on non-JSON, duplicate keys, __proto__, trailing junk and empty input (lintPolicyText)', () => {
  const good = JSON.stringify(canon());
  assert.deepEqual(lintPolicyText(good), []);
  const dupTop = good.replace('{"Version"', '{"Version":"2012-10-17","Version"');
  const dupStmt = good.replace('"Effect":"Allow"', '"Effect":"Deny","Effect":"Allow"');
  const dupCond = good.replace('"StringLike":{"s3:prefix":"staging/frankfurt/agent-roles/*"}', '"StringLike":{"s3:prefix":"*","s3:prefix":"staging/frankfurt/agent-roles/*"}');
  for (const [n, t] of Object.entries({ empty: '', garbage: 'not json', trailing: `${good} x`, truncated: good.slice(0, -3), dupTop, dupStmt, dupCond, proto: good.replace('{"Version"', '{"__proto__":{},"Version"'), nul: `${good}\u0000`, bom: `\ufeff${good}` })) {
    assert.ok(lintPolicyText(t).length > 0, `must reject ${n}`);
  }
  assert.notEqual(dupStmt, good); assert.notEqual(dupCond, good); assert.notEqual(dupTop, good);
});
test('the 33 documents are derived from the plan checker sets (imported, not copied)', () => {
  assert.equal(EXPECTED_ADD.length + EXPECTED_CHANGE.length, 33);
  assert.equal(DOC_NAMES.length, 33);
  assert.deepEqual([...DOC_NAMES].sort(), [...EXPECTED_ADD, ...EXPECTED_CHANGE].map((n) => `kiorly-test-${n.replaceAll('_', '-')}`).sort());
});
test('the platform rolecheck document is in the policy exactly once, as exact write and read ARNs, never widened by a wildcard or a sibling', () => {
  const arn = 'arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-platform-split-rolecheck';
  assert.equal(DOC_NAMES.filter((n) => n === 'kiorly-test-platform-split-rolecheck').length, 1);
  const p = buildPolicy();
  for (const sid of ['DocumentWrite', 'DocumentRead']) { assert.equal(stmt(p, sid).Resource.filter((r) => r === arn).length, 1, sid); assert.ok(stmt(p, sid).Resource.every((r) => !r.includes('*') && r.startsWith('arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-')), sid); }
  assert.equal(JSON.stringify(p).includes('platform-split-*'), false);
  assert.deepEqual(validatePolicy(p), []);
  const q = clone(p); stmt(q, 'DocumentWrite').Resource.push(`${arn}-x`); assert.ok(validatePolicy(q).length > 0, 'a sibling name is refused by the validator');
  const w = clone(p); stmt(w, 'DocumentWrite').Resource.push('arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-platform-split-*'); assert.ok(validatePolicy(w).length > 0, 'a prefix wildcard is refused');
  assert.ok(stmt(p, 'DenyAccountActions').Action.includes('ssm:DeleteDocument') && stmt(p, 'DenyAccountActions').Action.includes('ssm:SendCommand'), 'delete and send stay denied');
  assert.ok(probeInputs().expectations.some((x) => x.id === 'neg-delete-doc-kiorly-test-platform-split-rolecheck' && x.expect === 'deny'));
});
test('A7: the 3 platform switch documents are in the policy once; the 2 N7 documents are not granted, only probed as not-in-plan', () => {
  const p = buildPolicy(); const text = JSON.stringify(p);
  for (const n of ['kiorly-test-platform-split-switch-write-env', 'kiorly-test-platform-split-switch-remove-env', 'kiorly-test-platform-split-switch-verify']) {
    assert.equal(DOC_NAMES.filter((x) => x === n).length, 1, n);
    for (const sid of ['DocumentWrite', 'DocumentRead']) assert.equal(stmt(p, sid).Resource.filter((r) => r.endsWith(`/${n}`)).length, 1, `${n} ${sid}`);
  }
  assert.deepEqual([...N7_DOC_NAMES], ['kiorly-test-n7-legacy-login-retire', 'kiorly-test-n7-legacy-login-restore']);
  for (const n of N7_DOC_NAMES) {
    assert.ok(!DOC_NAMES.includes(n) && !text.includes(`document/${n}`), `${n} is not granted`);
    assert.ok(probeInputs().expectations.some((x) => x.id === `neg-update-${n}` && x.expect === 'deny'), `${n} probed as deny`);
  }
  assert.equal(text.includes('kiorly-test-n7-'), false, 'no N7 prefix or wildcard in the sitting policy');
  assert.deepEqual(validatePolicy(p), []);
});
