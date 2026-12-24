// Pure helpers for the release/rollback matrix harness (V20.2 s14, W185). No network, no AWS, no deploy. Evidence label: BUILT, FIXTURE_TESTED by rr.test.mjs.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEvidenceRecord } from '../../launch-gates/tools/collect-facts.mjs';
import { checkMigrations, collect } from '../failure-isolation/k-migration-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const loadMatrix = (p = join(HERE, 'case-matrix.json')) => JSON.parse(readFileSync(p, 'utf8'));

export const VERIFICATION_KEYS = ['artifactIdentity', 'oppositeServiceUnchanged', 'supportedCompatibility', 'criticalJourneys', 'dataIntegrity', 'recoveryDuration', 'noDeploymentCoupling'];
export const FOUNDER_CONFIRMATION = 'confirmed by the founder, D-P, 24 Dec 2026';
// The founder's V20.2 section 14 lettering (D-P). A re-letter drift is caught here, not by a reader.
export const FOUNDER_LETTERS = { A: /upgrade Marketplace.*Provider Services remains unchanged/i, B: /upgrade Provider Services.*Marketplace remains unchanged/i, C: /rollback Marketplace without rolling back Provider/i, D: /rollback Provider Services without rolling back Marketplace/i, E: /shared packages in one consumer.*another remains on a supported previous version/i, F: /Business product while Marketplace is unavailable/i, G: /backward-compatible database change.*older supported application versions/i, H: /recover from a failed deployment without customer data loss/i };

const REQUIRED = ['id', 'founderText', 'title', 'kind', 'steps', 'expectChangedKeys', 'released', 'rolledBack', 'absentOrUntouched', 'assertions', 'verification', 'blockedBy', 'needsTestWindow', 'harness', 'existingEvidence'];
const checkSteps = (m, c, errs) => { for (const s of c.steps ?? []) if (!m.products[s.product] || !['NEW', 'OLD'].includes(s.to)) errs.push(`${c.id}: bad step ${JSON.stringify(s)}`); };
const checkBlockers = (m, c, errs) => { for (const b of c.blockedBy ?? []) if (!m.blockers?.[b]) errs.push(`${c.id}: blockedBy ${b} is not in the blockers registry`); };
const BLOCKER_STATUS = ['OPEN', 'DECIDED_NOT_IMPLEMENTED', 'FIX_MERGED_UNVERIFIED_ON_TEST'];
export const checkBlockerRegistry = (m) => Object.entries(m.blockers ?? {}).flatMap(([k, b]) => [...(BLOCKER_STATUS.includes(b.status) ? [] : [`blocker ${k}: status must be one of ${BLOCKER_STATUS.join(', ')} (a merged fix is never VERIFIED here: only a real TEST window verifies)`]), ...(b.state ? [] : [`blocker ${k}: state text missing`])]);
export function checkMatrix(m) {
  const errs = [];
  const ids = (m.cases ?? []).map((c) => c.id);
  if (ids.join('') !== 'ABCDEFGH') errs.push(`cases must be exactly A..H in order, got ${ids.join('')}`);
  for (const c of m.cases ?? []) {
    for (const k of REQUIRED) if (c[k] === undefined) errs.push(`${c.id}: missing ${k}`);
    if (!Array.isArray(c.assertions) || c.assertions.length < 3) errs.push(`${c.id}: needs at least 3 assertions`);
    if (FOUNDER_LETTERS[c.id] && !FOUNDER_LETTERS[c.id].test(c.founderText ?? '')) errs.push(`${c.id}: founderText does not match the founder's case ${c.id} (D-P, V20.2 section 14)`);
    checkSteps(m, c, errs); checkBlockers(m, c, errs);
    for (const k of VERIFICATION_KEYS) {
      const v = c.verification?.[k];
      if (!v) { errs.push(`${c.id}: verification.${k} missing`); continue; }
      if (k === 'oppositeServiceUnchanged') {
        if (typeof v.applies !== 'boolean') errs.push(`${c.id}: verification.${k}.applies must be true or false`);
        else if (v.applies && !v.check) errs.push(`${c.id}: verification.${k} applies, so it needs a check`);
        else if (!v.applies && !v.reason) errs.push(`${c.id}: verification.${k} not applicable needs a stated reason`);
      } else if (!v.check) errs.push(`${c.id}: verification.${k}.check missing`);
    }
  }
  for (const x of m.extras ?? []) {
    if (!/^[A-H]-x\d+$/.test(x.id ?? '') || !ids.includes(x.parent) || x.id[0] !== x.parent) errs.push(`extra ${x.id}: id must be <parent letter>-x<n> with a parent case`);
    for (const k of ['title', 'kind', 'steps', 'expectChangedKeys', 'assertions', 'blockedBy', 'harness']) if (x[k] === undefined) errs.push(`extra ${x.id}: missing ${k}`);
    if (!Array.isArray(x.assertions) || x.assertions.length < 3) errs.push(`extra ${x.id}: needs at least 3 assertions`);
    checkSteps(m, x, errs); checkBlockers(m, x, errs);
  }
  errs.push(...checkBlockerRegistry(m));
  for (const w of ['A-x1', 'B-x1', 'E-x1', 'H-x1']) if (!(m.extras ?? []).some((x) => x.id === w)) errs.push(`W185 extra ${w} must be kept (never silently dropped)`);
  if (!(m.definitionSource ?? '').toLowerCase().includes(FOUNDER_CONFIRMATION.toLowerCase())) errs.push(`definitionSource must say the lettering is ${FOUNDER_CONFIRMATION}`);
  if (/\bNOT confirmed\b/.test(m.definitionSource ?? '')) errs.push('definitionSource still says the lettering is unconfirmed');
  return errs;
}

