// Q-503 (criterion 10, ruling R9.1-R9.4): scope-file validation and unchanged-default tests for tenant exclusion
// in the identity/consent database snapshot. Synthetic data only; no database, no network, no real data.
// The real-schema link-map, proof, fail-closed and post-check acceptance tests are in
// identity-consent-db-snapshot-linkmap.test.mjs (B1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadTenantExclusionFile, main, snapshotFromTables } from './identity-consent-db-snapshot.mjs';
import { missingModels, snapshot } from './identity-consent-reconcile.mjs';
import { generateDataset, loadModels } from './identity-consent-seed.mjs';

const models = loadModels();
const io = () => { const o = { out: '', err: '' }; return { o, io: { out: (s) => { o.out += s; }, err: (s) => { o.err += s; } } }; };
const scratch = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'q503-c10-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const writePrivate = (dir, value, name = 'tenant-exclusion.json') => {
  const file = join(dir, name);
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value), { mode: 0o600 });
  return file;
};
const EXCLUDED_TENANT = 'ten-0';

test('R9.1: private scope file accepts a tenant-id list or {tenantIds}, records only its sha256', () => scratch((dir) => {
  const list = writePrivate(dir, [EXCLUDED_TENANT], 'list.json');
  const object = writePrivate(dir, { tenantIds: [EXCLUDED_TENANT] }, 'object.json');
  const a = loadTenantExclusionFile(list);
  const b = loadTenantExclusionFile(object);
  assert.deepEqual(a.tenantIds, [EXCLUDED_TENANT]);
  assert.deepEqual(b.tenantIds, [EXCLUDED_TENANT]);
  assert.equal(a.sha256, createHash('sha256').update(JSON.stringify([EXCLUDED_TENANT])).digest('hex'));
  assert.equal(b.sha256, createHash('sha256').update(JSON.stringify({ tenantIds: [EXCLUDED_TENANT] })).digest('hex'));
  assert.notEqual(a.sha256, b.sha256);
  assert.deepEqual(Object.keys(a).sort(), ['sha256', 'tenantIds']);
}));

test('R9.1: scope file inside any git repository is refused (including via symlink); no id or path in the error', () => scratch((dir) => {
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, '.git'), { recursive: true });
  const inside = writePrivate(repo, [EXCLUDED_TENANT]);
  const outside = writePrivate(dir, [EXCLUDED_TENANT], 'outside.json');
  const link = join(dir, 'link.json');
  symlinkSync(inside, link);
  for (const file of [inside, link]) {
    assert.throws(() => loadTenantExclusionFile(file), (e) => {
      assert.match(e.message, /outside every git repository/);
      assert.ok(!e.message.includes(EXCLUDED_TENANT));
      assert.ok(!e.message.includes(repo));
      return true;
    });
  }
  assert.equal(loadTenantExclusionFile(outside).tenantIds[0], EXCLUDED_TENANT);
}));

test('R9.1: malformed scope files fail closed without echoing any tenant id', () => scratch((dir) => {
  const bad = [
    'not json', '', '[]', '{}', { tenantIds: [] }, { tenantIds: ['ok-id', 'ok-id'] }, { tenantIds: ['ok-id', ''] },
    { tenantIds: ['ok-id', ' padded '] }, { tenantIds: [5] }, { tenantIds: ['ok-id'], extra: true },
    ['secret-tenant-id-1', 7],
  ];
  for (const value of bad) {
    const file = writePrivate(dir, value);
    assert.throws(() => loadTenantExclusionFile(file), (e) => {
      assert.ok(!e.message.includes('secret-tenant-id-1'));
      assert.ok(!e.message.includes('ok-id'));
      assert.ok(!e.message.includes(file));
      return true;
    });
  }
  assert.throws(() => loadTenantExclusionFile(join(dir, 'missing.json')), /missing or unreadable/);
}));

test('no exclusion option: snapshot shape and strict replica default are unchanged; provider-only restore stays incomplete', () => {
  const ds = generateDataset({});
  const plain = snapshot(ds, { models });
  const { snap } = snapshotFromTables(ds.tables, { label: 'scratch', scope: ds.meta.replicationScope });
  assert.equal(snap.exclusion, undefined);
  assert.deepEqual(snap.tables, plain.tables);
  assert.deepEqual(snap.effectiveConsent, plain.effectiveConsent);
  assert.deepEqual(snap.checks, plain.checks);
  // R9.4: strict mode is the default; the fixture is intentionally partially replicated.
  const { snap: strict } = snapshotFromTables(ds.tables, { label: 'scratch' });
  assert.ok(strict.checks.p5.sourceWithoutReplica > 0, 'fixture without scope stays strict (partial replicas counted)');
  // R9.4 platform scope: a provider-only subset is still missing most models; no scope widening is added.
  const providerNames = new Set(models.models.filter((m) => m.owner === 'PROVIDER').map((m) => m.name));
  const providerTables = Object.fromEntries(Object.entries(ds.tables).filter(([n]) => providerNames.has(n)));
  const { snap: providerOnly } = snapshotFromTables(providerTables, { label: 'provider-only' });
  assert.equal(missingModels(providerOnly).length, models.models.length - providerNames.size);
});

test('CLI: --exclude-tenants-file validation is exit 2 and never prints an id, path or URL', () => scratch((dir) => {
  const good = writePrivate(dir, [EXCLUDED_TENANT]);
  const badText = writePrivate(dir, '{"tenantIds":["secret-tenant-id-9", 7]}', 'bad.json');
  const repo = join(dir, 'repo'); mkdirSync(join(repo, '.git'), { recursive: true });
  const inside = writePrivate(repo, [EXCLUDED_TENANT], 'inside.json');
  const env = { TARGET: 'postgres://u:pw@db.example.com/x' };
  for (const argv of [
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file', badText],
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file', inside],
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file'],
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file', join(dir, 'missing.json')],
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file', good],
  ]) {
    const a = io();
    assert.equal(main(argv, a.io, env), 2);
    assert.ok(a.o.out === '');
    assert.ok(!a.o.err.includes('secret-tenant-id-9'));
    assert.ok(!a.o.err.includes(EXCLUDED_TENANT));
    assert.ok(!a.o.err.includes('pw'));
    assert.ok(!a.o.err.includes('db.example.com'));
    assert.ok(!a.o.err.includes('q503-c10-'));
  }
}));
