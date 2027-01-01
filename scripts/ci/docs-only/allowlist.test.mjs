// W401 self-test of the docs-only change detection. Fails when a code path is classified as docs (red-first: see
// _docs/ci-speed/W401_DOCS_ONLY_CHANGE_DETECTION_2026-12-26.md for the mutations that turn it red).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALWAYS_CODE_RE, DOCS_ONLY_RE, DOCS_ONLY_REGEX, classify } from './allowlist.mjs';
import { SECRET_PATTERNS, secretHits } from './secret-scan.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const tracked = () => execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n').filter((f) => f && existsSync(join(root, f)));
const isDoc = (p) => !classify([p]).code;

const DOCS = [
  '_docs/LLM_HANDOFF.md',
  '_docs/agent-mailbox/20261226T0000Z-claude-w401-to-all-FYI.md',
  '_docs/agent-knowledge/w401.md',
  '_docs/agent-onboarding/10-CURRENT-EXECUTION-STATE.md',
  '_docs/agent-onboarding/evidence/BK-02-kuxf-verification.md',
  '_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md',
  '_docs/runbooks/DISK_HYGIENE_FOR_AGENTS.md',
  '_docs/kuxf/EXECUTION_TRACKER.md',
  '_docs/experience/EXPERIENCE_COORDINATION_REGISTER.md',
  '_docs/ci-speed/CI_PRESSURE_BASELINE_2026-12-26.md',
  '_docs/ci-speed/CI_PRESSURE_BASELINE_2026-12-26.evidence.json',
];

// Every one of these is read by a test, a script, a generator or a gate, or is code: all must run the full suite.
const CODE = [
  'apps/api/src/x.ts', 'apps/web/src/locales/en.json', 'package.json', 'package-lock.json', 'scripts/export-flag-inventory.ts',
  'launch-gates/gate-probes.json', 'tools/passport-qualify/check-actions.mjs', 'infra/tofu/x.tf', 'Dockerfile',
  '.github/workflows/ci-test.yml', '.github/actions/setup-node-deps/action.yml', 'scripts/ci/docs-only/allowlist.mjs', 'scripts/ci/ci-required-aggregate.mjs',
  'README.md', 'AGENTS.md', 'Docs/FEATURE_FLAGS.md', 'Docs/adr/ADR-211-independent-migration-hub.md', 'Docs/guides/clinic/guides/x.md',
  // _docs files that tests read (found by grepping tests; each one is a real reader)
  '_docs/flags/FLAG_INVENTORY.json', '_docs/flags/FLAG_INVENTORY.md', '_docs/flags/LAUNCH_LOCKED_PRODUCT_BASELINE.json', // ff-new-flag-default-enabled.node.test.ts
  '_docs/kiorly-passport-scale/ps-08/actions.json', '_docs/kiorly-passport-scale/MANIFEST.json', // passport gate (static job) and check-actions tests
  '_docs/launch-gates/v20-1-evidence-ledger.json', '_docs/launch-gates/G01_G19_SATISFACTION_TRACKER.md', // launch-gates/tests/derive.test.mjs
  '_docs/enterprise-launch-v4/CLOSURE_REGISTER.json', '_docs/enterprise-launch-v2/FLAG_EFFECTIVE_STATE.json',
  '_docs/field-programme/templates/interview.md', // g01-field-programme.node.test.ts
  '_docs/kiorly-provider-websites/x.md', '_docs/business-growth/x.md', '_docs/onboarding/x.md', '_docs/patient-first/x.md', '_docs/kiorly-global-mobile-brand/x.md', // certification-claims-lint.node.test.ts
  '_docs/ci-speed/ci-budgets-2026-12-23.json', '_docs/ci-speed/x.json', '_docs/ci-speed/x.evidence.json.bak', '_docs/ci-speed/nested/x.evidence.json',
  '_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md', '_docs/ops/ALERT_POLICY.md', '_docs/registry/service-url-registry.yaml', '_docs/i18n-fr-es/critical-keys.json',
  '_docs/release-rollback/TEST_REHEARSAL_PLAN_A-H.md', '_docs/document-capture/FITNESS_RULE.md', '_docs/test-flow/quick-setup-arabic-review.md',
  '_docs/agent-knowledge/w401.json', '_docs/agent-knowledge/w401.ts', '_docs/agent-onboarding/run.sh', '_docs/kuxf/x.json', '_docs/LLM_HANDOFF.md.bak',
  '_docs/LLM_HANDOFF.md-e', '_docs/agent-mailbox-evil/x.md', '_docs/Agent-Knowledge/x.md', 'x/_docs/agent-knowledge/w401.md', '_docs/other-new-folder/x.md', 'src/_docs/x.md',
];

