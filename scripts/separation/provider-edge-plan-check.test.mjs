import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { EXPECTED_PROVIDER_EDGE_CREATES, checkProviderEdgePlan, formatReport } from './provider-edge-plan-check.mjs';

const D = dirname(fileURLToPath(import.meta.url));
const FIX = join(D, 'fixtures', 'provider-edge-plan');
const SCRIPT = join(D, 'provider-edge-plan-check.mjs');
const SHA = 'a'.repeat(64);
const M = 'module.provider_site_edge.';
const fixture = (name) => readFileSync(join(FIX, name), 'utf8');
const check = (name, sha = SHA) => checkProviderEdgePlan(fixture(name), { planSha256: sha });

const EXPECTED = [
  M + 'aws_acm_certificate_validation.wildcard[0]',
  M + 'aws_cloudfront_key_value_store.ingress[0]',
  M + 'aws_cloudfrontkeyvaluestore_key.ingress_secret[0]',
  M + 'aws_cloudfront_function.host_header[0]',
  M + 'aws_cloudfront_cache_policy.per_host[0]',
  M + 'aws_cloudfront_origin_request_policy.ingress_signature[0]',
  M + 'aws_cloudfront_origin_request_policy.journey[0]',
  M + 'aws_cloudfront_multitenant_distribution.sites[0]',
  M + 'aws_cloudfront_connection_group.sites[0]',
  M + 'aws_cloudfront_distribution_tenant.wildcard[0]',
  M + 'aws_route53_record.wildcard[0]',
];

test('Q-736: the expected provider-edge additions are exactly the 11 real plan addresses (module prefix + count index)', () => {
  assert.deepEqual([...EXPECTED_PROVIDER_EDGE_CREATES].sort(), [...EXPECTED].sort());
  assert.equal(EXPECTED_PROVIDER_EDGE_CREATES.length, 11);
  for (const a of EXPECTED_PROVIDER_EDGE_CREATES) assert.ok(a.startsWith('module.provider_site_edge.') && a.endsWith('[0]'), a);
});

test('Q-736: only a plan of exactly 11 creates (no update/delete/replace) passes; plan sha256 is recorded', () => {
  const r = check('valid-11-create.plan.json');
  assert.equal(r.verdict, 'PASS');
  assert.equal(r.planSha256, SHA);
  assert.equal(r.counts.create, 11);
  assert.equal(r.counts.noop, 2);
  assert.equal(r.counts.update, 0);
  assert.equal(r.counts.delete, 0);
  assert.equal(r.counts.replace, 0);
  assert.equal(r.counts.destroy, 0);
  assert.deepEqual(r.violations, []);
  assert.deepEqual([...r.creates].sort(), [...EXPECTED].sort());
  const r2 = check('valid-11-create-only.plan.json');
  assert.equal(r2.verdict, 'PASS');
  assert.equal(r2.counts.create, 11);
  assert.equal(r2.counts.noop, 0);
  const txt = formatReport(r);
  assert.match(txt, /^PASS provider-edge plan: 11 expected creates, 0 change, 0 destroy, 0 replace; plan-sha256=a{64}/);
});

test('Q-736: bare addresses without the module prefix/count index stop (11 extra + 11 missing) — real module addresses are required', () => {
  const bare = JSON.stringify({ format_version: '1.2', resource_changes: [{ address: 'aws_cloudfront_cache_policy.per_host', mode: 'managed', type: 'aws_cloudfront_cache_policy', name: 'per_host', change: { actions: ['create'], before: null, after: {} } }] });
  const r = checkProviderEdgePlan(bare, { planSha256: SHA });
  assert.equal(r.verdict, 'STOP');
  assert.equal(r.counts.create, 1);
  assert.equal(r.violations.filter((v) => v.code === 'EXTRA_CREATE').length, 1);
  assert.equal(r.violations.filter((v) => v.code === 'MISSING').length, 11);
});

