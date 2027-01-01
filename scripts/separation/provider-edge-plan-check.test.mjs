import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

test('Q-736 IR follow-up: importing / moved state is a STOP on ANY action, including a create (previously passed)', () => {
  const base = JSON.parse(readFileSync(join(FIX, 'valid-11-create.plan.json'), 'utf8'));
  assert.equal(checkProviderEdgePlan(JSON.stringify(base), { planSha256: SHA }).verdict, 'PASS');
  const withImporting = JSON.parse(JSON.stringify(base));
  withImporting.resource_changes[0].change.importing = { id: 'existing-id' };
  const r1 = checkProviderEdgePlan(JSON.stringify(withImporting), { planSha256: SHA });
  assert.equal(r1.verdict, 'STOP');
  assert.equal(r1.violations.some((v) => v.code === 'STATE_CHANGE' && v.address === withImporting.resource_changes[0].address && /imports existing state/.test(v.impact.note)), true);
  const withRcMove = JSON.parse(JSON.stringify(base));
  withRcMove.resource_changes[1].previous_address = 'module.provider_site_edge.aws_cloudfront_key_value_store.old[0]';
  const r2 = checkProviderEdgePlan(JSON.stringify(withRcMove), { planSha256: SHA });
  assert.equal(r2.verdict, 'STOP');
  assert.equal(r2.violations.some((v) => v.code === 'STATE_CHANGE' && /moves state/.test(v.impact.note)), true);
  const withChangeMove = JSON.parse(JSON.stringify(base));
  withChangeMove.resource_changes[2].change.previous_address = 'module.provider_site_edge.aws_cloudfront_function.old[0]';
  assert.equal(checkProviderEdgePlan(JSON.stringify(withChangeMove), { planSha256: SHA }).verdict, 'STOP');
});

