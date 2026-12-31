// Second test layer for g5-verification-plan-check.mjs: each mutant is a deliberate, single-line break of the checker (a control removed or inverted).
// A mutant is KILLED only for the right reason: it must import and run without throwing, and its result must differ from the original on the specific
// finding code (or verdict) its scenario targets. The original must produce that exact code first, so a scenario cannot pass vacuously, and a mutant
// that dies from a syntax error, a crash or an unrelated code does not count.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as original from './g5-verification-plan-check.mjs';
import { SHA, ACC, DIR, ROLE_ADDRESS, POLICY_ADDRESS, ROLE_NAME, buildPermissionPolicy, roleRc, polRc, good, other, planText, loadReal, roleConfig } from './g5-verification-plan-check.fixtures.mjs';

const SRC = join(DIR, 'g5-verification-plan-check.mjs');
const source = readFileSync(SRC, 'utf8');
const real = loadReal;
const withRole = (fn) => { const p = real(); fn(p.resource_changes.find((r) => r.type === 'aws_iam_role').change, p); return JSON.stringify(p); };
const withCfg = (fn) => { const p = real(); fn(p.configuration.root_module.module_calls.g5_option_q_verification_principal.module.resources.find((r) => r.type === 'aws_iam_role')); return JSON.stringify(p); };
const extraRole = (address, actions) => planText([...good(), other(address, 'aws_iam_role', actions)]);
const kms = planText([...good(), other('aws_kms_key.x', 'aws_kms_key', ['create'])]);
const sidless = buildPermissionPolicy(ACC); for (const s of sidless.Statement) { delete s.Sid; if (Array.isArray(s.Action) && s.Action.length === 1) s.Action = s.Action[0]; }
const widened = buildPermissionPolicy(ACC); widened.Statement[0].Action.push('lambda:*');
const imp = roleRc(); imp.change.importing = { id: 'x' }; const mv = polRc(); mv.previous_address = 'a.b';
const unkPol = polRc(); unkPol.change.after_unknown.policy = true; const sensPol = polRc(); sensPol.change.after_sensitive.policy = true;
const pb = roleRc(); pb.change.after_unknown.permissions_boundary = true;