test('Q-736 red: an in-place update stops, names the address and shows per-resource modification impact keys (no values)', () => {
  const r = check('update.plan.json');
  assert.equal(r.verdict, 'STOP');
  assert.equal(r.counts.update, 1);
  assert.equal(r.counts.destroy, 0);
  const v = r.violations.find((x) => x.code === 'UPDATE');
  assert.ok(v, 'UPDATE violation present');
  assert.equal(v.address, M + 'aws_cloudfront_cache_policy.per_host[0]');
  assert.deepEqual(v.actions, ['update']);
  assert.deepEqual(v.impact.changedKeys, ['default_ttl', 'min_ttl']);
  assert.equal(JSON.stringify(r).includes('"120"'), false, 'no before/after values are echoed');
  const txt = formatReport(r);
  assert.match(txt, /^STOP provider-edge plan:/);
  assert.match(txt, /update module\.provider_site_edge\.aws_cloudfront_cache_policy\.per_host\[0\]/);
  assert.match(txt, /changed keys: default_ttl, min_ttl/);
});

test('Q-736 red: any delete stops and counts as a destroy', () => {
  const r = check('delete.plan.json');
  assert.equal(r.verdict, 'STOP');
  assert.equal(r.counts.delete, 1);
  assert.equal(r.counts.destroy, 1);
  const v = r.violations.find((x) => x.code === 'DELETE');
  assert.ok(v);
  assert.equal(v.address, M + 'aws_sns_topic.cert_alerts');
  assert.deepEqual(v.actions, ['delete']);
  assert.match(formatReport(r), /delete module\.provider_site_edge\.aws_sns_topic\.cert_alerts/);
});

test('Q-736 red: a replace (delete+create or create+delete) stops and counts as destroy+replace', () => {
  for (const name of ['replace.plan.json', 'replace-create-before-destroy.plan.json']) {
    const r = check(name);
    assert.equal(r.verdict, 'STOP', name);
    assert.equal(r.counts.replace, 1, name);
    assert.equal(r.counts.destroy, 1, name);
    const v = r.violations.find((x) => x.code === 'REPLACE');
    assert.ok(v, `${name}: REPLACE violation`);
    assert.equal(v.address, M + 'aws_cloudfront_cache_policy.per_host[0]');
    assert.deepEqual(v.actions, name === 'replace.plan.json' ? ['delete', 'create'] : ['create', 'delete']);
    assert.deepEqual(v.impact.changedKeys, ['default_ttl']);
    assert.match(formatReport(r), /replace module\.provider_site_edge\.aws_cloudfront_cache_policy\.per_host\[0\]/);
  }
});

test('Q-736 red: a 16-add empty-state plan stops (extra creates beyond the 11)', () => {
  const r = check('empty-state-16-add.plan.json');
  assert.equal(r.verdict, 'STOP');
  assert.equal(r.counts.create, 16);
  assert.equal(r.counts.update, 0);
  assert.equal(r.counts.delete, 0);
  assert.equal(r.counts.replace, 0);
  const extras = r.violations.filter((x) => x.code === 'EXTRA_CREATE');
  assert.equal(extras.length, 5);
  for (const a of [M + 'aws_acm_certificate.wildcard[0]', M + 'aws_sns_topic.cert_alerts', M + 'aws_cloudwatch_metric_alarm.cert_expiry["30"]', M + 'aws_cloudfront_distribution.sites[0]', M + 'aws_route53_zone.test']) {
    assert.ok(extras.some((x) => x.address === a), `extra create reported: ${a}`);
  }
  const txt = formatReport(r);
  assert.match(txt, /^STOP provider-edge plan:/);
  assert.match(txt, /16 creates/);
  assert.match(txt, /extra creates: 5/);
});

test('Q-736: missing expected creates and extra creates without destroy both stop', () => {
  const missing = check('missing-10-add.plan.json');
  assert.equal(missing.verdict, 'STOP');
  assert.equal(missing.counts.create, 10);
  assert.equal(missing.violations.filter((x) => x.code === 'MISSING').length, 1);
  assert.equal(missing.violations.find((x) => x.code === 'MISSING').address, M + 'aws_route53_record.wildcard[0]');
  const extra = check('extra-12-add.plan.json');
  assert.equal(extra.verdict, 'STOP');
  assert.equal(extra.counts.create, 12);
  assert.equal(extra.violations.filter((x) => x.code === 'EXTRA_CREATE').length, 1);
  const noop = check('noop-only.plan.json');
  assert.equal(noop.verdict, 'STOP');
  assert.equal(noop.counts.create, 0);
  assert.equal(noop.violations.filter((x) => x.code === 'MISSING').length, 11);
});