test('docs paths are classified docs-only', () => { for (const p of DOCS) assert.equal(isDoc(p), true, p); });
test('code, generated inputs and docs that tests read are NEVER classified docs-only', () => { for (const p of CODE) assert.equal(isDoc(p), false, p); });
test('a single code file among docs makes the whole PR code', () => {
  assert.equal(classify([...DOCS, 'apps/api/src/x.ts']).code, true);
  assert.deepEqual(classify([...DOCS, 'apps/api/src/x.ts']).nonDocs, ['apps/api/src/x.ts']);
});
test('fail-safe: empty diff is code; everything under .github/ and scripts/ci/ is code even if the regex were widened', () => {
  assert.equal(classify([]).code, true);
  assert.ok(ALWAYS_CODE_RE.test('.github/workflows/x.yml') && ALWAYS_CODE_RE.test('scripts/ci/x.mjs'));
  assert.ok(!DOCS_ONLY_RE.test('.github/workflows/ci-test.yml') && !DOCS_ONLY_RE.test('scripts/ci/docs-only/allowlist.mjs'));
});

test('the workflow carries exactly this regex (no drift between the script and ci-test.yml)', () => {
  const wf = read('.github/workflows/ci-test.yml');
  const m = wf.match(/docs-regex:\s*'([^']+)'/);
  assert.ok(m, 'docs-regex not found in ci-test.yml');
  assert.equal(m[1], DOCS_ONLY_REGEX);
});

// Dynamic guard: no code file may reference (read) a path the allowlist treats as docs-only. Comment lines are ignored (they only point at docs).
// A reference that is only text (runtime tooling, prompt text, per-test tmp fixtures) must be listed here with its reason; a stale entry fails.
const REVIEWED_TEXT_ONLY = {
  '_docs/LLM_HANDOFF.md': 'claims-check and kimi-mailbox runtime tooling and tmp-dir fixtures; no unit/integration test reads the real file (existing allowlist entry)',
  '_docs/agent-mailbox': 'mailbox scripts run at runtime; their tests build fixtures in a tmp dir (existing allowlist entry)',
  '_docs/kuxf/EXECUTION_TRACKER.md': 'prompt text in scripts/kimi-mailbox/lib.mjs telling the agent not to edit it',
  '_docs/agent-onboarding': 'sparse-checkout argument and prompt text in the kimi-mailbox runner, no test reads the files',
  '_docs/agent-onboarding/00-START-HERE.md': 'prompt text in scripts/kimi-mailbox/lib.mjs',
  '_docs/agent-onboarding/kimi-founder-visibility.md': 'text only in scripts/kimi-mailbox (see above)',
  '_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md': 'R1 verifier-input path NAME in scripts/separation/ah-c2-registration-chain.mjs INPUT_EXACT: compared by path only, never read (the chain reads only the manifest and its evidence records from git); a change to it refuses registration (R1_INPUT_PATH_CHANGED). Its test names it as a tmp-dir fixture path',
  '_docs/architecture-hardening': 'informational governance-prefix label list and path-name fixtures in scripts/separation/c14-direct-push-classifier(.test).mjs; compared as path text against commit file names, never read from disk',
  '_docs/runbooks': 'informational governance-prefix label and a path-name fixture in scripts/separation/c14-direct-push-classifier(.test).mjs; compared as path text, never read from disk',
  '_docs/agent-knowledge/x.md': 'literal analyzer input in scripts/ci/semantic-change-analyzer.test.mjs (marketplace docs policy does not trust a _docs path); never read from disk',
};
const isComment = (l) => /^\s*(\/\/|\/\*|\*|#|<!--)/.test(l);
function codeReferences() {
  const refs = new Map(); // path -> first file
  for (const f of tracked()) {
    if (f.startsWith('_docs/') || /\.md$/.test(f) || /(^|\/)package-lock\.json$/.test(f) || /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|tgz|gz|svg|pem|bin|lock|map)$/i.test(f)) continue;
    if (f.startsWith('scripts/ci/docs-only/allowlist') || f === '.github/workflows/ci-test.yml') continue; // the allowlist itself
    let src; try { src = read(f); } catch { continue; }
    if (!src.includes('_docs')) continue;
    for (const line of src.split('\n')) {
      if (!line.includes('_docs') || isComment(line)) continue;
      for (const m of line.matchAll(/_docs\/[A-Za-z0-9_.\-/]+/g)) refs.set(m[0].replace(/[./-]+$/, ''), refs.get(m[0]) ?? f);
      for (const m of line.matchAll(/['"]_docs['"]\s*,\s*['"]([A-Za-z0-9_.\-/]+)['"](?:\s*,\s*['"]([A-Za-z0-9_.\-]+)['"])?/g)) refs.set(['_docs', m[1], m[2]].filter(Boolean).join('/'), f);
    }
  }
  return refs;
}
const refHitsAllowlist = (p) => isDoc(p) || (!/\.[A-Za-z0-9]+$/.test(p) && (isDoc(`${p}/x.md`) || isDoc(`${p}/x.evidence.json`)));