// [id, find (must occur exactly once), replace, scenario plan text, expected code | null, expected verdict on the original]
const MUTANTS = [
  ['M01 extra create outside the pair accepted', 'if (!EXPECTED_ADDRESSES.includes(address))', 'if (false)', extraRole(`${ROLE_ADDRESS.replace(ROLE_NAME, 'other')}`, ['create']), 'OUTSIDE_SET'],
  ['M02 duplicate address accepted', 'if (seen.has(address))', 'if (false)', planText([...good(), roleRc()]), 'DUPLICATE'],
  ['M03 update accepted', "if (key === 'update')", 'if (false)', extraRole('aws_iam_role.z', ['update']), 'UPDATE'],
  ['M04 delete reported as replace', "v(key === 'delete' ? 'DESTROY' : 'REPLACE', address)", "v('REPLACE', address)", extraRole('aws_iam_role.z', ['delete']), 'DESTROY'],
  ['M05 replace reported as destroy', "v(key === 'delete' ? 'DESTROY' : 'REPLACE', address)", "v('DESTROY', address)", extraRole('aws_iam_role.z', ['delete', 'create']), 'REPLACE'],
  ['M06 forget accepted', "if (key === 'forget')", 'if (false)', extraRole('aws_iam_role.z', ['forget']), 'FORGET'],
  ['M07 import accepted', '(ch.importing ?? null) !== null ||', 'false ||', planText([imp, polRc()]), 'STATE_CHANGE'],
  ['M08 previous_address accepted', '(rc.previous_address ?? null) !== null ||', 'false ||', planText([roleRc(), mv]), 'STATE_CHANGE'],
  ['M09 errored plan accepted', 'plan.errored === true', 'false', planText(good(), { errored: true }), 'PLAN_ERRORED'],
  ['M10 incomplete plan accepted', 'plan.complete === false', 'false', planText(good(), { complete: false }), 'PLAN_INCOMPLETE'],
  ['M11 deferred changes accepted', 'plan.deferred_changes !== undefined && plan.deferred_changes !== null &&', 'false &&', planText(good(), { deferred_changes: [{}] }), 'DEFERRED_CHANGES'],
  ['M12 no-op IAM entry ignored', "if (!(rc.mode === 'data' && ALLOWED_DATA.includes(address)))", 'if (false)', extraRole('aws_iam_role.old', ['no-op']), 'NOOP_ACCESS_RESOURCE'],
  ['M13 managed resource at a data address accepted', "rc.mode === 'data' && ALLOWED_DATA", 'ALLOWED_DATA', planText([...good(), { address: 'data.aws_caller_identity.current', mode: 'managed', type: 'aws_caller_identity', change: { actions: ['no-op'] } }]), 'NOOP_OUTSIDE_SET'],
  ['M14 KMS key create reported as a generic outside-set', "v(ACCESS_TYPE.test(type) ? 'POLICY_CHANGE' : 'OUTSIDE_SET', address)", "v('OUTSIDE_SET', address)", kms, 'POLICY_CHANGE'],
  ['M15 missing expected address ignored', 'if (missing.length > 0)', 'if (false)', planText([roleRc()]), 'MISSING_EXPECTED'],
  ['M16 add count not enforced', 'if (counts.add !== 2)', 'if (false)', planText([...good(), other('aws_sqs_queue.x', 'aws_sqs_queue', ['create'])]), 'COUNT_MISMATCH'],
  ['M17 policy mismatch ignored', "if (h !== expected) v('POLICY_MISMATCH', address, attr);", '', planText([roleRc(), polRc({ policy: JSON.stringify(widened) })]), 'POLICY_MISMATCH'],
  ['M18 unknown policy accepted', 'if (unk[attr] === true) return', 'if (false) return', planText([roleRc(), unkPol]), 'POLICY_UNKNOWN'],
  ['M19 sensitive policy accepted', 'if (sens[attr] === true) return', 'if (false) return', planText([roleRc(), sensPol]), 'POLICY_SENSITIVE'],
  ['M20 unparsable policy folded into a mismatch', "if (h === null) return v('POLICY_UNREADABLE', address, attr);", '', planText([roleRc(), polRc({ policy: '{not json' })]), 'POLICY_UNREADABLE'],
  ['M21 session duration ignored', 'if (after.max_session_duration !== MAX_SESSION_DURATION)', 'if (false)', planText([roleRc({ max_session_duration: 43200 }), polRc()]), 'SESSION_DURATION'],
  ['M22 role name ignored', 'if (after.name !== ROLE_NAME)', 'if (false)', planText([roleRc({ name: 'other' }), polRc()]), 'ROLE_NAME_MISMATCH'],
  ['M23 known non-empty managed_policy_arns accepted', 'if (Array.isArray(val)) { if (val.length > 0) v(code, address); return; }', 'if (Array.isArray(val)) { return; }', planText([roleRc({ managed_policy_arns: ['arn:aws:iam::aws:policy/AdministratorAccess'] }), polRc()]), 'MANAGED_POLICY'],
  ['M24 non-list managed_policy_arns accepted', 'if (val !== undefined && val !== null) { v(code, address); return; }', 'if (false) { v(code, address); return; }', planText([roleRc({ managed_policy_arns: 'x' }), polRc()]), 'MANAGED_POLICY'],
  ['M25 absent value without unknown marker accepted', 'if (unk[attr] !== true) {', 'if (false) {', withRole((ch) => { delete ch.after_unknown.managed_policy_arns; }), 'MANAGED_POLICY_UNVERIFIABLE'],
  ['M26 configured managed_policy_arns tolerated', "if (st === 'absent' || (st === 'empty' && emptyOk)) return;", 'return;', withCfg((r) => { r.expressions.managed_policy_arns = { references: ['var.extra'] }; }), 'MANAGED_POLICY_UNVERIFIABLE'],
  ['M27 unreadable configuration treated as absent', "if (!isObj(mod) || !Array.isArray(mod.resources)) return 'unreadable';", "if (!isObj(mod) || !Array.isArray(mod.resources)) return 'absent';", JSON.stringify({ ...real(), configuration: undefined }), 'MANAGED_POLICY_UNVERIFIABLE'],
  ['M28 ambiguous role configuration tolerated', "if (res.length !== 1 || !isObj(res[0].expressions)) return 'unreadable';", "if (res.length < 1 || !isObj(res[0].expressions)) return 'unreadable';", '{}', null], // scenario text is replaced below (needs a cloned role resource in the configuration)
  ['M29 non-empty constant list read as empty', "if (isObj(e) && Array.isArray(e.constant_value) && e.constant_value.length === 0) return 'empty';", "if (isObj(e) && Array.isArray(e.constant_value)) return 'empty';", withCfg((r) => { r.expressions.managed_policy_arns = { constant_value: ['arn:aws:iam::aws:policy/ReadOnlyAccess'] }; }), 'MANAGED_POLICY_UNVERIFIABLE'],
  ['M30 inline_policy never checked', "computedAttr('inline_policy', 'INLINE_POLICY_ON_ROLE', true);", '', planText([roleRc({ inline_policy: [{ name: 'x' }] }), polRc()]), 'INLINE_POLICY_ON_ROLE'],
  ['M31 known permissions boundary accepted', "if (after.permissions_boundary !== undefined && after.permissions_boundary !== null && after.permissions_boundary !== '')", 'if (false)', planText([roleRc({ permissions_boundary: 'x' }), polRc()]), 'PERMISSIONS_BOUNDARY'],
  ['M32 unknown permissions boundary accepted', "if (unk.permissions_boundary !== undefined && unk.permissions_boundary !== false)", 'if (false)', planText([pb, polRc()]), 'PERMISSIONS_BOUNDARY'],
  ['M33 unprintable address accepted', '!isAddr(rc.address) ||', '', planText([...good(), other('x\u0001y', 'aws_iam_role', ['create'])]), 'MALFORMED_ENTRY'],
  ['M34 address length unbounded', 'a.length <= 300', 'a.length <= 30000', planText([...good(), other('a'.repeat(301), 'aws_iam_role', ['create'])]), 'MALFORMED_ENTRY'],
  ['M35 verdict always PASS', "verdict: violations.length > 0 ? 'STOP' : 'PASS'", "verdict: 'PASS'", planText([roleRc()]), 'MISSING_EXPECTED'],
  ['M36 missing format_version accepted', "typeof plan.format_version !== 'string' || plan.format_version.length === 0", 'false', JSON.stringify({ resource_changes: good() }), null, 'INVALID'],
  ['M37 add counter removed (false positive on a clean plan)', 'counts.add++;', '', planText(good()), null, 'PASS'],
  ['M38 policy compared as raw text (false positive on equivalent JSON)', 'policySha256(JSON.parse(t))', "createHash('sha256').update(t).digest('hex')", planText([roleRc(), polRc({ policy: JSON.stringify(sidless) })]), null, 'PASS'],
  ['M39 tolerance too tight: provider-computed absent attribute rejected (false positive on the real plan)', "if (st === 'absent' || (st === 'empty' && emptyOk)) return;", "if (st === 'empty' && emptyOk) return;", JSON.stringify(real()), null, 'PASS'],
];
// M28 needs a duplicated role resource in the configuration; built here because the mutator above cannot clone.
{
  const p = real(); const mod = p.configuration.root_module.module_calls.g5_option_q_verification_principal.module;
  mod.resources.push(structuredClone(mod.resources.find((r) => r.type === 'aws_iam_role'))); MUTANTS[27][3] = JSON.stringify(p); MUTANTS[27][4] = 'MANAGED_POLICY_UNVERIFIABLE';
}
const CLI_MUTANT = ['M40 exit code 0 on STOP', "return r.verdict === 'PASS' ? 0 : r.verdict === 'STOP' ? 1 : 2;", 'return 0;'];

