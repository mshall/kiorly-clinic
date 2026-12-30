import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { checkS10Plan, formatReport, loadAllowlist } from './s10-plan-check.mjs';

const D = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(D, 's10-plan-check.mjs');
const SECRET = 'SUPER-SECRET-VALUE-do-not-print-123';
const ALLOW = {
  status: 'TEST-FIXTURE',
  allowedActions: ['create', 'no-op', 'read'],
  allowedAddresses: [
    'module.m.aws_cloudfront_function.fn[0]',
    'module.m.aws_route53_record.rec[0]',
    'module.m.aws_iam_role_policy.ok[0]',
  ],
  allowedTypes: ['aws_cloudfront_function', 'aws_route53_record', 'aws_iam_role_policy'],
  iamKmsPolicyAllowedAddresses: ['module.m.aws_iam_role_policy.ok[0]'],
};
const rc = (address, actions, extra = {}) => {
  const type = address.split('.').slice(-2)[0];
  return { address, type, change: { actions, before: null, after: { name: SECRET }, after_unknown: {}, after_sensitive: { token: true }, ...extra } };
};
const plan = (...rcs) => JSON.stringify({ format_version: '1.2', resource_changes: rcs });
const run = (text, allow = ALLOW) => checkS10Plan(text, { planSha256: 'a'.repeat(64), allowlist: allow });
const rule = (r, id) => r.rules.find((x) => x.id === id);

test('clean plan of allowlisted creates passes every rule and prints counts', () => {
  const r = run(plan(rc('module.m.aws_cloudfront_function.fn[0]', ['create']), rc('module.m.aws_route53_record.rec[0]', ['create'])));
  assert.equal(r.verdict, 'PASS');
  assert.deepEqual(r.counts, { add: 2, change: 0, destroy: 0, replace: 0, noop: 0, total: 2 });
  assert.ok(r.rules.every((x) => x.pass));
});

test('delete fails (R1)', () => {
  const r = run(plan(rc('module.m.aws_route53_record.rec[0]', ['delete'])));
  assert.equal(r.verdict, 'FAIL');
  assert.equal(rule(r, 'R1-no-destroy-or-replace').pass, false);
  assert.equal(r.counts.destroy, 1);
});

for (const acts of [['create', 'delete'], ['delete', 'create']]) {
  test(`replace ${acts.join('+')} fails (R1)`, () => {
    const r = run(plan(rc('module.m.aws_route53_record.rec[0]', acts)));
    assert.equal(r.verdict, 'FAIL');
    assert.equal(rule(r, 'R1-no-destroy-or-replace').pass, false);
    assert.equal(r.counts.replace, 1);
  });
}

test('address outside the allowlist fails (R2)', () => {
  const r = run(plan(rc('module.m.aws_s3_bucket.rogue[0]', ['create'])));
  assert.equal(r.verdict, 'FAIL');
  assert.equal(rule(r, 'R2-address-and-type-allowlist').pass, false);
});

test('allowlisted address but type outside the allowed types fails (R2)', () => {
  const r = run(plan(rc('module.m.aws_route53_record.rec[0]', ['create'])), { ...ALLOW, allowedTypes: ['aws_cloudfront_function'] });
  assert.equal(rule(r, 'R2-address-and-type-allowlist').pass, false);
});

test('IAM/KMS/bucket-policy change outside its allowlist fails (R3) even if the address is generally allowed', () => {
  for (const t of ['aws_iam_role', 'aws_kms_key', 'aws_s3_bucket_policy', 'aws_kms_key_policy']) {
    const address = `module.m.${t}.x[0]`;
    const allow = { ...ALLOW, allowedAddresses: [...ALLOW.allowedAddresses, address], allowedTypes: [...ALLOW.allowedTypes, t] };
    const r = run(plan(rc(address, ['create'])), allow);
    assert.equal(rule(r, 'R3-iam-kms-policy-allowlist').pass, false, t);
    assert.equal(r.verdict, 'FAIL');
  }
});

test('IAM change inside the IAM allowlist passes R3', () => {
  const r = run(plan(rc('module.m.aws_iam_role_policy.ok[0]', ['create'])));
  assert.equal(rule(r, 'R3-iam-kms-policy-allowlist').pass, true);
  assert.equal(r.verdict, 'PASS');
});

test('in-place update fails when the allowlist does not allow update (R4)', () => {
  const r = run(plan(rc('module.m.aws_route53_record.rec[0]', ['update'])));
  assert.equal(r.verdict, 'FAIL');
  assert.equal(rule(r, 'R4-allowed-actions').pass, false);
  assert.equal(r.counts.change, 1);
});