test('Q-736 IR fix: a no-op entry that imports or moves state (importing / previous_address) stops', () => {
  const imp = check('noop-importing.plan.json');
  assert.equal(imp.verdict, 'STOP');
  const vi = imp.violations.find((x) => x.code === 'STATE_CHANGE');
  assert.ok(vi);
  assert.equal(vi.address, M + 'aws_sns_topic.cert_alerts');
  assert.match(formatReport(imp), /state change/);
  const mv = check('noop-moved.plan.json');
  assert.equal(mv.verdict, 'STOP');
  assert.ok(mv.violations.find((x) => x.code === 'STATE_CHANGE'));
});

test('Q-736 IR fix: errored, incomplete or deferred plan JSON stops (never PASS)', () => {
  for (const [name, code] of [['errored.plan.json', 'PLAN_ERRORED'], ['incomplete.plan.json', 'PLAN_INCOMPLETE'], ['deferred.plan.json', 'DEFERRED_CHANGES']]) {
    const r = check(name);
    assert.equal(r.verdict, 'STOP', name);
    assert.ok(r.violations.some((v) => v.code === code), `${name}: ${code}`);
    assert.match(formatReport(r), /^STOP provider-edge plan:/);
  }
});

test('Q-736: malformed plan JSON and bad hash inputs are rejected as invalid input, never as PASS', () => {
  const bad = check('malformed.plan.json');
  assert.equal(bad.verdict, 'INVALID');
  assert.equal(bad.counts.create, 0);
  assert.throws(() => checkProviderEdgePlan('{not json', { planSha256: SHA }), /plan JSON is not readable|INVALID/);
  assert.throws(() => checkProviderEdgePlan(fixture('valid-11-create.plan.json'), { planSha256: 'xyz' }), /planSha256/);
  assert.throws(() => checkProviderEdgePlan(fixture('valid-11-create.plan.json'), {}), /plan-file|plan-sha256|sha256/);
  assert.throws(() => checkProviderEdgePlan(123, { planSha256: SHA }), /plan JSON/);
});