const dir = mkdtempSync(join(tmpdir(), 'g5v-mut-'));
const probeUrl = pathToFileURL(join(DIR, 'g5-option-q-authz-probe.mjs')).href;
const build = (id, find, replace) => {
  assert.equal(source.split(find).length, 2, `${id}: pattern must occur exactly once in the checker (a mutant that does not apply proves nothing)`);
  const file = join(dir, `${id.split(' ')[0]}.mjs`);
  writeFileSync(file, source.replace(find, () => replace).replace("'./g5-option-q-authz-probe.mjs'", JSON.stringify(probeUrl)));
  return file;
};
const verdictOf = (mod, text) => mod.checkG5VerificationPlan(text, { planSha256: SHA, accountId: ACC });

test('mutant layer: scenarios are specific (the original yields exactly the targeted code or verdict)', () => {
  for (const [id, , , text, code, verdict = 'STOP'] of MUTANTS) {
    const r = verdictOf(original, text);
    assert.equal(r.verdict, verdict, `${id}: original verdict`);
    if (code) assert.ok(r.violations.some((x) => x.code === code), `${id}: original must report ${code}, got ${JSON.stringify(r.violations.map((x) => x.code))}`);
  }
});
for (const [id, find, replace, text, code, verdict = 'STOP'] of MUTANTS) {
  test(`killed: ${id}`, async () => {
    const file = build(id, find, replace);
    const mod = await import(pathToFileURL(file).href); // a syntax error fails here, which is NOT a kill: the test errors out instead
    let r; try { r = verdictOf(mod, text); } catch (e) { assert.fail(`${id}: mutant crashed (${e.message}); a crash is not a valid kill`); }
    const sameVerdict = r.verdict === verdict;
    const hasCode = code ? r.violations.some((x) => x.code === code) : true;
    assert.ok(!(sameVerdict && hasCode), `${id}: SURVIVED (verdict ${r.verdict}, codes ${JSON.stringify(r.violations.map((x) => x.code))})`);
  });
}
test(`killed: ${CLI_MUTANT[0]}`, () => {
  const file = build(...CLI_MUTANT);
  const json = join(dir, 'stop.json'); writeFileSync(json, planText([roleRc()]));
  const args = ['--plan-json', json, '--plan-sha256', SHA, '--account-id', ACC];
  const orig = spawnSync(process.execPath, [SRC, ...args], { encoding: 'utf8' }); assert.equal(orig.status, 1);
  const mut = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8' }); assert.match(mut.stdout, /^STOP g5-verification plan/, 'mutant must still run and print STOP');
  assert.notEqual(mut.status, 1, 'mutant exit code must differ');
});
test('mutant layer cleanup', () => { rmSync(dir, { recursive: true, force: true }); });