test('Q-736 review fix + IR re-review: public docs/script have no 12-digit run, no false redaction claim, real module addresses, and the founder command is the bash script with a typed confirmation', () => {
  const doc = readFileSync(join(D, '..', '..', '_docs', 'provider-domains', 'PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md'), 'utf8');
  assert.equal(/[0-9]{12}/.test(doc), false);
  assert.equal(/sensitive values are redacted by the tool/i.test(doc), false);
  assert.match(doc, /tofu show -json` keeps them in plain text/);
  assert.match(doc, /module\.provider_site_edge\.aws_cloudfront_cache_policy\.per_host\[0\]/);
  assert.match(doc, /F9|Q-616/);
  // IR re-review blocker 1+2: the founder command is one bash script, stops before apply for a typed confirmation, and is not a pasted block.
  assert.equal(doc.includes('set -euo pipefail'), false);
  assert.equal(doc.includes('sha256sum'), false);
  assert.match(doc, /bash scripts\/separation\/provider-edge-apply\.sh/);
  assert.match(doc, /RECORDED-F9-AND-CHECKS/);
  assert.match(doc, /does not run `tofu init`/);
  assert.match(doc, /Q-613/);
  assert.match(doc, /Q-615/);
  assert.equal((doc.match(/Fixtures and red-first tests/g) || []).length, 1);
  const runbook = readFileSync(join(D, '..', '..', '_docs', 'provider-domains', 'FOUNDER_APPLY_COMMANDS.md'), 'utf8');
  assert.equal(/[0-9]{12}/.test(runbook), false);
  assert.equal(runbook.includes('PROVIDER_EDGE_PLAN_CHECK_2026-12-29.md'), false);
  assert.match(runbook, /module\.provider_site_edge\.aws_cloudfront_cache_policy\.per_host\[0\]/);
  assert.match(runbook, /bash scripts\/separation\/provider-edge-apply\.sh/);
  // RULING 20261230T0452Z: the old fresh-account `-target` blocks are retired; the checked-plan script is the one apply path (see q736-founder-command-hygiene.test.mjs).
  assert.equal(runbook.includes('FRESH-ACCOUNT ONLY from here'), false);
  assert.equal(/tofu apply -target/.test(runbook), false);
  assert.match(runbook, /The old fresh-account `-target` bootstrap sequence is retired/);
  assert.match(runbook, /part of the 11-add plan/);
  // The founder script itself: syntax, safety primitives, stop-before-apply confirmation, no account id, portable hashing (node, not sha256sum).
  const script = readFileSync(join(D, '..', '..', 'scripts', 'separation', 'provider-edge-apply.sh'), 'utf8');
  assert.equal(/[0-9]{12}/.test(script), false);
  assert.equal(script.includes('sha256sum'), false);
  for (const line of ['set -euo pipefail', 'umask 077', 'mktemp -d', "trap 'rm -rf \"$TMP\"' EXIT", 'tofu plan -out="$TMP/plan.tfplan"', 'tofu show -json "$TMP/plan.tfplan"', 'tofu apply "$TMP/plan.tfplan"', 'RECORDED-F9-AND-CHECKS', 'read -r CONFIRM', 'tofu init', "contains(Name, '052.')", "starts_with(Name, '*')", "contains(Aliases.Items, '*.test.kiorly.com')"]) {
    assert.equal(script.includes(line), true, `script must contain: ${line}`);
  }
  // the apply is strictly after the typed confirmation and the re-hash guard
  assert.equal(script.indexOf('tofu apply "$TMP/plan.tfplan"') > script.indexOf('read -r CONFIRM'), true);
  assert.equal(script.indexOf('tofu apply "$TMP/plan.tfplan"') > script.indexOf('changed since PASS'), true);
  assert.equal(/^tofu apply /m.test(script), true);
  assert.equal(/(^|\n)tofu apply (?!")/m.test(script), false);
  const syntax = spawnSync('bash', ['-n', join(D, '..', '..', 'scripts', 'separation', 'provider-edge-apply.sh')], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
});

test('Q-736 IR follow-up: provider-edge-apply.sh stops before apply — checker STOP, read-only check non-empty, missing env, and no/wrong typed confirmation all apply nothing; only the exact RECORDED-F9-AND-CHECKS:<hash12> applies the checked plan file', () => {
  const root = mkdtempSync(join(tmpdir(), 'q736-apply-'));
  try {
    const sep = join(root, 'scripts', 'separation'); mkdirSync(sep, { recursive: true });
    writeFileSync(join(sep, 'provider-edge-apply.sh'), readFileSync(join(D, 'provider-edge-apply.sh'), 'utf8'));
    writeFileSync(join(sep, 'provider-edge-plan-check.mjs'), readFileSync(SCRIPT, 'utf8'));
    // Q-879 M6 (Q-291): the wrapper now requires the FINAL state-encryption shape before it proceeds, via scripts/separation/q879-final-shape.mjs.
    // This fixture is a temp repo root, so it must carry both the helper and a final-shaped versions.tf (the committed file is still migration-shaped).
    writeFileSync(join(sep, 'q879-final-shape.mjs'), readFileSync(join(D, 'q879-final-shape.mjs'), 'utf8'));
    const FINAL_VERSIONS = [
      'terraform {', '  encryption {',
      '    key_provider "aws_kms" "state" {', '      kms_key_id = var.state_kms_key_id', '      region     = var.state_kms_region', '      key_spec   = "AES_256"', '    }',
      '    method "aes_gcm" "default" {', '      keys = key_provider.aws_kms.state', '    }',
      '    state {', '      method   = method.aes_gcm.default', '      enforced = true', '    }',
      '    plan {', '      method   = method.aes_gcm.default', '      enforced = true', '    }',
      '  }', '}', '',
    ].join('\n');
    const MIGRATION_VERSIONS = [
      'terraform {', '  encryption {',
      '    key_provider "aws_kms" "state" {', '      kms_key_id = var.state_kms_key_id', '      region     = var.state_kms_region', '      key_spec   = "AES_256"', '    }',
      '    method "unencrypted" "migrate" {}',
      '    method "aes_gcm" "default" {', '      keys = key_provider.aws_kms.state', '    }',
      '    state {', '      method = method.aes_gcm.default', '      fallback {', '        method = method.unencrypted.migrate', '      }', '    }',
      '    plan {', '      method   = method.aes_gcm.default', '      enforced = true', '    }',
      '  }', '}', '',
    ].join('\n');
    const stackDir = join(root, 'infra', 'tofu', 'live', 'staging', 'frankfurt', 'provider-sites');
    mkdirSync(join(stackDir, '.terraform'), { recursive: true });
    writeFileSync(join(stackDir, 'versions.tf'), FINAL_VERSIONS);
    const bin = join(root, 'bin'); mkdirSync(bin);
    const applyLog = join(root, 'apply.log');
    writeFileSync(join(bin, 'tofu'), [
      '#!/usr/bin/env bash',
      'case "$1" in',
      '  state) printf "%s\\n" cert validation sns key function connection wildcard-route ;;',
      '  plan) printf "FAKE-TFPLAN-BYTES" > "${2#-out=}" ;;',
      '  show) cat "$FAKE_PLAN_JSON" ;;',
      '  apply) echo "FAKE-APPLY $2" >> "$FAKE_APPLY_LOG" ;;',
      '  *) echo "unexpected tofu $*" >&2; exit 9 ;;',
      'esac',
    ].join('\n') + '\n');
    // The fake `aws` EVALUATES the script's actual --query literals against fixtures (no canned output by scenario):
    //  - Route 53 wildcard: the script must match the wire form (escaped \052.) AND a literal * form; exact records never match.
    //  - CloudFront: the script's alias query must match an alias equal to *.test.kiorly.com and never www.test.kiorly.com.
    writeFileSync(join(bin, 'aws'), [
      '#!/usr/bin/env node',
      'const args = process.argv.slice(2);',
      'const qi = args.indexOf("--query");',
      'const query = qi === -1 ? "" : String(args[qi + 1] || "");',
      'const out = [];',
      'if (args[1] === "list-resource-record-sets") {',
      '  const names = String(process.env.FAKE_R53 || "").split(",").map((s) => s.trim()).filter(Boolean);',
      "  const escaped = query.includes(\"contains(Name, '052.')\") || query.includes('contains(Name, `052.`)');",
      "  const literal = query.includes(\"starts_with(Name, '*')\") || query.includes(\"contains(Name, '*.')\");",
      '  for (const n of names) if ((escaped && n.includes("052.")) || (literal && n.startsWith("*"))) out.push(n);',
      '} else if (args[1] === "list-distributions") {',
      '  const dists = JSON.parse(process.env.FAKE_CF || "{}");',
      '  const want = "*.test.kiorly.com";',
      '  for (const [id, aliases] of Object.entries(dists)) if (query.includes(want) && Array.isArray(aliases) && aliases.includes(want)) out.push(id);',
      '}',
      'if (out.length) process.stdout.write(out.join("\\t") + "\\n");',
      'process.exit(0);',
    ].join('\n') + '\n');
    chmodSync(join(bin, 'tofu'), 0o755); chmodSync(join(bin, 'aws'), 0o755);
    const hash = createHash('sha256').update('FAKE-TFPLAN-BYTES').digest('hex');
    const cleanEnv = { ...process.env }; delete cleanEnv.NODE_TEST_CONTEXT; delete cleanEnv.NODE_TEST_WORKER_ID; delete cleanEnv.NODE_OPTIONS; // a node --test child must not inherit the worker context into the script's own `node` calls
    const baseEnv = {
      ...cleanEnv, PATH: `${bin}:${process.env.PATH}`, FAKE_APPLY_LOG: applyLog, FAKE_PLAN_JSON: join(FIX, 'valid-11-create.plan.json'),
      STATE_BUCKET: 'kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1', TF_VAR_origin_domain: 'sites-origin.test.kiorly.com', TF_VAR_wildcard_zone_id: 'ZTEST', TF_VAR_origin_edge_secret: 'not-a-real-secret',
    };
    const run = (over = {}, input = '') => spawnSync('bash', [join(sep, 'provider-edge-apply.sh')], { encoding: 'utf8', input, env: { ...baseEnv, ...over }, timeout: 30000 });
    const applied = () => { try { return readFileSync(applyLog, 'utf8'); } catch { return ''; } };

    // 1) PASS, but no typed confirmation: nothing applied (exit 3).
    let r = run();
    assert.equal(r.status, 3, r.stderr);
    assert.equal(applied(), '');
    assert.match(r.stdout, /PASS provider-edge plan: 11 expected creates/);
    assert.match(r.stdout, /F9 state-protection/);
    assert.match(r.stdout, /Q-613/);
    assert.match(r.stdout, /Q-615/);
    assert.match(r.stderr, /NOTHING WAS APPLIED/);

    // 2) wrong confirmation: nothing applied.
    r = run({}, 'yes\n');
    assert.equal(r.status, 3, r.stderr);
    assert.equal(applied(), '');

    // 3) exact confirmation: the ONE tofu apply is on the saved plan file ($TMP/plan.tfplan), never on status/list/other files.
    r = run({}, `RECORDED-F9-AND-CHECKS:${hash.slice(0, 12)}\n`);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(applied(), /^FAKE-APPLY .*plan\.tfplan\n$/);
    assert.equal(applied().split('\n').filter(Boolean).length, 1);

    // 4) checker STOP (update plan): exit 1, nothing applied even with the correct confirmation.
    writeFileSync(applyLog, '');
    r = run({ FAKE_PLAN_JSON: join(FIX, 'update.plan.json') }, `RECORDED-F9-AND-CHECKS:${hash.slice(0, 12)}\n`);
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.equal(applied(), '');
    assert.match(r.stderr, /checker refused this plan/);

    // 5) read-only pre-apply checks against fixtures, through the fake `aws` that evaluates the script's actual query literals:
    //    wildcard in Route 53's escaped \052. form -> STOP; wildcard in literal * form -> STOP; exact records only -> not a wildcard.
    r = run({ FAKE_R53: '\\052.test.kiorly.com.,www.test.kiorly.com.' }, `RECORDED-F9-AND-CHECKS:${hash.slice(0, 12)}\n`);
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.equal(applied(), '');
    assert.match(r.stderr, /wildcard record already exists/);
    r = run({ FAKE_R53: '*.test.kiorly.com.,www.test.kiorly.com.' }, `RECORDED-F9-AND-CHECKS:${hash.slice(0, 12)}\n`);
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.equal(applied(), '');
    assert.match(r.stderr, /wildcard record already exists/);
    r = run({ FAKE_R53: 'www.test.kiorly.com.,mail.test.kiorly.com.' }, '');
    assert.equal(r.status, 3, r.stderr + r.stdout); // exact records are not a wildcard; no confirmation -> nothing applied
    //    CloudFront: the fake evaluates the actual alias query; *.test.kiorly.com stops, a non-wildcard alias does not.
    r = run({ FAKE_CF: '{"E123":["*.test.kiorly.com"],"E999":["www.test.kiorly.com"]}' }, `RECORDED-F9-AND-CHECKS:${hash.slice(0, 12)}\n`);
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.equal(applied(), '');
    assert.match(r.stderr, /already claims \*\.test\.kiorly\.com/);
    r = run({ FAKE_CF: '{"E999":["www.test.kiorly.com"]}' }, '');
    assert.equal(r.status, 3, r.stderr + r.stdout);

    // 6) prerequisites fail closed: missing env var or missing tofu init, nothing applied.
    const env2 = { ...baseEnv }; delete env2.STATE_BUCKET;
    r = spawnSync('bash', [join(sep, 'provider-edge-apply.sh')], { encoding: 'utf8', input: '', env: env2 });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /STATE_BUCKET is not set/);
    rmSync(join(root, 'infra', 'tofu', 'live', 'staging', 'frankfurt', 'provider-sites', '.terraform'), { recursive: true, force: true });
    r = run({}, `RECORDED-F9-AND-CHECKS:${hash.slice(0, 12)}\n`);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /tofu init has not been run/);
    assert.equal(applied(), '');
    assert.equal(existsSync(join(root, 'scripts', 'separation', 'provider-edge-apply.sh')), true);

    // 7) Q-879 M6: a migration-shaped versions.tf (unencrypted fallback, no state.enforced) is refused BEFORE anything else runs — even with the exact confirmation,
    //    nothing is applied (exit 2, the guard names the migration shape). Restores the final shape afterwards.
    mkdirSync(join(stackDir, '.terraform'), { recursive: true });
    writeFileSync(join(stackDir, 'versions.tf'), MIGRATION_VERSIONS);
    writeFileSync(applyLog, '');
    r = run({}, `RECORDED-F9-AND-CHECKS:${hash.slice(0, 12)}\n`);
    assert.equal(r.status, 2, r.stderr + r.stdout);
    assert.match(r.stderr, /versions\.tf is not in the FINAL state-encryption shape \(Q-879: migration\)/);
    assert.equal(applied(), '');
    writeFileSync(join(stackDir, 'versions.tf'), FINAL_VERSIONS);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Q-736 follow-up (ORDER 0432Z / IR N1-N3): the doc block is only the bash line; the runbook Plan block has no hand tofu plan and no zsh-breaking trailing comments', () => {
  const doc = readFileSync(join(D, '..', '..', '_docs', 'provider-domains', 'PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md'), 'utf8');
  const runbook = readFileSync(join(D, '..', '..', '_docs', 'provider-domains', 'FOUNDER_APPLY_COMMANDS.md'), 'utf8');
  // N1: pasting the block must be a single command; comments moved into prose (no `#` line, no backticked tofu init inside a code block).
  assert.equal(/```bash\nbash scripts\/separation\/provider-edge-apply\.sh\n```/.test(doc), true);
  assert.equal(doc.includes('# From the Clinic repo root'), false);
  assert.equal(doc.includes('#   export '), false);
  // N2: the runbook Plan block no longer runs `tofu plan -out plan.tfplan` (a hand plan would hold the signing key on disk and is not the checked plan);
  //     it keeps `tofu init` and points to the script.
  assert.equal(/^tofu plan -out plan\.tfplan$/m.test(runbook), false);
  assert.match(runbook, /^tofu init -backend-config="bucket=\$STATE_BUCKET"/m);
  assert.match(runbook, /bash scripts\/separation\/provider-edge-apply\.sh/);
  assert.match(runbook, /Do not run `tofu plan` by hand/);
  // N3: no trailing `#` comments with parentheses inside the runbook Plan block (default zsh has no interactive comments).
  assert.equal(runbook.includes('# both must be non-empty'), false);
  assert.equal(runbook.includes('# expected: 5 instances'), false);
  // The Plan block still starts at the repository root for the env exports and only cd's for init/state.
  assert.equal(/export STATE_BUCKET=.*\n(?:.*\n)*?cd infra\/tofu\/live\/staging\/frankfurt\/provider-sites\ntofu init/.test(runbook), true);
});

test('Q-736 purity: the checker is pure (no network, shell, AWS, or secret reads) and never applies anything', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  for (const bad of ['child_process', 'fetch(', 'http://', 'https://', 'aws ', 'execSync', 'spawn(']) assert.equal(src.includes(bad), false, `checker must not contain ${bad}`);
  assert.equal(/tofu\s+apply|terraform\s+apply/.test(src), false);
  assert.match(src, /module\.provider_site_edge\./);
});
