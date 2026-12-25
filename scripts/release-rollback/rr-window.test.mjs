// Tests for the G13 rehearsal plan, executor and window helpers (W263). FIXTURE_TESTED only, no network, no AWS. Run: node --test scripts/release-rollback/rr-window.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMatrix } from './rr-lib.mjs';
import { buildPlan, ENV_VARS } from './window-plan.mjs';
import { allSteps, checkPlan, DOC_PATH, render } from './rr-plan.mjs';
import { gate, main, missingVars } from './rr-window.mjs';
import { parseHostState, verifyHostState } from './window/verify.mjs';
import { allowedUrl, summarize } from './window/probe.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const matrix = loadMatrix(); const plan = buildPlan(matrix);
const quiet = async (f) => { const w = process.stdout.write.bind(process.stdout); let buf = ''; process.stdout.write = (t) => { buf += t; return true; }; try { const code = await f(); return { code, out: buf }; } finally { process.stdout.write = w; } };

test('the plan is valid, covers all eight cases and the four W185 extras, and the committed document is in step', () => {
  assert.deepEqual(checkPlan(plan, matrix), []);
  assert.deepEqual(plan.cases.map((c) => c.id).sort(), ['A', 'A-x1', 'B', 'B-x1', 'C', 'D', 'E', 'E-x1', 'F', 'G', 'H', 'H-x1']);
  assert.equal(readFileSync(DOC_PATH, 'utf8'), render(plan, matrix), 'run: node scripts/release-rollback/rr-plan.mjs --write');
});
test('every release step of the matrix has a dispatch, every case a rollback block, a local status and a TEST-only statement', () => {
  for (const c of plan.cases) {
    const m = [...matrix.cases, ...matrix.extras].find((x) => x.id === c.id);
    assert.equal(c.steps.filter((s) => /\.s\d+-dispatch$/.test(s.id)).length, m.steps.length, c.id);
    assert.ok(c.rollback.some((s) => /^.+\.rb-/.test(s.id) && s.mutating), `${c.id} rollback re-releases`);
    assert.ok(c.local.onlyOnTest && c.local.via, c.id);
    assert.ok(c.steps.every((s) => s.evidence), c.id);
  }
  const g = plan.cases.find((c) => c.id === 'G'); assert.equal(g.local.status, 'PARTIAL'); assert.match(g.local.via, /EMULATION case G\+H/);
  for (const id of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) assert.ok(plan.cases.find((c) => c.id === id).expectedEvidence.length >= 3);
});
test('the Marketplace-stopped cases hold and ALWAYS unhold, and run last', () => {
  assert.deepEqual(plan.windowOrder.slice(-2), ['F', 'H-x1']);
  for (const id of ['F', 'H-x1']) { const c = plan.cases.find((x) => x.id === id); assert.ok(c.steps.some((s) => /hold$/.test(s.id)), id); assert.ok(c.cleanup.some((s) => /unhold$/.test(s.id)), id); }
});
test('every release goes through the existing workflows, never deploy.sh --rollback; nothing mentions another environment', () => {
  const runs = allSteps(plan).filter((s) => s.kind === 'cmd').map((s) => s.run).join('\n');
  assert.match(runs, /gh workflow run "Deploy to kx-test" --repo mshall\/kiorly-marketplace/);
  assert.match(runs, /image_tag="\$PROV_IMAGE_TAG_OLD"/);
  assert.doesNotMatch(runs, /--rollback|\bprod\b|\bpilot\b|huawei|\b\d{12}\b/i);
});
test('negative controls: the plan checker reports drift, a missing case, unknown variables and forbidden patterns', () => {
  const bad = structuredClone(plan);
  bad.cases = bad.cases.filter((c) => c.id !== 'D'); bad.windowOrder = bad.cases.map((c) => c.id);
  assert.ok(checkPlan(bad, matrix).some((e) => /case D is missing/.test(e)));
  const v = structuredClone(plan); v.cases[0].steps[3].run += ' $UNKNOWN_THING'; assert.ok(checkPlan(v, matrix).some((e) => /UNKNOWN_THING/.test(e)));
  const f = structuredClone(plan); f.cases[0].steps[3].run = 'bash deploy.sh test --rollback'; assert.ok(checkPlan(f, matrix).some((e) => /forbidden/.test(e)));
  const m = structuredClone(plan); m.cases[0].steps.find((s) => s.verifies).mutating = true; m.cases[0].steps.find((s) => s.verifies).scope = 'local'; assert.ok(checkPlan(m, matrix).some((e) => /mutating step must have scope test/.test(e)));
  const r = structuredClone(plan); r.cases[0].rollback = []; assert.ok(checkPlan(r, matrix).some((e) => /no rollback block/.test(e)));
  const d = structuredClone(plan); d.cases[2].steps = d.cases[2].steps.filter((s) => !/s2-dispatch$/.test(s.id)); assert.ok(checkPlan(d, matrix).some((e) => /release steps in the matrix/.test(e)));
});

