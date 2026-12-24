// Pure helpers for the release/rollback matrix harness (V20.2 s14, W185). No network, no AWS, no deploy. Evidence label: BUILT, FIXTURE_TESTED by rr.test.mjs.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEvidenceRecord } from '../../launch-gates/tools/collect-facts.mjs';
import { checkMigrations, collect } from '../failure-isolation/k-migration-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const loadMatrix = (p = join(HERE, 'case-matrix.json')) => JSON.parse(readFileSync(p, 'utf8'));

const REQUIRED = ['id', 'title', 'kind', 'steps', 'expectChangedKeys', 'released', 'rolledBack', 'absentOrUntouched', 'assertions', 'needsTestWindow', 'harness', 'existingEvidence'];
export function checkMatrix(m) {
  const errs = [];
  const ids = (m.cases ?? []).map((c) => c.id);
  if (ids.join('') !== 'ABCDEFGH') errs.push(`cases must be exactly A..H in order, got ${ids.join('')}`);
  for (const c of m.cases ?? []) {
    for (const k of REQUIRED) if (c[k] === undefined) errs.push(`${c.id}: missing ${k}`);
    if (!Array.isArray(c.assertions) || c.assertions.length < 3) errs.push(`${c.id}: needs at least 3 assertions`);
    for (const s of c.steps ?? []) if (!m.products[s.product] || !['NEW', 'OLD'].includes(s.to)) errs.push(`${c.id}: bad step ${JSON.stringify(s)}`);
  }
  if (!/NOT confirmed/i.test(m.definitionSource ?? '')) errs.push('definitionSource must say the lettering is not confirmed');
  return errs;
}

export const parseEnv = (text) => Object.fromEntries(text.split('\n').filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
export function diffEnv(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => a[k] !== b[k]).sort();
}
// every *_TAG must be an exact short or full commit sha with an optional role suffix; never latest, never empty, never a floating name
export const PINNED_TAG = /^[0-9a-f]{7,40}(-(provider|marketplace))?$/;
export const unpinnedTags = (env) => Object.entries(env).filter(([k, v]) => /_TAG$/.test(k) && !PINNED_TAG.test(v)).map(([k, v]) => `${k}=${v}`);

// Static reading of the workspace compose file: which tag key each Marketplace/Provider service uses and what the provider waits for.
export function composeFacts(text) {
  const blocks = {};
  let cur = null;
  for (const line of text.split('\n')) {
    const m = /^  ([a-z0-9-]+):\s*$/.exec(line);
    if (m) { cur = m[1]; blocks[cur] = []; continue; }
    if (/^\S/.test(line)) cur = null;
    if (cur) blocks[cur].push(line);
  }
  const body = (name) => (blocks[name] ?? []).join('\n');
  const tagKey = (name) => /image:\s*\S*\$\{([A-Z0-9_]+)/.exec(body(name))?.[1] ?? null;
  const dependsOn = (name) => {
    const b = body(name); const i = b.indexOf('depends_on:');
    if (i < 0) return [];
    return [...b.slice(i).matchAll(/^\s{6}([a-z0-9-]+):\s*\{\s*condition:\s*service_healthy/gm)].map((x) => x[1]);
  };
  const migrateOnBoot = (name) => /PRISMA_MIGRATE_ON_BOOT:\s*"?(true|false)"?/.exec(body(name))?.[1] ?? null;
  return { marketplaceTagKey: tagKey('platform-api'), jobsTagKey: tagKey('platform-jobs'), providerTagKey: tagKey('platform-provider'), providerDependsOn: dependsOn('platform-provider'), marketplaceMigrateOnBoot: migrateOnBoot('platform-api'), providerMigrateOnBoot: migrateOnBoot('platform-provider') };
}

export function migrationsAdditive(gitDir, oldRef, newRef) {
  const r = checkMigrations(collect(gitDir, oldRef, newRef));
  return { additive: r.additive, added: r.added.length, violations: r.violations };
}

// Build the launch-gates/evidence/G13.json record from REAL window results. Refuses anything that is not a complete, all-pass, linked run.
export function buildG13Record(results, matrix = loadMatrix()) {
  const errs = [];
  const byId = Object.fromEntries((results.cases ?? []).map((c) => [c.id, c]));
  for (const c of matrix.cases) {
    const r = byId[c.id];
    if (!r) { errs.push(`case ${c.id}: no result`); continue; }
    if (r.status !== 'PASS') errs.push(`case ${c.id}: status ${r.status} (only PASS counts; BLOCKED and FAIL stay visible)`);
    if (!/^https:\/\/github\.com\/mshall\/[^/]+\/actions\/runs\/\d+/.test(r.runUrl ?? '')) errs.push(`case ${c.id}: runUrl must be a GitHub Actions run link (no run id, no DEPLOYED_TEST)`);
    if (!Number.isInteger(r.assertionsPassed) || r.assertionsPassed !== r.assertionsTotal || r.assertionsTotal < c.assertions.length) errs.push(`case ${c.id}: all ${c.assertions.length} assertions must be recorded and pass`);
  }
  const t = { total: 0, passed: 0, failed: 0, skipped: 0 };
  for (const r of results.cases ?? []) {
    t.total += r.assertionsTotal ?? 0; t.passed += r.assertionsPassed ?? 0;
    t.failed += (r.assertionsTotal ?? 0) - (r.assertionsPassed ?? 0); t.skipped += r.assertionsSkipped ?? 0;
  }
  const rec = { gate: 'G13', level: results.level ?? 'RUNTIME_VERIFIED', kind: 'REAL_TEST', environment: results.environment, executedAtUtc: results.executedAtUtc, validUntilUtc: results.validUntilUtc, shaSet: results.shaSet, fingerprints: results.fingerprints, contractVersions: results.contractVersions, runtimeVersions: results.runtimeVersions, testResults: t, artifactLink: results.artifactLink, reviewer: results.reviewer, owner: results.owner };
  errs.push(...validateEvidenceRecord(rec, 'G13'));
  return { ok: errs.length === 0, errors: errs, record: errs.length === 0 ? rec : null };
}