test('Q-736 CLI: exit 0 with PASS + recorded sha; exit 1 with STOP and modification impact; --json is machine readable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q736-'));
  try {
    const planFile = join(dir, 'provider-sites.tfplan');
    writeFileSync(planFile, 'synthetic binary plan fixture for hashing\n');
    const sha = createHash('sha256').update(readFileSync(planFile)).digest('hex');
    const ok = spawnSync(process.execPath, [SCRIPT, '--plan-json', join(FIX, 'valid-11-create.plan.json'), '--plan-file', planFile], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, new RegExp(`^PASS provider-edge plan: 11 expected creates, 0 change, 0 destroy, 0 replace; plan-sha256=${sha}`, 'm'));
    const json = spawnSync(process.execPath, [SCRIPT, '--plan-json', join(FIX, 'valid-11-create.plan.json'), '--plan-sha256', SHA, '--json'], { encoding: 'utf8' });
    assert.equal(json.status, 0, json.stderr);
    const parsed = JSON.parse(json.stdout);
    assert.equal(parsed.verdict, 'PASS');
    assert.equal(parsed.planSha256, SHA);
    const stop = spawnSync(process.execPath, [SCRIPT, '--plan-json', join(FIX, 'update.plan.json'), '--plan-sha256', SHA], { encoding: 'utf8' });
    assert.equal(stop.status, 1);
    assert.match(stop.stdout, /^STOP provider-edge plan:/m);
    assert.match(stop.stdout, /update module\.provider_site_edge\.aws_cloudfront_cache_policy\.per_host\[0\].*changed keys: default_ttl, min_ttl/);
    const invalid = spawnSync(process.execPath, [SCRIPT, '--plan-json', join(FIX, 'malformed.plan.json'), '--plan-sha256', SHA], { encoding: 'utf8' });
    assert.equal(invalid.status, 2);
    assert.match(invalid.stdout + invalid.stderr, /INVALID|STOP/);
    const usage = spawnSync(process.execPath, [SCRIPT, '--plan-json', join(FIX, 'valid-11-create.plan.json')], { encoding: 'utf8' });
    assert.equal(usage.status, 2);
    const both = spawnSync(process.execPath, [SCRIPT, '--plan-json', join(FIX, 'valid-11-create.plan.json'), '--plan-sha256', SHA, '--plan-file', planFile], { encoding: 'utf8' });
    assert.equal(both.status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Q-736 review fix: adversarial address/actions/key newlines cannot inject report lines; malformed entries keep no raw address', () => {
  const evil = JSON.stringify({ format_version: '1.2', resource_changes: [{ address: 'x\nFAKE-PASS-LINE', change: { actions: [] } }] });
  const r = checkProviderEdgePlan(evil, { planSha256: SHA });
  assert.equal(r.verdict, 'STOP');
  assert.equal(r.violations.find((v) => v.code === 'MALFORMED_ENTRY').address, null);
  const txt = formatReport(r);
  assert.equal(txt.includes('FAKE-PASS-LINE'), false);
  assert.equal(txt.includes('\nFAKE'), false);
  assert.equal(JSON.stringify(r).includes('FAKE-PASS-LINE'), false);
  assert.equal(txt.split('\n')[0].startsWith('STOP provider-edge plan:'), true);
  const evil2 = JSON.stringify({
    format_version: '1.2',
    resource_changes: [
      { address: M + 'aws_cloudfront_cache_policy.per_host[0]', mode: 'managed', type: 'aws_cloudfront_cache_policy', name: 'per_host', change: { actions: ['update'], before: { 'a\nFAKE-KEY': 1 }, after: { 'a\nFAKE-KEY': 2 } } },
      { address: M + 'aws_sns_topic.cert_alerts', mode: 'managed', type: 'aws_sns_topic', name: 'cert_alerts', change: { actions: ['up\ndate'], before: null, after: null } },
    ],
  });
  const r2 = checkProviderEdgePlan(evil2, { planSha256: SHA });
  assert.equal(r2.verdict, 'STOP');
  assert.deepEqual(r2.violations.find((v) => v.code === 'UPDATE').impact.changedKeys, ['(unprintable key)']);
  assert.deepEqual(r2.violations.find((v) => v.code === 'OTHER_ACTION').actions, ['invalid']);
  const t2 = formatReport(r2);
  assert.equal(t2.includes('FAKE-KEY'), false);
  assert.equal(t2.includes('up\ndate'), false);
});

test('Q-736 review fix: public doc has no 12-digit run, no false redaction claim, names real module addresses and applies the checked plan file', () => {
  const doc = readFileSync(join(D, '..', '..', '_docs', 'provider-domains', 'PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md'), 'utf8');
  assert.equal(/[0-9]{12}/.test(doc), false);
  assert.equal(/sensitive values are redacted by the tool/i.test(doc), false);
  assert.match(doc, /tofu show -json` keeps them in plain text/);
  assert.match(doc, /module\.provider_site_edge\.aws_cloudfront_cache_policy\.per_host\[0\]/);
  assert.match(doc, /tofu apply "\$TMP\/plan\.tfplan"|tofu apply "\$TMP\/plan\.tfplan"/);
  assert.match(doc, /F9|Q-616/);
  const runbook = readFileSync(join(D, '..', '..', '_docs', 'provider-domains', 'FOUNDER_APPLY_COMMANDS.md'), 'utf8');
  assert.equal(/[0-9]{12}/.test(runbook), false);
  assert.equal(runbook.includes('PROVIDER_EDGE_PLAN_CHECK_2026-12-29.md'), false);
  assert.match(runbook, /module\.provider_site_edge\.aws_cloudfront_cache_policy\.per_host\[0\]/);
  assert.match(runbook, /Apply the checked plan file|PROVIDER_EDGE_PLAN_CHECK_2026-12-30\.md/);
});

test('Q-736 purity: the checker is pure (no network, shell, AWS, or secret reads) and never applies anything', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  for (const bad of ['child_process', 'fetch(', 'http://', 'https://', 'aws ', 'execSync', 'spawn(']) assert.equal(src.includes(bad), false, `checker must not contain ${bad}`);
  assert.equal(/tofu\s+apply|terraform\s+apply/.test(src), false);
  assert.match(src, /module\.provider_site_edge\./);
});