export const parseEnv = (text) => Object.fromEntries(text.split('\n').filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
export function diffEnv(a, b) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => a[k] !== b[k]).sort();
}
// every *_TAG must be an exact short or full commit sha with an optional role suffix; never latest, never empty, never a floating name
// `-provider-svc` is the real TEST Provider build tag (deploy-kx-test.yml `<sha>-provider-svc`); W185 accepted only `-provider`, which would have flagged every real Provider release as unpinned (W263)
export const PINNED_TAG = /^[0-9a-f]{7,40}(-(provider|provider-svc|marketplace))?$/;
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
  return { marketplaceTagKey: tagKey('platform-api'), jobsTagKey: tagKey('platform-jobs'), providerTagKey: tagKey('platform-provider'), providerDependsOn: dependsOn('platform-provider'), businessDependsOn: dependsOn('pharmacy-api'), marketplaceMigrateOnBoot: migrateOnBoot('platform-api'), providerMigrateOnBoot: migrateOnBoot('platform-provider') };
}

export function migrationsAdditive(gitDir, oldRef, newRef) {
  const r = checkMigrations(collect(gitDir, oldRef, newRef));
  return { additive: r.additive, added: r.added.length, violations: r.violations };
}

// The seven verification points of every founder scenario must be recorded explicitly by the operator (never inferred).
export function checkVerification(c, r) {
  const errs = [];
  for (const k of VERIFICATION_KEYS) {
    const v = r.verification?.[k];
    if (!v) { errs.push(`case ${c.id}: verification.${k} not recorded`); continue; }
    const na = k === 'oppositeServiceUnchanged' && c.verification[k].applies === false;
    if (v.status === 'NOT_APPLICABLE' && !na) { errs.push(`case ${c.id}: verification.${k} may not be NOT_APPLICABLE (the matrix says it applies)`); continue; }
    if (v.status !== 'PASS' && !(na && v.status === 'NOT_APPLICABLE')) errs.push(`case ${c.id}: verification.${k} status ${v.status} (only PASS counts)`);
    if (typeof v.evidence !== 'string' || v.evidence.trim().length < 10) errs.push(`case ${c.id}: verification.${k} needs evidence text`);
    if (k === 'recoveryDuration' && !(Number.isFinite(v.seconds) && v.seconds >= 0)) errs.push(`case ${c.id}: verification.recoveryDuration.seconds must be a measured number`);
  }
  return errs;
}

// Build the launch-gates/evidence/G13.json record from REAL window results. Refuses anything that is not a complete, all-pass, linked run.
export function buildG13Record(results, matrix = loadMatrix()) {
  const errs = [];
  const RUN = /^https:\/\/github\.com\/mshall\/[^/]+\/actions\/runs\/\d+/;
  const byId = Object.fromEntries((results.cases ?? []).map((c) => [c.id, c]));
  const exById = Object.fromEntries((results.extras ?? []).map((c) => [c.id, c]));
  for (const c of matrix.cases) {
    const r = byId[c.id];
    if (!r) { errs.push(`case ${c.id}: no result`); continue; }
    if (r.status !== 'PASS') errs.push(`case ${c.id}: status ${r.status} (only PASS counts; BLOCKED and FAIL stay visible)`);
    if (!RUN.test(r.runUrl ?? '')) errs.push(`case ${c.id}: runUrl must be a GitHub Actions run link (no run id, no DEPLOYED_TEST)`);
    if (!Number.isInteger(r.assertionsPassed) || r.assertionsPassed !== r.assertionsTotal || r.assertionsTotal < c.assertions.length) errs.push(`case ${c.id}: all ${c.assertions.length} assertions must be recorded and pass`);
    errs.push(...checkVerification(c, r));
  }
  for (const x of matrix.extras ?? []) {
    const r = exById[x.id];
    if (!r) { errs.push(`extra ${x.id}: no result (W185 extras are part of the window, never dropped)`); continue; }
    if (r.status !== 'PASS') errs.push(`extra ${x.id}: status ${r.status} (only PASS counts)`);
    if (!RUN.test(r.runUrl ?? '')) errs.push(`extra ${x.id}: runUrl must be a GitHub Actions run link`);
    if (!Number.isInteger(r.assertionsPassed) || r.assertionsPassed !== r.assertionsTotal || r.assertionsTotal < x.assertions.length) errs.push(`extra ${x.id}: all ${x.assertions.length} assertions must be recorded and pass`);
  }
  const t = { total: 0, passed: 0, failed: 0, skipped: 0 };
  for (const r of [...(results.cases ?? []), ...(results.extras ?? [])]) {
    t.total += r.assertionsTotal ?? 0; t.passed += r.assertionsPassed ?? 0;
    t.failed += (r.assertionsTotal ?? 0) - (r.assertionsPassed ?? 0); t.skipped += r.assertionsSkipped ?? 0;
  }
  const rec = { gate: 'G13', level: results.level ?? 'RUNTIME_VERIFIED', kind: 'REAL_TEST', environment: results.environment, executedAtUtc: results.executedAtUtc, validUntilUtc: results.validUntilUtc, shaSet: results.shaSet, fingerprints: results.fingerprints, contractVersions: results.contractVersions, runtimeVersions: results.runtimeVersions, testResults: t, artifactLink: results.artifactLink, reviewer: results.reviewer, owner: results.owner };
  errs.push(...validateEvidenceRecord(rec, 'G13'));
  return { ok: errs.length === 0, errors: errs, record: errs.length === 0 ? rec : null };
}
