#!/usr/bin/env node
// Local dry-run of the release/rollback matrix A-H (V20.2 s14; founder lettering D-P, 24 Dec 2026; W185 built, W195 re-lettered). NO AWS, NO deploy, NO network, NO credentials.
// It runs the REAL workspace `deploy.sh` against a fake object store (shim/aws maps s3://bucket/key to a temp dir, shim/sleep is a no-op), so the
// release.env carry-over, per-service tag upsert and `--rollback` semantics are the production code paths, not a re-implementation.
//
//   node scripts/release-rollback/rr-dryrun.mjs --workspace <dir with infra/tofu/deploy and _docs/registry> [--migrations <gitdir>:<old>:<new>]... [--out report.json]
//
// Evidence label of a PASS here: FIXTURE_TESTED (local fake store). It never lifts a gate: launch-gates/evidence/G13.json needs a REAL_TEST record.
// Exit 0 = no FAIL. Exit 1 = at least one FAIL. Exit 2 = usage. FINDING and SKIPPED are reported, never counted as pass.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMatrix, checkMatrix, parseEnv, diffEnv, unpinnedTags, composeFacts, migrationsAdditive } from './rr-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const optAll = (n) => args.flatMap((a, i) => (a === n ? [args[i + 1]] : []));
const WS = opt('--workspace') ? resolve(opt('--workspace')) : null;

const OLD = { marketplace: 'aaaaaaa', provider: 'aaaaaaa-provider', business: 'aaaaaaa' };
const NEW = { marketplace: 'bbbbbbb', provider: 'bbbbbbb-provider', business: 'bbbbbbb' };
const TAGARG = { marketplace: 'platform', provider: 'platform-provider', business: 'pharmacy-api' };
const results = [];
const add = (id, check, status, detail) => results.push({ id, check, status, detail });