const approved = () => { const d = mkdtempSync(join(tmpdir(), 'rrw-')); const ap = join(d, 'grant.md'); writeFileSync(ap, 'window RRW-1 granted\n'); return { d, env: { PATH: process.env.PATH, RR_ACK_TEST_ONLY: 'yes', FI_ENV_LABEL: 'TEST', RR_OUT: join(d, 'out'), RR_WINDOW_ID: 'RRW-1', RR_WINDOW_APPROVAL: ap } }; };
test('gate refuses CI, a missing ack or label, a grant that does not name the window, and non-.test. URLs', () => {
  const { d, env } = approved();
  try {
    assert.equal(gate(env).ok, true);
    assert.equal(gate({ ...env, CI: 'true' }).ok, false); assert.equal(gate({ ...env, GITHUB_ACTIONS: 'true' }).ok, false);
    assert.equal(gate({ ...env, RR_ACK_TEST_ONLY: 'no' }).ok, false); assert.equal(gate({ ...env, FI_ENV_LABEL: 'PROD' }).ok, false);
    assert.equal(gate({ ...env, RR_WINDOW_ID: 'OTHER-2' }).ok, false); assert.equal(gate({ ...env, RR_WINDOW_APPROVAL: join(d, 'missing') }).ok, false);
    assert.equal(gate({ ...env, MKT_READY_URL: 'http://api.test.example.org/ready' }).ok, false); assert.equal(gate({ ...env, PROV_READY_URL: 'https://api.example.org/ready' }).ok, false);
    assert.equal(gate({ ...env, BUILD_ID_URL: 'https://admin.test.example.org/build-id.json' }).ok, true);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('dry-run is the default: it lists the steps and the missing environment and executes nothing', async () => {
  const marker = join(mkdtempSync(join(tmpdir(), 'rrw-')), 'ran');
  const fake = { window: [{ id: 'W.1', scope: 'test', kind: 'cmd', mutating: true, title: 't', run: `touch ${marker}; echo $MISSING_ONE`, evidence: 'e.txt' }], cases: [] };
  const r = await quiet(() => main([], { PATH: process.env.PATH }, fake));
  assert.equal(r.code, 0); assert.match(r.out, /DRY-RUN/); assert.equal(existsSync(marker), false);
  const real = await quiet(() => main(['--case', 'G'], {}, plan)); assert.equal(real.code, 0); assert.match(real.out, /missing environment/);
  assert.equal((await quiet(() => main(['--case', 'G', '--strict'], {}, plan))).code, 4);
  rmSync(dirname(marker), { recursive: true, force: true });
});
test('execute refuses without the grant, and with missing variables (exit 3 and 4)', async () => {
  const { d, env } = approved();
  try {
    assert.equal((await quiet(() => main(['--execute', '--window'], { PATH: process.env.PATH }, plan))).code, 3);
    const miss = await quiet(() => main(['--execute', '--window'], env, plan)); assert.equal(miss.code, 4); assert.match(miss.out, /BUILD_ID_URL/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('executor: idempotent and resumable, stops at a manual step, a failure is never retried silently, run URL required, autoDoneIf, case needs window DONE', async () => {
  const { d, env } = approved();
  const counter = join(d, 'count');
  const W = [{ id: 'W.1', scope: 'test', kind: 'cmd', mutating: false, title: 'w', run: `echo x >> ${counter}; echo ok`, evidence: 'w1.txt' }];
  const C = { id: 'Z', steps: [
    { id: 'Z.1', scope: 'test', kind: 'cmd', mutating: true, title: 'dispatch', run: 'echo ALREADY_AT_TARGET', evidence: 'z1.txt' },
    { id: 'Z.2', scope: 'test', kind: 'manual', mutating: false, title: 'confirm', instruction: 'record the run', autoDoneIf: { step: 'Z.1', contains: 'ALREADY_AT_TARGET' }, needsRunUrl: true, evidence: 'z2.txt' },
    { id: 'Z.3', scope: 'test', kind: 'cmd', mutating: true, title: 'second', run: `echo y >> ${counter}; echo wrote $RR_CASE`, evidence: 'z3.txt' },
    { id: 'Z.4', scope: 'test', kind: 'manual', mutating: false, title: 'confirm run', instruction: 'record the run', needsRunUrl: true, evidence: 'z4.txt' },
    { id: 'Z.5', scope: 'test', kind: 'cmd', mutating: false, title: 'fails', run: 'echo boom; exit 7', evidence: 'z5.txt' },
  ], cleanup: [{ id: 'Z.c', scope: 'test', kind: 'cmd', mutating: true, title: 'cleanup', run: 'echo cleaned', evidence: 'zc.txt' }], rollback: [{ id: 'Z.rb', scope: 'test', kind: 'cmd', mutating: true, title: 'rb', run: 'echo restored', evidence: 'zrb.txt' }] };
  const fake = { window: W, cases: [C] };
  try {
    const early = await quiet(() => main(['--execute', '--case', 'Z'], env, fake)); assert.equal(early.code, 3); assert.match(early.out, /window steps not DONE/);
    assert.equal((await quiet(() => main(['--execute', '--window'], env, fake))).code, 0);
    assert.equal(readFileSync(counter, 'utf8'), 'x\n');
    const r1 = await quiet(() => main(['--execute', '--case', 'Z'], env, fake)); assert.equal(r1.code, 10); assert.match(r1.out, /auto\s+Z\.2/); assert.equal(readFileSync(counter, 'utf8'), 'x\ny\n');
    assert.equal((await quiet(() => main(['--done', 'Z.4', '--note', 'not a url at all'], env, fake))).code, 3);
    assert.equal((await quiet(() => main(['--done', 'Z.4', '--note', 'https://github.com/mshall/kiorly-marketplace/actions/runs/123456'], env, fake))).code, 0);
    const r2 = await quiet(() => main(['--execute', '--case', 'Z'], env, fake)); assert.equal(r2.code, 1); assert.match(r2.out, /FAILED Z\.5/);
    assert.equal(readFileSync(counter, 'utf8'), 'x\ny\n', 'resumed run did not repeat the mutating step Z.3');
    const r3 = await quiet(() => main(['--execute', '--case', 'Z'], env, fake)); assert.equal(r3.code, 1); assert.match(r3.out, /STOP\s+Z\.5 FAILED earlier/);
    assert.equal((await quiet(() => main(['--retry', 'Z.5'], env, fake))).code, 0);
    assert.equal((await quiet(() => main(['--rollback', 'Z'], env, fake))).code, 0); assert.equal(readFileSync(join(d, 'out', 'Z', 'zrb.txt'), 'utf8'), 'restored\n');
    assert.equal((await quiet(() => main(['--cleanup', 'Z'], env, fake))).code, 0);
    const st = JSON.parse(readFileSync(join(d, 'out', 'state.json'), 'utf8')); assert.equal(st.steps['Z.3'].status, 'DONE'); assert.match(st.steps['Z.3'].evidenceSha256, /^[0-9a-f]{64}$/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('missingVars reads the variables the ledger() and $HOSTX helpers need', () => {
  const m = missingVars(plan.cases.find((c) => c.id === 'A').steps, {});
  for (const v of ['MIGRATE_IMAGE', 'FI_INSTANCE_ID', 'FI_ENV_LABEL', 'MKT_REF_NEW', 'PROV_READY_URL']) assert.ok(m.includes(v), v);
  assert.ok(Object.keys(ENV_VARS).length > 20);
});

const HS = (o) => Object.entries(o.c ?? {}).map(([n, [id, at]]) => `C ${n} ${id} ${at} img:${n}`).join('\n') + '\n' + Object.entries(o.e ?? {}).map(([k, v]) => `E ${k}=${v}`).join('\n') + '\nR rel-1\n';
const base = { c: { 'platform-api': ['aaa', 't1'], 'platform-jobs': ['bbb', 't1'], 'platform-provider': ['ccc', 't1'] }, e: { PLATFORM_TAG: 'abcdef1', PLATFORM_PROVIDER_TAG: 'abcdef12-provider-svc' } };
test('verify: only the expected key changed and the opposite service untouched PASS; each violation is a FAIL', () => {
  const b = parseHostState(HS(base));
  const afterOk = parseHostState(HS({ c: { ...base.c, 'platform-api': ['aa2', 't2'], 'platform-jobs': ['bb2', 't2'] }, e: { ...base.e, PLATFORM_TAG: 'bcdef12' } }));
  const ok = verifyHostState(b, afterOk, { changedKeys: ['PLATFORM_TAG'], untouched: ['platform-provider'], probe: { provider: { probes: 4, ok200: 4, non200: 0, noAnswer: 0 } }, probeService: 'provider' });
  assert.equal(ok.ok, true, JSON.stringify(ok.checks));
  const restarted = parseHostState(HS({ c: { ...base.c, 'platform-provider': ['ccc', 't9'] }, e: { ...base.e, PLATFORM_TAG: 'bcdef12' } }));
  assert.equal(verifyHostState(b, restarted, { changedKeys: ['PLATFORM_TAG'], untouched: ['platform-provider'] }).ok, false);
  const extra = parseHostState(HS({ c: base.c, e: { ...base.e, PLATFORM_TAG: 'bcdef12', PLATFORM_PROVIDER_TAG: 'bcdef12-provider-svc' } }));
  assert.equal(verifyHostState(b, extra, { changedKeys: ['PLATFORM_TAG'] }).ok, false);
  const floating = parseHostState(HS({ c: base.c, e: { ...base.e, PLATFORM_TAG: 'latest' } }));
  assert.ok(verifyHostState(b, floating, { changedKeys: ['PLATFORM_TAG'] }).checks.some((c) => c.id === 'all-tags-pinned' && c.status === 'FAIL'));
  assert.equal(verifyHostState(b, b, { equalBaseline: true }).ok, true); assert.equal(verifyHostState(b, afterOk, { equalBaseline: true }).ok, false);
  assert.equal(verifyHostState(b, afterOk, { changedKeys: ['PLATFORM_TAG'], probe: { provider: { probes: 4, ok200: 3, non200: 1, noAnswer: 0 } }, probeService: 'provider' }).ok, false);
  assert.equal(verifyHostState(b, afterOk, { changedKeys: ['PLATFORM_TAG'], untouched: ['missing-container'] }).ok, false);
});
test('probe helpers: summary counts, only https .test. hosts are probed', () => {
  const s = summarize('t\tprovider\t200\t10\nt\tprovider\t503\t20\nt\tprovider\t0\t8000\nt\tmarketplace\t200\t5\n');
  assert.deepEqual(s.provider, { probes: 3, ok200: 1, non200: 1, noAnswer: 1, maxMs: 8000 }); assert.equal(s.marketplace.ok200, 1);
  assert.equal(allowedUrl('https://api.test.example.org/ready'), true); assert.equal(allowedUrl('http://api.test.example.org/'), false); assert.equal(allowedUrl('https://api.example.org/'), false); assert.equal(allowedUrl('nope'), false);
  const r = spawnSync(process.execPath, [join(HERE, 'window/probe.mjs'), 'start', '--dir', tmpdir(), '--every', '5', '--url', 'x=https://api.example.org/'], { encoding: 'utf8' }); assert.equal(r.status, 3);
});
test('host scripts: syntax is valid; ledger.sh refuses an image outside the migrate repository and arguments outside the tool vocabulary', () => {
  for (const f of ['host-state.sh', 'ledger.sh']) assert.equal(spawnSync('bash', ['-n', join(HERE, 'window', f)]).status, 0, f);
  const run = (env) => spawnSync('bash', [join(HERE, 'window/ledger.sh')], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
  assert.equal(run({ MIGRATE_IMAGE: 'evil/image:latest', LEDGER_ARGS: 'snapshot' }).status, 64);
  assert.equal(run({ MIGRATE_IMAGE: '123456789012.dkr.ecr.eu-central-1.amazonaws.com/kx-test/platform:abcdef12-provider-migrate', LEDGER_ARGS: 'snapshot; rm -rf /' }).status, 64);
  assert.equal(run({ MIGRATE_IMAGE: '123456789012.dkr.ecr.eu-central-1.amazonaws.com/kx-test/platform:abcdef12-provider-migrate', LEDGER_ARGS: 'rm -rf /' }).status, 64);
});

// ---- W484: Business without Marketplace. The default profile is unchanged; the business-only profile reports (never silently drops) the cases that need Marketplace inputs.
import { businessOnlySkip, isBusinessOnly, marketplaceInputs } from './rr-window.mjs';
test('W484 business-only profile: selected by RR_PROFILE or --profile, the default is unchanged', () => {
  assert.equal(isBusinessOnly({}, []), false); assert.equal(isBusinessOnly({ RR_PROFILE: 'business-only' }, []), true);
  assert.equal(isBusinessOnly({ RR_PROFILE: 'business-only' }, ['--profile', 'default']), false); assert.equal(isBusinessOnly({}, ['--profile', 'business-only']), true);
});
test('W484 every plan case that needs a Marketplace input is reported SKIPPED_NO_MARKETPLACE with the exact inputs; no window step is skipped', () => {
  for (const c of plan.cases) {
    const why = businessOnlySkip(c);
    const needs = [...c.steps, ...c.cleanup, ...c.rollback].flatMap(marketplaceInputs);
    assert.equal(!!why, needs.length > 0, c.id);
    if (why) { assert.match(why, new RegExp(`^SKIPPED_NO_MARKETPLACE: case ${c.id} needs `)); for (const n of new Set(needs)) assert.ok(why.includes(n), `${c.id} ${n}`); }
  }
  assert.ok(plan.cases.every((c) => businessOnlySkip(c)), 'today every case of the matrix is a Marketplace or Provider independence drill: none applies to a Marketplace-free deployment');
  assert.deepEqual(plan.window.flatMap(marketplaceInputs), [], 'window steps need no Marketplace input');
});
test('W484 dry-run: the default profile lists the steps and needs MKT_READY_URL; business-only lists the skip reasons and the cases applying', async () => {
  const def = await quiet(() => main(['--dry-run', '--case', 'A'], {}, plan));
  assert.equal(def.code, 0); assert.match(def.out, /A\.s1-dispatch/); assert.match(def.out, /MKT_READY_URL/); assert.doesNotMatch(def.out, /SKIPPED_NO_MARKETPLACE/);
  const bo = await quiet(() => main(['--dry-run', '--case', 'A', '--profile', 'business-only'], {}, plan));
  assert.equal(bo.code, 0); assert.match(bo.out, /SKIPPED_NO_MARKETPLACE: case A needs .*MKT_READY_URL/); assert.doesNotMatch(bo.out, /A\.s1-dispatch/);
  const win = await quiet(() => main(['--dry-run', '--window'], { RR_PROFILE: 'business-only' }, plan));
  assert.equal(win.code, 0); assert.match(win.out, /case F +SKIPPED_NO_MARKETPLACE/); assert.doesNotMatch(win.out, /missing environment.*MKT_/);
});
test('W484 executing a skipped case in business-only runs nothing, exits 0 and records SKIPPED_NO_MARKETPLACE, never a DONE step', async () => {
  const out = mkdtempSync(join(tmpdir(), 'rr-bo-'));
  try {
    const r = await quiet(() => main(['--execute', '--case', 'F', '--profile', 'business-only'], { RR_OUT: out }, plan));
    assert.equal(r.code, 0); assert.match(r.out, /SKIPPED_NO_MARKETPLACE/);
    const st = JSON.parse(readFileSync(join(out, 'state.json'), 'utf8'));
    assert.equal(st.cases.F.status, 'SKIPPED_NO_MARKETPLACE'); assert.deepEqual(st.steps ?? {}, {});
    // the default profile is still gated (no ack, not a TEST host): nothing runs without the window
    const g = await quiet(() => main(['--execute', '--case', 'F'], { RR_OUT: out }, plan));
    assert.equal(g.code, 3);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