test('no code file references a path that the docs-only allowlist classifies as docs (except reviewed text-only references)', () => {
  const refs = codeReferences();
  assert.ok(refs.size > 20, `reference scan looks broken: only ${refs.size} refs`);
  const reviewed = (p) => Object.keys(REVIEWED_TEXT_ONLY).some((k) => p === k || p.startsWith(`${k}/`));
  const bad = [...refs].filter(([p]) => refHitsAllowlist(p) && !reviewed(p)).map(([p, f]) => `${p} (referenced from ${f})`);
  assert.deepEqual(bad, []);
  const stale = Object.keys(REVIEWED_TEXT_ONLY).filter((k) => ![...refs.keys()].some((p) => p === k || p.startsWith(`${k}/`)));
  assert.deepEqual(stale, [], 'REVIEWED_TEXT_ONLY entries no longer referenced: remove them');
});

test('the allowlist never overlaps the folders scanned by the certification-claims lint', () => {
  const src = read('apps/api/src/common/certification-claims-lint.node.test.ts');
  const scope = [...src.matchAll(/"(_docs\/[A-Za-z0-9_\-/]+)"/g)].map((m) => m[1]);
  assert.ok(scope.length >= 5, 'SCOPE not found in the certification claims lint');
  for (const s of scope) assert.equal(refHitsAllowlist(s), false, s);
});

test('every real tracked _docs file that the allowlist would skip is markdown or an evidence file (sanity on the real tree)', () => {
  const skipped = tracked().filter((f) => f.startsWith('_docs/') && isDoc(f));
  assert.ok(skipped.length > 50, `only ${skipped.length} real files classified docs`);
  const odd = skipped.filter((f) => !/\.md$/.test(f) && !/\.evidence\.json$/.test(f) && f !== '_docs/LLM_HANDOFF.md-e');
  assert.deepEqual(odd, []);
});

test('the always-on secret scan keeps pattern parity with the unit-test floor (repo-hygiene-ratchets)', () => {
  const src = read('apps/api/src/common/repo-hygiene-ratchets.node.test.ts');
  for (const [label, re] of SECRET_PATTERNS) if (!label.startsWith('npm')) assert.ok(src.includes(String(re)), `${label} pattern missing from repo-hygiene-ratchets`);
  const fake = ['gh', 'p_', 'a'.repeat(36)].join('');
  assert.deepEqual(secretHits('x', `token=${fake}`), ['x: GitHub token']);
  assert.deepEqual(secretHits('x', 'AKIAIOSFODNN7EXAMPLE'), []);
});