function deployer(root) {
  const s3 = join(root, 's3'); mkdirSync(s3, { recursive: true });
  const script = join(WS, 'infra/tofu/deploy/scripts/deploy.sh');
  const env = { ...process.env, PATH: `${join(HERE, 'shim')}:${process.env.PATH}`, RR_FAKE_S3: s3, DEPLOY_BUCKET: 'rr-fake', SSM_DOCUMENT: 'rr-fake', KX_REGISTRY: 'example.invalid/kx-test', AWS_REGION: 'eu-central-1', KX_PROVIDER: 'aws' };
  for (const k of Object.keys(env)) if (/^(AWS_(ACCESS|SECRET|SESSION|PROFILE)|GITHUB_TOKEN)/.test(k)) delete env[k];
  const run = (...a) => { const r = spawnSync('bash', [script, 'test', ...a], { env, encoding: 'utf8' }); return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') }; };
  const current = () => { const p = join(s3, 'releases/current/release.env'); return existsSync(p) ? parseEnv(readFileSync(p, 'utf8')) : null; };
  const release = (product, which) => run('--tag', `${TAGARG[product]}=${(which === 'NEW' ? NEW : OLD)[product]}`);
  const baseline = () => run('--tag', `platform=${OLD.marketplace}`, '--tag', `platform-provider=${OLD.provider}`, '--tag', `passport=${OLD.marketplace}`, '--tag', `pharmacy-api=${OLD.marketplace}`, '--tag', `lab-api=${OLD.marketplace}`);
  return { s3, run, current, release, baseline };
}

const matrix = loadMatrix();
const mErrs = checkMatrix(matrix);
add('-', 'matrix A-H well formed, founder lettering (D-P) confirmed, seven verification points present on every case, W185 extras kept', mErrs.length ? 'FAIL' : 'PASS', mErrs.join('; ') || `${matrix.cases.length} cases, ${(matrix.extras ?? []).length} extras`);

if (!WS || !existsSync(join(WS, 'infra/tofu/deploy/scripts/deploy.sh'))) {
  for (const c of [...matrix.cases, ...(matrix.extras ?? [])]) add(c.id, 'tag isolation through real deploy.sh', 'SKIPPED', '--workspace not given or has no infra/tofu/deploy/scripts/deploy.sh: UNVERIFIED');
} else {
  // 1) per-case tag isolation, pinning, rollback-by-re-release
  for (const c of [...matrix.cases, ...(matrix.extras ?? [])]) {
    const root = mkdtempSync(join(tmpdir(), 'rr-'));
    try {
      const d = deployer(root);
      const b = d.baseline();
      if (b.code !== 0) { add(c.id, 'baseline release through deploy.sh', 'FAIL', b.out.slice(-300)); continue; }
      const base = d.current();
      let prev = base, bad = null;
      for (const [i, s] of c.steps.entries()) {
        const r = d.release(s.product, s.to);
        if (r.code !== 0) { bad = `step ${i + 1} (${s.product} ${s.to}) exit ${r.code}: ${r.out.slice(-200)}`; break; }
        const cur = d.current();
        const changed = diffEnv(prev, cur);
        const want = prev[matrix.products[s.product]] === (s.to === 'NEW' ? NEW : OLD)[s.product] ? [] : [matrix.products[s.product]];
        if (changed.join() !== want.join()) { bad = `step ${i + 1} (${s.product} ${s.to}) changed ${JSON.stringify(changed)}, expected ${JSON.stringify(want)}`; break; }
        const un = unpinnedTags(cur);
        if (un.length) { bad = `unpinned tag(s) ${un.join(',')}`; break; }
        prev = cur;
      }
      const end = diffEnv(base, d.current());
      if (!bad && end.join() !== c.expectChangedKeys.join()) bad = `end state differs from baseline in ${JSON.stringify(end)}, expected ${JSON.stringify(c.expectChangedKeys)}`;
      add(c.id, `tag isolation, pinning and ${c.steps.some((x, i) => c.steps.slice(0, i).some((y) => y.product === x.product && y.to !== x.to)) ? 'rollback by re-release of the previous pinned tag' : 'carry-over'} (real deploy.sh, fake store)`, bad ? 'FAIL' : 'PASS', bad ?? `${c.steps.length} step(s); each moved only its own tag key; end diff ${JSON.stringify(end)}`);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }

  // 2) hazard: deploy.sh --rollback undoes the LAST release of ANY product, it is not a per-service rollback
  {
    const root = mkdtempSync(join(tmpdir(), 'rr-'));
    try {
      const d = deployer(root); d.baseline();
      d.release('provider', 'NEW');
      d.run('--tag', `pharmacy-api=${NEW.marketplace}`);
      const rb = d.run('--rollback');
      const cur = d.current();
      const hazard = rb.code === 0 && cur.PLATFORM_PROVIDER_TAG === NEW.provider && cur.PHARMACY_API_TAG === OLD.marketplace;
      add('C,D,H', 'whole-release rollback hazard: --rollback reverts the last release of any product, not the one you name', hazard ? 'FINDING' : 'FAIL', hazard ? 'confirmed: a provider rollback via --rollback after another product released would revert the other product and keep the provider NEW. Per-service rollback MUST be a re-release with the previous pinned tag (runbook rule R1).' : `unexpected behaviour: exit ${rb.code}, provider ${cur?.PLATFORM_PROVIDER_TAG}, pharmacy ${cur?.PHARMACY_API_TAG}`);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }

  // 3) compose coupling: separate tag keys, and what the provider waits for (finding B7)
  const compose = join(WS, 'infra/tofu/deploy/compose/docker-compose.yml');
  if (existsSync(compose)) {
    const f = composeFacts(readFileSync(compose, 'utf8'));
    const keysOk = f.marketplaceTagKey === matrix.products.marketplace && f.providerTagKey === matrix.products.provider && f.marketplaceTagKey !== f.providerTagKey;
    add('A,B', 'Marketplace and Provider have separate image tag keys in compose', keysOk ? 'PASS' : 'FAIL', JSON.stringify({ marketplace: f.marketplaceTagKey, provider: f.providerTagKey, jobs: f.jobsTagKey }));
    add('B,D,G,H', 'provider start does not wait for a healthy Marketplace (compose depends_on)', f.providerDependsOn.includes('platform-api') ? 'FINDING' : 'PASS', f.providerDependsOn.includes('platform-api') ? 'platform-provider depends_on platform-api service_healthy: a provider release/restart is ordered behind the Marketplace health check, so a Marketplace outage blocks a provider deploy on the TEST host (AH-C2 plan blocker B7). Cases B, D, G, H (and extras B-x1, E-x1, H-x1) cannot show the absence of unexpected deployment coupling on TEST until this is removed (W189 workspace PR 561) or the Business-only compose profile exists.' : 'no depends_on on the Marketplace');
    add('F', 'Business product (pharmacy-api) does not depend on Marketplace in compose', f.businessDependsOn.some((x) => /^platform-/.test(x)) ? 'FINDING' : 'PASS', f.businessDependsOn.some((x) => /^platform-/.test(x)) ? `pharmacy-api depends_on ${f.businessDependsOn.join(',')}: a Marketplace outage blocks a Business release` : `pharmacy-api depends_on ${JSON.stringify(f.businessDependsOn)}: no Marketplace service. Stopping Marketplace and the smoke/journey behaviour with it stopped stay window assertions (UNVERIFIED).`);
    add('C,D,G,H', 'who applies migrations on boot', 'FINDING', `marketplace PRISMA_MIGRATE_ON_BOOT=${f.marketplaceMigrateOnBoot}, provider PRISMA_MIGRATE_ON_BOOT=${f.providerMigrateOnBoot}: the Marketplace image migrates on boot, so a rollback starts an OLDER image against a ledger that already holds newer migrations: it is safe only if migrations are additive (check 4) AND the older image's boot migrate tolerates unknown applied migrations (UNVERIFIED, must be shown in a TEST window, case H). Which process migrates the provider schema on TEST is UNVERIFIED.`);
  } else add('A,B', 'compose coupling', 'SKIPPED', 'docker-compose.yml not found in the workspace dir');
}

// 3b) blockers per case, from the matrix registry (state recorded by W195; the live compose check above is the automatic part for B7)
for (const c of [...matrix.cases, ...(matrix.extras ?? [])]) {
  if ((c.blockedBy ?? []).length) add(c.id, 'depends on blockers / merged fixes (none is verified on TEST)', 'FINDING', c.blockedBy.map((b) => `${b} [${matrix.blockers[b].status}]: ${matrix.blockers[b].state}`).join(' | '));
}

// 4) migrations additive and replayable (read-only git diff of immutable history)
const migs = optAll('--migrations');
if (migs.length === 0) add('A,C,D,G,H', 'migrations between OLD and NEW are additive only', 'SKIPPED', 'pass --migrations <gitdir>:<oldRef>:<newRef> per repo (marketplace, provider-services): UNVERIFIED');
for (const spec of migs) {
  const [dir, o, n] = spec.split(':');
  try { const r = migrationsAdditive(dir, o, n); add('A,C,D,G,H', `migrations additive only (${dir.split('/').pop()} ${o}..${n})`, r.additive ? 'PASS' : 'FAIL', JSON.stringify({ added: r.added, violations: r.violations })); }
  catch (e) { add('A,C,D,G,H', `migrations additive only (${spec})`, 'FAIL', String(e.message).slice(0, 200)); }
}

const fails = results.filter((r) => r.status === 'FAIL').length;
const summary = { generatedBy: 'scripts/release-rollback/rr-dryrun.mjs', evidenceLabel: 'FIXTURE_TESTED (local fake object store; no AWS; never DEPLOYED_TEST)', counts: results.reduce((o, r) => ((o[r.status] = (o[r.status] ?? 0) + 1), o), {}), results };
if (opt('--out')) writeFileSync(opt('--out'), JSON.stringify(summary, null, 2) + '\n');
for (const r of results) console.log(`${r.status.padEnd(8)} [${r.id}] ${r.check}${r.status === 'PASS' ? '' : '\n         ' + r.detail}`);
console.log(JSON.stringify(summary.counts));
process.exit(fails ? 1 : 0);
