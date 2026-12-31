// TEST FIXTURE ONLY (imported by the unit tests; NOT a command, prints nothing, has no main, writes nothing, is not in the documented usage).
// Builds one side of a SYNTHETIC input (placeholder hosts, repeated-character digests) so the tests can exercise the evaluator. It is never evidence of any
// environment and the doc deliberately gives no runnable recipe that turns it into a file.
import { createHash } from 'node:crypto';
import { FLAG_NAMES, ROW_IDS, Q4_ALLOWED_KEYS, rowDigest, evaluate as realEvaluate } from './test-env-equivalence.mjs';

// The unit-test evaluate: the same function with the per-call option that switches the placeholder guard off for THAT call only (there is no process-wide
// switch). Its reports say `syntheticAllowed: true` and can never carry the evidence verdict. The CLI never imports this module.
export const evaluate = (t, d, opts = {}) => realEvaluate(t, d, { ...opts, allowSynthetic: true });

// realistic(side): a deep copy whose KNOWN placeholder identity values (the `*.example.test` hosts, repeated-character sha / digests) are replaced by well-formed,
// high-entropy, non-reserved values; anything else (including deliberate tampering) is left as is. Q10 digests are re-bound only where they were bound before.
// Used ONLY to drive the CLI (synthetic guard on) from tests; it is not evidence either.
const sh = (x, n) => createHash('sha256').update(x).digest('hex').slice(0, n);
export function realistic(side) {
  if (side === null || typeof side !== 'object' || Array.isArray(side) || side.rows === null || typeof side.rows !== 'object') return side;
  const o = JSON.parse(JSON.stringify(side)); const e = String(o.environment).toLowerCase(); const r = o.rows;
  const bound = ROW_IDS.slice(0, 9).filter((k) => r[k] && r.Q10 && r.Q10.outputSha256 && rowDigest(side.rows[k]) === r.Q10.outputSha256[k]);
  const swap = (obj, key, test, val) => { if (obj && typeof obj[key] === 'string' && test(obj[key])) obj[key] = val; };
  swap(r.Q1, 'host', (v) => /\.example\.test$/.test(v), `${e}-env.kiorly.com`); swap(r.Q1, 'sha', (v) => /^a{40}$/.test(v), sh('sha', 40));
  swap(r.Q2, 'imageDigest', (v) => /^sha256:b{64}$/.test(v), `sha256:${sh('img', 64)}`);
  swap(r.Q3, 'codeSha256', (v) => /^A{43}=$/.test(v), `${Buffer.from(sh('code', 64), 'hex').toString('base64').slice(0, 43)}=`);
  if (r.Q8 && Array.isArray(r.Q8.cloudfrontOrigins)) r.Q8.cloudfrontOrigins = r.Q8.cloudfrontOrigins.map((h) => (/\.example\.test$/.test(h) ? `origin-${e}.kiorly.com` : h));
  swap(r.Q10, 'reviewer', (v) => v.startsWith('example'), 'indep-reviewer');
  if (r.Q10 && Array.isArray(r.Q10.builders)) r.Q10.builders = r.Q10.builders.map((b) => (typeof b === 'string' && b.startsWith('example') ? 'builder-a' : b));
  for (const k of bound) r.Q10.outputSha256[k] = rowDigest(r[k]);
  return o;
}
export function fixtureSide(environment, at = new Date()) {
  const H = (c) => c.repeat(64);
  const seed = Object.fromEntries(Q4_ALLOWED_KEYS.map((k) => [k, k === 'MODE' ? 'mock' : k === 'SEED_ALLOWED_OPERATIONS' ? 'seed,reset' : k === 'DEMO_SEED_ALLOWED' ? 'true' : 'test']));
  const rows = {
    Q1: { host: environment === 'TEST' ? 'test.example.test' : 'demo.example.test', sha: 'a'.repeat(40) },
    Q2: { imageDigest: `sha256:${H('b')}` },
    Q3: { handler: 'index.handler', codeSha256: `${'A'.repeat(43)}=`, runtime: 'nodejs22.x' },
    Q4: { seedVariables: seed, appRunnerKeys: ['APP_ONE', 'APP_TWO'] },
    Q5: { heads: ['20261201_example_a', '20261215_example_b'], pendingMigrations: 0 },
    Q6: { trustShape: { statementCount: 1, effect: 'allow', action: 'sts:AssumeRole', principalType: 'aws', principalCount: 1, wildcardPrincipal: false, conditionCount: 1, sessionNameConstrained: true, mfaRequired: false }, dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
    Q7: { flags: Object.fromEntries(FLAG_NAMES.map((k) => [k, true])), launchLockedUnchanged: true },
    Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['origin.example.test'] },
    Q9: { pilotHits: 0, mode: 'mock' },
    Q10: { reviewer: 'example-reviewer', builders: ['example-builder'], coordinatorDecision: 'RECORDED', outputSha256: {} },
  };
  for (const k of ROW_IDS) rows[k].capturedAt = at.toISOString();
  for (const k of ROW_IDS.slice(0, 9)) rows.Q10.outputSha256[k] = rowDigest(rows[k]); // sha256 of the canonical (sorted-key) JSON of the row, capturedAt included
  return { schemaVersion: 1, environment, rows };
}
