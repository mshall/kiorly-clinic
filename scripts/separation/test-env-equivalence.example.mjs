#!/usr/bin/env node
// Prints ONE side of a SYNTHETIC, valid input pair for test-env-equivalence.mjs to stdout (nothing is written, no network, no AWS):
//   node scripts/separation/test-env-equivalence.example.mjs TEST > test.json
//   node scripts/separation/test-env-equivalence.example.mjs DEMO > demo.json
//   node scripts/separation/test-env-equivalence.mjs --test test.json --demo demo.json
// The pair is EQUIVALENT within 24 h of generation. It documents the input shape (all 168 inventory flags, all six Q4 keys, `capturedAt` on every
// row, Q10 `outputSha256` bound to the same side's Q1..Q9 rows including `capturedAt`); it is a template, never evidence of any environment.
import { FLAG_NAMES, ROW_IDS, Q4_ALLOWED_KEYS, rowDigest } from './test-env-equivalence.mjs';

export function exampleSide(environment, at = new Date()) {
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
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const env = process.argv[2];
  if (env !== 'TEST' && env !== 'DEMO') { console.error('usage: test-env-equivalence.example.mjs TEST|DEMO'); process.exitCode = 2; } else console.log(JSON.stringify(exampleSide(env), null, 2));
}
