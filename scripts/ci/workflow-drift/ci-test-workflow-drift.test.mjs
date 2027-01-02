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
    } else if (/^      -(\s|$)/.test(line)) {
      // A bare `-` step line (nested mapping on the following lines) is a real step: keep it visible so an injected step fails guards.
      step = { title: line.replace(/^      -(\s+|$)/, '').trim(), lines: [line] };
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

// Q-1248 Lows follow-up (q1249 review): the split guard now pins the exact static step bodies (run lines, uses/with,
// step if/env), the job env blocks, the absence of continue-on-error or `|| true` anywhere, and the aggregate's
// if: always() + needs + steps. A run-body, env, continue-on-error or aggregate-if mutation now fails the drift test.
test('Q-1248 Lows: static step bodies and job env are pinned, continue-on-error is banned and the aggregate keeps if: always()', async () => {
  const { readFileSync } = await import('node:fs');
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const jobs = parseJobs(yml);
  assert.ok(!/continue-on-error/.test(yml), 'continue-on-error must not appear anywhere (quoted or not)');
  assert.ok(!/\|\|\s*true/.test(yml), 'no step may swallow failures with || true');
  const bodies = (job) => jobs[job].steps.map((x) => ({ title: x.title, lines: x.lines.map((l) => l.trim()) }));
  assert.deepEqual(bodies('static_tooling'), [
    {
      "title": "uses:actions/checkout",
      "lines": [
        "- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7"
      ]
    },
    {
      "title": "Setup Node.js dependencies",
      "lines": [
        "- name: Setup Node.js dependencies",
        "uses: ./.github/actions/setup-node-deps"
      ]
    },
    {
      "title": "Block tracked OpenAI API keys in repo",
      "lines": [
        "- name: Block tracked OpenAI API keys in repo",
        "run: bash scripts/check-no-openai-secrets-in-git.sh"
      ]
    },
    {
      "title": "db-backup Lambda pg_dump client is at least the highest server major (W435)",
      "lines": [
        "- name: db-backup Lambda pg_dump client is at least the highest server major (W435)",
        "run: node --test infra/lambda/db-backup/pg-client.test.mjs"
      ]
    },
    {
      "title": "Passport maintenance gate (scoped authorization, tests, ar/en/fr/es guidance per active action)",
      "lines": [
        "- name: Passport maintenance gate (scoped authorization, tests, ar/en/fr/es guidance per active action)",
        "run: |",
        "node tools/passport-qualify/check-actions.mjs",
        "node tools/passport-qualify/check-scope.mjs",
        "node tools/passport-qualify/guidance/build.mjs --check",
        "node --test \"tools/passport-qualify/test/*.test.mjs\""
      ]
    },
    {
      "title": "CI shard partition covers every integration test file exactly once",
      "lines": [
        "- name: CI shard partition covers every integration test file exactly once",
        "if: ${{ inputs.run_integration }}",
        "run: |",
        "node --test \"scripts/ci/*.test.mjs\"",
        "node scripts/ci/shard-tests.mjs --cwd apps/api --glob \"src/**/*.integration.test.ts\" --total 4 --verify"
      ]
    },
    {
      "title": "Vendored UI kit was not edited by hand",
      "lines": [
        "- name: Vendored UI kit was not edited by hand",
        "run: node apps/web/src/brand/cards/verify-kit.cjs"
      ]
    },
    {
      "title": "Unit tests (web)",
      "lines": [
        "- name: Unit tests (web)",
        "if: ${{ inputs.run_web_unit }}",
        "run: npm run test:unit -w web"
      ]
    },
    {
      "title": "Repo tooling tests (claims, mailbox, rollback, local CI, passport v2-v4, guides, ci-speed, infra lambdas and edge function)",
      "lines": [
        "- name: Repo tooling tests (claims, mailbox, rollback, local CI, passport v2-v4, guides, ci-speed, infra lambdas and edge function)",
        "if: ${{ inputs.run_api_unit }}",
        "run: |",
        "node --test \\",
        "scripts/claims-check.test.mjs scripts/mailbox-verify.test.mjs scripts/mailbox-notify.test.mjs scripts/mailbox-notify-guard.test.mjs scripts/mailbox-watch.test.mjs \\",
        "scripts/i18n-parity-report.test.mjs scripts/i18n-placeholder-ratchet.test.mjs scripts/prepush.test.mjs \\",
        "scripts/kimi-mailbox/kimi-mailbox.test.mjs \\",
        "scripts/release-rollback/rr.test.mjs scripts/release-rollback/rr-window.test.mjs \\",
        "scripts/failure-isolation/helpers.test.mjs \"scripts/separation/*.test.mjs\" \\",
        "scripts/local-ci/test/*.test.mjs \\",
        "\"tools/passport-qualify/v2/test/*.test.mjs\" \"tools/passport-qualify/v3/test/*.test.mjs\" \\",
        "\"tools/passport-qualify/v4/test/*.test.mjs\" \"tools/passport-qualify/v4/store/test/*.test.mjs\" \\",
        "tools/guides/clinic/validate.test.mjs tools/ci-speed/ci-cost-model.test.mjs \\",
        "infra/lambda/demo-seed/run.test.mjs infra/lambda/demo-seed/direct-site-issue.test.mjs infra/lambda/db-seed/run.test.mjs scripts/seed-invoke.test.mjs scripts/demo-direct-site-run.test.mjs \\",
        "infra/tofu/modules/aws/provider-site-edge/tests/edge-function.test.mjs"
      ]
    },
    {
      "title": "Infra unit tests",
      "lines": [
        "- name: Infra unit tests",
        "if: ${{ inputs.run_api_unit }}",
        "run: |",
        "npm ci --prefix infra --no-audit --no-fund",
        "npm run test:unit --prefix infra"
      ]
    }
  ], 'static_tooling step bodies changed');
  assert.deepEqual(bodies('static_unit'), [
    {
      "title": "uses:actions/checkout",
      "lines": [
        "- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7"
      ]
    },
    {
      "title": "Start Postgres",
      "lines": [
        "- name: Start Postgres",
        "uses: ./.github/actions/ci-postgres"
      ]
    },
    {
      "title": "Setup Node.js dependencies",
      "lines": [
        "- name: Setup Node.js dependencies",
        "uses: ./.github/actions/setup-node-deps"
      ]
    },
    {
      "title": "uses:./.github/actions/ci-test-db",
      "lines": [
        "- uses: ./.github/actions/ci-test-db",
        "with:",
        "demo: ${{ inputs.run_integration }}"
      ]
    },
    {
      "title": "Typecheck (api + web)",
      "lines": [
        "- name: Typecheck (api + web)",
        "# Keep both workspaces green before any deploy that can touch the API image.",
        "run: npm run typecheck"
      ]
    },
    {
      "title": "Unit tests (api)",
      "lines": [
        "- name: Unit tests (api)",
        "if: ${{ inputs.run_api_unit }}",
        "run: npm run test:unit -w api"
      ]
    },
    {
      "title": "Unit tests (field-visit package)",
      "lines": [
        "- name: Unit tests (field-visit package)",
        "if: ${{ inputs.run_api_unit }}",
        "run: npm run test -w @kiorly/field-visit"
      ]
    }
  ], 'static_unit step bodies changed');
  const jobEnv = (job) => {
    const ls = jobs[job].lines; const i = ls.indexOf('    env:'); assert.ok(i >= 0, `${job} env block missing`);
    const end = ls.findIndex((l, k) => k > i && /^    [a-z_-]+:/.test(l));
    return ls.slice(i + 1, end < 0 ? ls.length : end).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  };
  const expectedEnv = ["DATABASE_URL: postgresql://cms:cms@localhost:5432/cms?schema=public","JWT_SECRET: \"ci-only-not-production-min-32-characters\"","CI: \"true\"","NODE_ENV: test","ENV_TAG: test","PDPC_EGYPT_LAUNCH_GATE_BYPASS: \"1\"","ALLOW_DEMO_SEED: \"true\"","SEED_PILOT_TENANTS: \"true\""];
  assert.deepEqual(jobEnv('static_tooling'), expectedEnv, 'static_tooling env changed');
  assert.deepEqual(jobEnv('static_unit'), expectedEnv, 'static_unit env changed');
  const agg = jobs.ci_test.lines;
  assert.ok(agg.includes('    if: always()'), 'aggregate ci_test must keep if: always()');
  assert.ok(agg.includes('    needs: [static_tooling, static_unit, integration, money, e2e]'), 'aggregate ci_test needs changed');
  assert.deepEqual(jobs.ci_test.steps.map((s) => s.title), ["uses:actions/checkout","aggregate logic self-test","every mandatory job succeeded (skips only where the suite was disabled by input)"], 'aggregate steps changed');
});

// Q-1248 Lows round 2 (q1247l48l review): pin the aggregate ci_test step bodies so `if: false` on the verdict step or a
// `; true` suffix on its run cannot turn the aggregate green, and ban job/step defaults: and shell: keys anywhere.
test('Q-1248 Lows round 2: aggregate ci_test step bodies are pinned and defaults/shell keys are banned', async () => {
  const { readFileSync } = await import('node:fs');
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const jobs = parseJobs(yml);
  assert.ok(!/\bdefaults\s*:/.test(yml), 'no defaults block may appear anywhere (e.g. defaults.run.shell without -e)');
  assert.ok(!/^\s*["']?shell["']?\s*:/m.test(yml), 'no shell: key may appear anywhere (e.g. a job-level shell without -e)');
  const bodies = (job) => jobs[job].steps.map((x) => ({ title: x.title, lines: x.lines.map((l) => l.trim()) }));
  assert.deepEqual(bodies('ci_test'), [
    {
      "title": "uses:actions/checkout",
      "lines": [
        "- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7",
        "with:",
        "sparse-checkout: scripts/ci",
        "sparse-checkout-cone-mode: false"
      ]
    },
    {
      "title": "aggregate logic self-test",
      "lines": [
        "- name: aggregate logic self-test",
        "run: node --test \"scripts/ci/ci-test-aggregate.test.mjs\""
      ]
    },
    {
      "title": "every mandatory job succeeded (skips only where the suite was disabled by input)",
      "lines": [
        "- name: every mandatory job succeeded (skips only where the suite was disabled by input)",
        "run: node scripts/ci/ci-test-aggregate.mjs"
      ]
    }
  ], 'aggregate ci_test step bodies changed');
  assert.ok(jobs.ci_test.lines.includes('    if: always()'), 'aggregate ci_test must keep if: always()');
});

// Q-1248 Lows round 3 (q1248l2 review): pin the aggregate ci_test job header (name, if, needs, runs-on, timeout, env)
// and every job env block; ban workflow-level env, NODE_OPTIONS, BASH_ENV and bare-dash step lines; catch quoted
// flow-style defaults/shell keys. parseJobs now treats a bare `-` step line as a step so an injected one is visible.
test('Q-1248 Lows round 3: ci_test job header and all job env blocks pinned; workflow env, bare-dash steps and flow-style defaults banned', async () => {
  const { readFileSync } = await import('node:fs');
  const yml = readFileSync(new URL('../../../.github/workflows/ci-test-reusable.yml', import.meta.url), 'utf8');
  const jobs = parseJobs(yml);
  assert.ok(!/^env:/m.test(yml), 'workflow-level env must not appear (it injects into every job)');
  assert.ok(!/NODE_OPTIONS/.test(yml), 'NODE_OPTIONS must not appear in the workflow');
  assert.ok(!/BASH_ENV/.test(yml), 'BASH_ENV must not appear in the workflow');
  assert.ok(!/^      -\s*$/m.test(yml), 'bare `-` step lines are banned (invisible step injection)');
  // Quoted/flow-style keys, e.g. `"defaults": {run: {shell: "bash {0}"}}`, must be caught too.
  assert.ok(!/["']?defaults["']?\s*:/.test(yml), 'no defaults key may appear (quoted or flow-style)');
  assert.ok(!/["']?shell["']?\s*:/.test(yml), 'no shell key may appear (quoted or flow-style)');
  const header = (job) => {
    const ls = jobs[job].lines;
    const end = ls.findIndex((l) => l.trim() === 'steps:');
    return ls.slice(0, end < 0 ? ls.length : end).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  };
  assert.deepEqual(header('ci_test'), [
    "name: CI test",
    "if: always()",
    "needs: [static_tooling, static_unit, integration, money, e2e]",
    "runs-on: ubuntu-24.04",
    "timeout-minutes: 3",
    "env:",
    "NEEDS: ${{ toJSON(needs) }}",
    "RUN_STATIC: ${{ inputs.run_static }}",
    "RUN_INTEGRATION: ${{ inputs.run_integration }}",
    "RUN_E2E: ${{ inputs.run_e2e }}"
  ], 'aggregate ci_test job header changed (name/if/needs/runs-on/timeout/env/container)');
  const jobEnv = (job) => {
    const ls = jobs[job].lines; const i = ls.indexOf('    env:'); assert.ok(i >= 0, `${job} env block missing`);
    const end = ls.findIndex((l, k) => k > i && /^    [a-z_-]+:/.test(l));
    return ls.slice(i + 1, end < 0 ? ls.length : end).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  };
  const expectedEnv = ["DATABASE_URL: postgresql://cms:cms@localhost:5432/cms?schema=public","JWT_SECRET: \"ci-only-not-production-min-32-characters\"","CI: \"true\"","NODE_ENV: test","ENV_TAG: test","PDPC_EGYPT_LAUNCH_GATE_BYPASS: \"1\"","ALLOW_DEMO_SEED: \"true\"","SEED_PILOT_TENANTS: \"true\""];
  for (const job of ['static_tooling', 'static_unit', 'integration', 'money', 'e2e']) assert.deepEqual(jobEnv(job), expectedEnv, `${job} env changed`);
  assert.deepEqual(jobEnv('ci_test'), ["NEEDS: ${{ toJSON(needs) }}","RUN_STATIC: ${{ inputs.run_static }}","RUN_INTEGRATION: ${{ inputs.run_integration }}","RUN_E2E: ${{ inputs.run_e2e }}"], 'ci_test env changed');
  assert.ok(jobs.ci_test.lines.includes('    if: always()'), 'aggregate ci_test must keep if: always()');
});
