// Builds a synthetic manifest in which every gate is a current PASS, so tests can break exactly one property at a time.
// Synthetic values only: this is NOT evidence about any real candidate.
import { MANDATORY } from '../launch-eval.mjs';
export const NOW = '2026-12-20T12:00:00Z';
const sha = (c) => c.repeat(40);
export const REPOS = ['kiorly-clinic', 'kiorly-marketplace', 'kiorly-provider-services'];
const fp = (c) => `sha256:${c.repeat(64)}`;

export function goodManifest() {
  const fingerprints = { contracts: fp('a'), flags: fp('b'), config: fp('c'), migrations: fp('d'), infrastructure: fp('e') };
  return {
    schemaVersion: '1.0.0',
    directive: { id: 'V20-TEST', sha256: 'f'.repeat(64) },
    generatedAtUtc: NOW,
    candidate: {
      id: 'candidate-synthetic-1', environment: 'aws-test',
      repos: Object.fromEntries(REPOS.map((r, i) => [r, { branch: 'main', sha: sha('0123456789abcdef'[i]), artifactDigest: null }])),
      fingerprints,
    },
    evaluationPolicy: { maxEvidenceAgeHours: 72, mandatoryGates: [...MANDATORY] },
    founderApproval: { approved: false },
    gates: MANDATORY.map((id) => ({
      id, title: `gate ${id}`, owner: 'agent-owner', applicableRepos: ['kiorly-clinic', 'kiorly-marketplace'],
      environment: 'aws-test', allowedEnvironments: ['aws-test'],
      command: `npm run gate:${id.toLowerCase()}`, expected: 'exit 0, 0 failed, 0 skipped', actual: 'exit 0, 0 failed, 0 skipped',
      status: 'PASS', utcTime: NOW, dependsOn: ['contracts', 'config'], requiredEvidenceKinds: ['REAL_TEST'], reviewerRequired: true,
      evidence: {
        kind: 'REAL_TEST', shaSet: { 'kiorly-clinic': sha('0'), 'kiorly-marketplace': sha('1') },
        fingerprints: { contracts: fingerprints.contracts, config: fingerprints.config },
        environment: 'aws-test', executedAtUtc: '2026-12-20T10:00:00Z', validUntilUtc: '2026-12-22T10:00:00Z',
        artifactLink: 'https://example.invalid/run/1', skipped: 0, mockOnly: false,
      },
      blocker: null, retest: `npm run gate:${id.toLowerCase()}`, reviewer: 'independent-reviewer',
    })),
  };
}
export const gate = (m, id) => m.gates.find((g) => g.id === id);
