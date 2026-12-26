import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDrift } from './deploy-drift-lib.mjs';
const D1 = 'sha256:' + 'a'.repeat(64), D2 = 'sha256:' + 'b'.repeat(64);
const exp = () => ({ sha: 'c1', artifacts: { seed: { digest: D1 }, api: { digest: D1 } },
  lambdas: { seed: { artifact: 'seed', actions: [{ name: 'seed', addedInCommitTime: '2026-12-26T10:00:00Z' }, { name: 'ensure', addedInCommitTime: '2026-12-26T12:00:00Z' }], payloadVersion: 2, }, },
  containers: { api: { artifact: 'api' } }, config: { seed: { envKeys: ['A'] } }, migrations: ['m1', 'm2'] });
const obs = () => ({ buildId: { sha: 'c1' }, lambdas: { seed: { imageDigest: D1, lastModified: '2026-12-26T13:00:00Z', actions: ['seed', 'ensure'], payloadVersion: 2, envKeys: ['A'] } },
  containers: { api: { imageDigest: D1, runningSha: 'c1' } }, appliedMigrations: ['m1', 'm2'] });
const kinds = (r) => r.findings.map((x) => x.kind).sort();
test('clean', () => assert.equal(checkDrift(exp(), obs()).ok, true));
test('stale lambda image vs commit that added an action', () => { const o = obs(); o.lambdas.seed.lastModified = '2026-12-26T11:00:00Z'; assert.deepEqual(kinds(checkDrift(exp(), o)), ['stale']); });
test('digest mismatch (lambda and container)', () => { const o = obs(); o.lambdas.seed.imageDigest = D2; o.containers.api.imageDigest = D2; assert.deepEqual(kinds(checkDrift(exp(), o)), ['mismatch', 'mismatch']); });
test('build id mismatch and missing', () => { const o = obs(); o.buildId = { sha: 'zz' }; assert.equal(checkDrift(exp(), o).findings[0].kind, 'mismatch'); o.buildId = null; assert.equal(checkDrift(exp(), o).findings[0].kind, 'unknown'); });
test('tag-only digest is unknown, fails closed', () => { const o = obs(); o.lambdas.seed.imageDigest = 'latest'; assert.equal(checkDrift(exp(), o).ok, false); });
test('payload contract: missing action, unknown legacy action, version', () => { const o = obs(); o.lambdas.seed.actions = ['seed', 'wipe']; o.lambdas.seed.payloadVersion = 1; const r = checkDrift(exp(), o); assert.equal(r.findings.filter((x) => x.kind === 'contract').length, 3); });
test('unknown action list never passes silently', () => { const o = obs(); o.lambdas.seed.actions = null; const r = checkDrift(exp(), o); assert.equal(r.ok, false); assert.match(r.findings[0].message, /do NOT invoke/); });
test('config drift keys', () => { const o = obs(); o.lambdas.seed.envKeys = ['B']; assert.deepEqual(kinds(checkDrift(exp(), o)), ['config', 'config']); });
test('schema behind and ahead are P0', () => { const o = obs(); o.appliedMigrations = ['m1', 'x9']; const r = checkDrift(exp(), o); assert.deepEqual(r.findings.map((x) => x.severity), ['P0', 'P0']); });
test('expected artifact without immutable digest is flagged', () => { const e = exp(); e.artifacts.seed.digest = 'v1'; assert.ok(checkDrift(e, obs()).findings.some((x) => x.kind === 'unknown')); });

// W598 follow-up: tests that kill the mutants found in review (F2) and cover the fail-closed rules (F1, F3, F4).
test('envHash mismatch is config drift (kills: envHash comparison disabled)', () => { const e = exp(); e.config.seed.envHash = 'h1'; const o = obs(); o.lambdas.seed.envHash = 'h2'; const r = checkDrift(e, o); assert.deepEqual(kinds(r), ['config']); assert.match(r.findings[0].message, /hash differs/); });
test('missing observed envHash is UNKNOWN, never skipped (F1)', () => { const e = exp(); e.config.seed.envHash = 'h1'; const r = checkDrift(e, obs()); assert.deepEqual(kinds(r), ['unknown']); });
test('container runningSha mismatch is stale (kills: runningSha check dropped)', () => { const o = obs(); o.containers.api.runningSha = 'other'; assert.deepEqual(kinds(checkDrift(exp(), o)), ['stale']); });
test('missing container runningSha is UNKNOWN (F1)', () => { const o = obs(); delete o.containers.api.runningSha; assert.deepEqual(kinds(checkDrift(exp(), o)), ['unknown']); });
test('missing observed payloadVersion is UNKNOWN, not a proven contract mismatch (F1)', () => { const o = obs(); delete o.lambdas.seed.payloadVersion; assert.deepEqual(kinds(checkDrift(exp(), o)), ['unknown']); });
test('empty or incomplete expected throws instead of passing (F3)', () => { assert.throws(() => checkDrift({ sha: 'c1' }, obs()), /declares nothing/); assert.throws(() => checkDrift({ lambdas: { a: {} } }, obs()), /sha is required/); });
test('migration order and duplicates are enforced (F4)', () => { const o = obs(); o.appliedMigrations = ['m2', 'm1']; assert.ok(checkDrift(exp(), o).findings.some((x) => /order/.test(x.message))); o.appliedMigrations = ['m1', 'm1', 'm2']; assert.ok(checkDrift(exp(), o).findings.some((x) => /duplicate/.test(x.message))); });
