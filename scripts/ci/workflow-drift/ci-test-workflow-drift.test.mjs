// Drift guards between .github/workflows/ci-test-reusable.yml and scripts/ci/ci-test-aggregate.mjs.
// They read the workflow file, so they must run where the full tree is checked out. They live in a subfolder on purpose:
// the sparse-checkout jobs (`ci_test`, `ci-required`) run only the flat glob scripts/ci/*.test.mjs and have no .github/ on disk.
// Wired in ci-test.yml, job `changes` (full checkout, runs on every PR including docs-only).
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('workflow needs list is exactly the JOBS keys (drift between ci-test-reusable.yml and the aggregate fails)', async () => {
  const { readFileSync } = await import('node:fs');
  const { JOBS } = await import('../ci-test-aggregate.mjs');
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const m = /^  ci_test:[\s\S]*?^    needs: \[([^\]]*)\]/m.exec(yml);
  assert.ok(m, 'ci_test needs list not found');
  const needs = m[1].split(',').map((x) => x.trim()).filter(Boolean).sort();
  assert.deepEqual(needs, Object.keys(JOBS).sort());
});

test('integration matrix legs equal the --total used by the shard commands (a dropped leg would leave files unrun)', async () => {
  const { readFileSync } = await import('node:fs');
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const legs = /shard: \[([^\]]*)\]/.exec(yml)?.[1].split(',').map((x) => Number(x.trim()));
  assert.ok(legs?.length, 'matrix shard list not found');
  const totals = [...yml.matchAll(/--total (\d+)/g)].map((x) => Number(x[1]));
  assert.ok(totals.length >= 2);
  for (const t of totals) assert.deepEqual(legs, Array.from({ length: t }, (_, i) => i + 1));
});

// Q-1248 (static job split, proposal 1 of CI_SPEED_MEASUREMENT_2027-01-01). The guard is red before the split:
// it names the two new jobs and the exact per-step placement, then simulates the aggregate chain.
const PRELUDE_TOOLING = ['uses:actions/checkout', 'Setup Node.js dependencies'];
const PRELUDE_UNIT = ['uses:actions/checkout', 'Start Postgres', 'Setup Node.js dependencies'];
// Every substantive step that used to be in the single `static` job, split across the two jobs. Nothing dropped, nothing duplicated.
const SPLIT = {
  static_tooling: [
    'Block tracked OpenAI API keys in repo',
    'db-backup Lambda pg_dump client is at least the highest server major (W435)',
    'Passport maintenance gate (scoped authorization, tests, ar/en/fr/es guidance per active action)',
    'CI shard partition covers every integration test file exactly once',
    'Vendored UI kit was not edited by hand',
    'Unit tests (web)',
    'Repo tooling tests (claims, mailbox, rollback, local CI, passport v2-v4, guides, ci-speed, infra lambdas and edge function)',
    'Infra unit tests',
  ],
  static_unit: [
    'uses:./.github/actions/ci-test-db',
    'Typecheck (api + web)',
    'Unit tests (api)',
    'Unit tests (field-visit package)',
  ],
};
const BASE_STATIC_STEPS = [...SPLIT.static_tooling, ...SPLIT.static_unit];
const STEP_CONDITIONS = {
  'CI shard partition covers every integration test file exactly once': 'if: ${{ inputs.run_integration }}',
  'Unit tests (web)': 'if: ${{ inputs.run_web_unit }}',
  'Unit tests (api)': 'if: ${{ inputs.run_api_unit }}',
  'Unit tests (field-visit package)': 'if: ${{ inputs.run_api_unit }}',
  'Repo tooling tests (claims, mailbox, rollback, local CI, passport v2-v4, guides, ci-speed, infra lambdas and edge function)': 'if: ${{ inputs.run_api_unit }}',
  'Infra unit tests': 'if: ${{ inputs.run_api_unit }}',
};