test('errored or incomplete plan fails (R5)', () => {
  assert.equal(run(JSON.stringify({ resource_changes: [], errored: true })).verdict, 'FAIL');
  assert.equal(run(JSON.stringify({ resource_changes: [], complete: false })).verdict, 'FAIL');
});

test('malformed JSON and missing resource_changes throw INVALID (exit 2 path)', () => {
  assert.throws(() => run('{not json'), /not readable/);
  assert.throws(() => run('{}'), /resource_changes/);
});

test('secret values, unknown and sensitive after-values never appear in the report', () => {
  const unknown = rc('module.m.aws_cloudfront_function.fn[0]', ['create'], { after_unknown: { arn: true }, after: { arn: null, secret_string: SECRET } });
  const bad = rc('module.m.aws_route53_record.rec[0]', ['delete'], { before: { password: SECRET } });
  const r = run(plan(unknown, bad));
  const text = formatReport(r) + JSON.stringify(r);
  assert.ok(!text.includes(SECRET));
  assert.ok(r.sensitiveOrUnknownEntries >= 1);
});

test('address with unsafe characters is not echoed', () => {
  const r = run(plan({ address: `x.y["${SECRET}\n$(rm)"]`, type: 'x', change: { actions: ['create'] } }));
  assert.equal(r.verdict, 'FAIL');
  assert.ok(!(formatReport(r) + JSON.stringify(r)).includes(SECRET));
});

test('placeholder allowlist is labelled UNVERIFIED in the report', () => {
  const r = run(plan(rc('module.m.aws_route53_record.rec[0]', ['create'])), { ...ALLOW, status: 'PLACEHOLDER' });
  assert.match(formatReport(r), /UNVERIFIED/);
});

test('the shipped placeholder allowlist loads, is marked PLACEHOLDER with a TODO, and has no secret-like data', () => {
  const a = loadAllowlist(join(D, 's10-plan-check.allowlist.json'));
  assert.equal(a.status, 'PLACEHOLDER');
  assert.match(a.TODO, /Q-791/);
  assert.ok(a.allowedAddresses.length > 0);
});

test('CLI: exit 0 pass, 1 fail, 2 malformed/usage; sha256 of the input file is printed; no secret echoed', () => {
  const dir = mkdtempSync(join(tmpdir(), 's10pc-'));
  try {
    const al = join(dir, 'allow.json'); writeFileSync(al, JSON.stringify({ ...ALLOW, status: 'REVIEWED' }));
    const good = join(dir, 'good.json'); const goodText = plan(rc('module.m.aws_route53_record.rec[0]', ['create'])); writeFileSync(good, goodText);
    const badf = join(dir, 'bad.json'); writeFileSync(badf, plan(rc('module.m.aws_route53_record.rec[0]', ['create', 'delete'])));
    const junk = join(dir, 'junk.json'); writeFileSync(junk, '{nope');
    const sh = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
    const g = sh('--plan-json', good, '--allowlist', al);
    assert.equal(g.status, 0, g.stdout + g.stderr);
    assert.ok(g.stdout.includes(createHash('sha256').update(goodText).digest('hex')));
    assert.match(g.stdout, /add=1 change=0 destroy=0/);
    assert.ok(!g.stdout.includes(SECRET));
    const b = sh('--plan-json', badf, '--allowlist', al);
    assert.equal(b.status, 1);
    assert.ok(!b.stdout.includes(SECRET));
    assert.equal(sh('--plan-json', junk, '--allowlist', al).status, 2);
    assert.equal(sh('--plan-json', join(dir, 'missing.json'), '--allowlist', al).status, 2);
    assert.equal(sh('--allowlist', al).status, 2);
    assert.equal(sh('--plan-json', good, '--allowlist', junk).status, 2);
    assert.equal(sh('--bogus').status, 2);
    const j = JSON.parse(sh('--plan-json', badf, '--allowlist', al, '--json').stdout);
    assert.equal(j.verdict, 'FAIL');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('F1: CLI with a non-REVIEWED allowlist never exits 0 on PASS unless --allow-placeholder is given', () => {
  const dir = mkdtempSync(join(tmpdir(), 's10pc-'));
  try {
    const good = join(dir, 'good.json'); writeFileSync(good, plan(rc('module.m.aws_route53_record.rec[0]', ['create'])));
    const sh = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
    for (const status of ['PLACEHOLDER', 'TEST-FIXTURE', undefined]) {
      const al = join(dir, `a-${status}.json`); writeFileSync(al, JSON.stringify({ ...ALLOW, status }));
      const r = sh('--plan-json', good, '--allowlist', al);
      assert.equal(r.status, 2, `status ${status}: ${r.stdout}`);
      assert.match(r.stdout, /not REVIEWED/);
      assert.match(r.stdout, /--allow-placeholder/);
      const o = sh('--plan-json', good, '--allowlist', al, '--allow-placeholder');
      assert.equal(o.status, 0, o.stdout);
      assert.match(o.stdout, /UNVERIFIED/);
    }
    const rev = join(dir, 'rev.json'); writeFileSync(rev, JSON.stringify({ ...ALLOW, status: 'REVIEWED' }));
    assert.equal(sh('--plan-json', good, '--allowlist', rev).status, 0);
    const bad = join(dir, 'bad.json'); writeFileSync(bad, plan(rc('module.m.aws_route53_record.rec[0]', ['delete'])));
    const ph = join(dir, 'ph.json'); writeFileSync(ph, JSON.stringify({ ...ALLOW, status: 'PLACEHOLDER' }));
    assert.equal(sh('--plan-json', bad, '--allowlist', ph).status, 1);
    assert.equal(sh('--plan-json', bad, '--allowlist', ph, '--allow-placeholder').status, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('F1: the shipped placeholder allowlist cannot yield exit 0 without --allow-placeholder', () => {
  const a = loadAllowlist(join(D, 's10-plan-check.allowlist.json'));
  const dir = mkdtempSync(join(tmpdir(), 's10pc-'));
  try {
    const addr = a.allowedAddresses[0];
    const f = join(dir, 'p.json'); writeFileSync(f, plan(rc(addr, ['create'])));
    const r = spawnSync(process.execPath, [SCRIPT, '--plan-json', f], { encoding: 'utf8' });
    assert.equal(r.status, 2, r.stdout);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

for (const t of ['aws_s3_access_point_policy', 'aws_ecr_registry_policy', 'aws_s3control_access_point_policy', 'aws_s3_bucket_policy', 'aws_iam_role', 'aws_vpc_endpoint_policy', 'aws_glue_resource_policy', 'aws_ssoadmin_permission_set', 'aws_apigatewayv2_authorizer_role_grant']) {
  test(`F2: ${t} is access-control class and fails R3 with an empty IAM/KMS allowlist`, () => {
    const addr = `module.m.${t}.x[0]`;
    const allow = { ...ALLOW, allowedAddresses: [addr], allowedTypes: [t], iamKmsPolicyAllowedAddresses: [] };
    const r = run(plan({ address: addr, type: t, change: { actions: ['create'], after_unknown: {}, after_sensitive: {} } }), allow);
    assert.equal(r.verdict, 'FAIL');
    assert.equal(rule(r, 'R3-iam-kms-policy-allowlist').pass, false);
    const ok = run(plan({ address: addr, type: t, change: { actions: ['create'], after_unknown: {}, after_sensitive: {} } }), { ...allow, iamKmsPolicyAllowedAddresses: [addr] });
    assert.equal(rule(ok, 'R3-iam-kms-policy-allowlist').pass, true);
  });
}

test('F2: non-access cloudfront cache/origin-request policies of the shipped allowlist still pass R3', () => {
  const a = loadAllowlist(join(D, 's10-plan-check.allowlist.json'));
  const rcs = a.allowedAddresses.map((addr) => {
    const type = addr.split('.').slice(-2)[0];
    return { address: addr, type, change: { actions: ['create'], after_unknown: {}, after_sensitive: {} } };
  });
  const r = run(plan(...rcs), a);
  assert.equal(rule(r, 'R3-iam-kms-policy-allowlist').pass, true, JSON.stringify(rule(r, 'R3-iam-kms-policy-allowlist')));
  assert.equal(r.verdict, 'PASS');
});

for (const acts of [['no-op', 'delete'], ['update', 'delete'], ['DELETE', 'no-op']]) {
  test(`R1: a delete mixed with other actions (${acts.join('+')}) fails R1 and counts as destroy`, () => {
    const r = run(plan(rc('module.m.aws_route53_record.rec[0]', acts)));
    assert.equal(r.verdict, 'FAIL');
    assert.equal(rule(r, 'R1-no-destroy-or-replace').pass, false);
    assert.equal(r.counts.destroy, 1);
  });
}

for (const bad of ['delete', 'DELETE', 'forget']) {
  test(`allowlist that lists ${bad} in allowedActions is INVALID (fail closed)`, () => {
    assert.throws(() => run(plan(rc('module.m.aws_route53_record.rec[0]', ['create'])), { ...ALLOW, allowedActions: ['create', bad] }), /allowedActions/);
  });
}