/** Minimal line parser for the reusable workflow: job key -> steps with title, raw lines (sufficient for drift guards). */
function parseJobs(yml) {
  const jobs = {};
  let current = null;
  let step = null;
  for (const line of yml.split('\n')) {
    const jm = /^  ([a-z_][a-z0-9_-]*):$/.exec(line);
    if (jm) { current = jm[1]; jobs[current] = { lines: [], steps: [] }; step = null; continue; }
    if (!current) continue;
    jobs[current].lines.push(line);
    if (/^      - name: /.test(line)) {
      step = { title: line.replace(/^      - name: /, '').trim(), lines: [line] };
      jobs[current].steps.push(step);
    } else if (/^      - uses: /.test(line)) {
      const uses = line.replace(/^      - uses: /, '').replace(/#.*$/, '').trim().split('@')[0];
      step = { title: `uses:${uses}`, uses, lines: [line] };
      jobs[current].steps.push(step);
    } else if (/^      - /.test(line)) {
      step = { title: line.replace(/^      - /, '').trim(), lines: [line] };
      jobs[current].steps.push(step);
    } else if (step && /^        /.test(line)) {
      step.lines.push(line);
    }
  }
  return jobs;
}

test('Q-1248: the static job is split into static_tooling + static_unit; every base static step runs exactly once, with its input condition kept', async () => {
  const { readFileSync } = await import('node:fs');
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const jobs = parseJobs(yml);
  assert.equal(jobs.static, undefined, 'the single static job must be replaced by the two split jobs');
  assert.ok(jobs.static_tooling, 'static_tooling job missing');
  assert.ok(jobs.static_unit, 'static_unit job missing');
  const titles = (job) => jobs[job].steps.map((s) => s.title);
  assert.deepEqual(titles('static_tooling'), [...PRELUDE_TOOLING, ...SPLIT.static_tooling]);
  assert.deepEqual(titles('static_unit'), [...PRELUDE_UNIT, ...SPLIT.static_unit]);
  // Every substantive step appears exactly once across the two jobs; preludes are the only repeated steps (one checkout/setup per job).
  const substantive = [...SPLIT.static_tooling, ...SPLIT.static_unit];
  for (const t of BASE_STATIC_STEPS) assert.equal(substantive.filter((x) => x === t).length, 1, `step duplicated or dropped: ${t}`);
  assert.deepEqual([...titles('static_tooling'), ...titles('static_unit')].filter((t) => BASE_STATIC_STEPS.includes(t)).sort(), [...BASE_STATIC_STEPS].sort());
  const all = [...titles('static_tooling'), ...titles('static_unit')];
  for (const t of all) assert.ok(BASE_STATIC_STEPS.includes(t) || PRELUDE_TOOLING.includes(t) || PRELUDE_UNIT.includes(t) || t === 'Start Postgres', `unknown static step added: ${t}`);
  // Input conditions and the DB action input are preserved exactly (a lost condition would change gate semantics).
  for (const [title, cond] of Object.entries(STEP_CONDITIONS)) {
    const inTooling = jobs.static_tooling.steps.filter((s) => s.title === title);
    const inUnit = jobs.static_unit.steps.filter((s) => s.title === title);
    assert.equal(inTooling.length + inUnit.length, 1, `gated step must exist exactly once: ${title}`);
    const st = inTooling[0] ?? inUnit[0];
    assert.ok(st.lines.some((l) => l.trim() === cond), `condition lost for ${title}: expected ${cond}`);
  }
  const dbStep = jobs.static_unit.steps.find((s) => s.title === 'uses:./.github/actions/ci-test-db');
  assert.ok(dbStep, 'ci-test-db action missing from static_unit');
  assert.ok(dbStep.lines.some((l) => l.trim() === 'demo: ${{ inputs.run_integration }}'), 'ci-test-db demo input lost');
  // Both static jobs keep the same runner, timeout and job-level input gate, so docs-only callers skip both.
  for (const job of ['static_tooling', 'static_unit']) {
    const text = jobs[job].lines.join('\n');
    assert.match(text, /^    if: \$\{\{ inputs\.run_static \}\}$/m, `${job} job-level if lost`);
    assert.match(text, /^    runs-on: ubuntu-24\.04$/m, `${job} runner changed`);
    assert.match(text, /^    timeout-minutes: 30$/m, `${job} timeout changed`);
  }
});

test('Q-1248: ci-required still fails when either static part fails or is wrongly skipped (aggregate chain simulated)', async () => {
  const { readFileSync } = await import('node:fs');
  const { JOBS, verdict: ciTestVerdict } = await import('../ci-test-aggregate.mjs');
  const { verdict: ciRequiredVerdict } = await import('../ci-required-aggregate.mjs');
  // Exactly two static jobs, both gated by run_static.
  assert.deepEqual(Object.entries(JOBS).filter(([, flag]) => flag === 'run_static').map(([job]) => job).sort(), ['static_tooling', 'static_unit']);
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const jobs = parseJobs(yml);
  // The aggregate keeps its historical name (required check `CI test / CI test`) and lists both static jobs in needs.
  assert.ok(jobs.ci_test.lines.some((l) => l.trim() === 'name: CI test'), 'aggregate job name changed (required check `CI test / CI test` would move)');
  const needsMatch = /^    needs: \[([^\]]*)\]/m.exec(jobs.ci_test.lines.join('\n'));
  assert.ok(needsMatch, 'ci_test needs list not found');
  const needs = needsMatch[1].split(',').map((x) => x.trim()).filter(Boolean).sort();
  assert.deepEqual(needs, Object.keys(JOBS).sort());
  assert.ok(needs.includes('static_tooling') && needs.includes('static_unit'));
  // The outer aggregate in ci-test.yml is unchanged: required check `ci-required` needs changes + ci_test and calls the reusable workflow.
  const outer = readFileSync(new URL('../../../.github/workflows/ci-test.yml', import.meta.url), 'utf8');
  const outerJobs = parseJobs(outer);
  assert.ok(outerJobs['ci-required'], 'ci-required job missing');
  assert.ok(outerJobs['ci-required'].lines.some((l) => l.trim() === 'name: ci-required'), 'ci-required check name changed');
  assert.match(outerJobs['ci-required'].lines.join('\n'), /^    needs: \[changes, ci_test\]$/m, 'ci-required needs changed');
  const allSuccess = Object.fromEntries(Object.keys(JOBS).map((j) => [j, 'success']));
  const flagsOn = { run_static: 'true', run_integration: 'true', run_e2e: 'true' };
  const ciRequired = (ciTestResult, codeOutput = 'true') => ciRequiredVerdict({ changesResult: 'success', codeOutput, needs: { ci_test: ciTestResult } });
  // Control: all parts success -> both aggregates pass.
  assert.equal(ciTestVerdict({ results: allSuccess, flags: flagsOn }).ok, true);
  assert.equal(ciRequired('success').ok, true);
  for (const part of ['static_tooling', 'static_unit']) {
    for (const bad of ['failure', 'cancelled']) {
      const v = ciTestVerdict({ results: { ...allSuccess, [part]: bad }, flags: flagsOn });
      assert.equal(v.ok, false, `${part} ${bad} must fail CI test`);
      assert.equal(ciRequired(v.ok ? 'success' : 'failure').ok, false, `${part} ${bad} must fail ci-required`);
    }
    // Wrongly skipped: run_static is true (or empty/missing) while one static part skipped.
    for (const fs of [flagsOn, { ...flagsOn, run_static: '' }]) {
      const v = ciTestVerdict({ results: { ...allSuccess, [part]: 'skipped' }, flags: fs });
      assert.equal(v.ok, false, `${part} wrongly skipped must fail CI test`);
      assert.equal(ciRequired(v.ok ? 'success' : 'failure').ok, false, `${part} wrongly skipped must fail ci-required`);
    }
  }
  // Docs-only caller: run_static false -> both static parts skipped is accepted, and the outer aggregate accepts the docs-only skip.
  const vDocs = ciTestVerdict({ results: { ...allSuccess, static_tooling: 'skipped', static_unit: 'skipped', integration: 'skipped', money: 'skipped', e2e: 'skipped' }, flags: { run_static: 'false', run_integration: 'false', run_e2e: 'false' } });
  assert.equal(vDocs.ok, true, 'both static jobs skipped with run_static=false must be accepted');
  assert.equal(ciRequired('skipped', 'false').ok, true, 'ci-required must accept skipped ci_test only for a docs-only changes job');
});
