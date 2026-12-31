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
const realRoleCh = (p) => p.resource_changes.find((r) => r.type === 'aws_iam_role');
const realPolCh = (p) => p.resource_changes.find((r) => r.type === 'aws_iam_role_policy');
const mutReal = (fn) => { const p = real(); fn(p); return JSON.stringify(p); };
const decoy = mutReal((p) => { const bad = { managed_policy_arns: { references: ['var.x'] }, inline_policy: [{}] }; p.configuration.root_module.module_calls.g5_option_q_verification_principal.module.resources.push(
  { address: 'data.aws_iam_role.this', mode: 'data', type: 'aws_iam_role', name: 'this', expressions: bad }, { address: 'aws_iam_role_policy.this', mode: 'managed', type: 'aws_iam_role_policy', name: 'this', expressions: bad }, { address: 'aws_iam_role.other', mode: 'managed', type: 'aws_iam_role', name: 'other', expressions: bad }); });
const otherRole = mutReal((p) => { const c = realPolCh(p).change; c.after.role = 'some-other-existing-role'; delete c.after_unknown.role; });
const pb = roleRc(); pb.change.after_unknown.permissions_boundary = true;
const dupFirst = (obj) => JSON.stringify(obj).replace('{', '{"Version":"1999-01-01",');
const mark = (rc, attr, known, marker) => { if (known === undefined) delete rc.change.after[attr]; else rc.change.after[attr] = known; if (marker === undefined) delete rc.change.after_unknown[attr]; else rc.change.after_unknown[attr] = marker; return rc; };
const knownEmptyFalse = mark(roleRc(), 'inline_policy', [], false); const knownEmptyNoMarker = mark(roleRc(), 'inline_policy', [], undefined); const knownNullObjMarker = mark(roleRc(), 'managed_policy_arns', null, {});
const contradictoryRole = polRc({ role: 'some-other-role' }); contradictoryRole.change.after_unknown.role = true; const absentRoleObjMarker = polRc(); delete absentRoleObjMarker.change.after.role; absentRoleObjMarker.change.after_unknown.role = {};
const withProvider = (i, p) => { const x = good(); x[i].provider_name = p; return x[i]; };
const roleWithChangePrev = roleRc(); roleWithChangePrev.change.previous_address = 'a.b';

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
  ['M17 policy mismatch ignored', "if (n.h !== expected) v('POLICY_MISMATCH', address, attr);", '', planText([roleRc(), polRc({ policy: JSON.stringify(widened) })]), 'POLICY_MISMATCH'],
  ['M18 unknown policy accepted', 'if (unk[attr] === true) return', 'if (false) return', planText([roleRc(), unkPol]), 'POLICY_UNKNOWN'],
  ['M19 sensitive policy accepted', 'if (sens[attr] === true) return', 'if (false) return', planText([roleRc(), sensPol]), 'POLICY_SENSITIVE'],
  ['M20 unparsable policy folded into a mismatch', "if (n.code) return v(n.code, address, attr);", '', planText([roleRc(), polRc({ policy: '{not json' })]), 'POLICY_UNREADABLE'],
  ['M21 session duration ignored', 'if (after.max_session_duration !== MAX_SESSION_DURATION)', 'if (false)', planText([roleRc({ max_session_duration: 43200 }), polRc()]), 'SESSION_DURATION'],
  ['M22 role name ignored', 'if (after.name !== ROLE_NAME)', 'if (false)', planText([roleRc({ name: 'other' }), polRc()]), 'ROLE_NAME_MISMATCH'],
  ['M23 known non-empty managed_policy_arns accepted', 'if (Array.isArray(val) && val.length > 0) { v(code, address); return; }', '', planText([roleRc({ managed_policy_arns: ['arn:aws:iam::aws:policy/AdministratorAccess'] }), polRc()]), 'MANAGED_POLICY'],
  ['M24 non-list managed_policy_arns accepted', 'if (val !== undefined && val !== null && !Array.isArray(val)) { v(code, address); return; }', 'if (false) { v(code, address); return; }', planText([roleRc({ managed_policy_arns: 'x' }), polRc()]), 'MANAGED_POLICY'],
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
  ['M38 policy compared as raw text (false positive on equivalent JSON)', 'policySha256(strictParse(t))', "createHash('sha256').update(t).digest('hex')", planText([roleRc(), polRc({ policy: JSON.stringify(sidless) })]), null, 'PASS'],
  ['M39 tolerance too tight: provider-computed absent attribute rejected (false positive on the real plan)', "if (st === 'absent' || (st === 'empty' && emptyOk)) return;", "if (st === 'empty' && emptyOk) return;", JSON.stringify(real()), null, 'PASS'],
  ['M41 policy attached to another role accepted (B1)', "if (unk.role === true ? after.role !== undefined : after.role !== ROLE_NAME) v('POLICY_ROLE_MISMATCH', address);", '', otherRole, 'POLICY_ROLE_MISMATCH'],
  ['M42 policy role must be known (false positive on the genuine plan)', 'unk.role === true ? after.role !== undefined : after.role !== ROLE_NAME', 'after.role !== ROLE_NAME', JSON.stringify(real()), null, 'PASS'],
  ['M43 policy role compared case-insensitively or loosely', 'after.role !== ROLE_NAME) v(', 'String(after.role).toLowerCase() !== ROLE_NAME) v(', mutReal((p) => { const c = realPolCh(p).change; c.after.role = ROLE_NAME.toUpperCase(); delete c.after_unknown.role; }), 'POLICY_ROLE_MISMATCH'],
  ['M44 sha not lower-cased', 'opts.planSha256.toLowerCase()', 'opts.planSha256', planText(good()), null, 'PASS', { opts: { planSha256: 'AB'.repeat(32) }, prop: (r) => r.planSha256 === 'ab'.repeat(32) }],
  ['M45 rc.type disagreeing with the address accepted', "typeof rc.type === 'string' && addressType(address) !== null && addressType(address) !== rc.type", 'false', JSON.stringify({ ...real(), resource_changes: [...real().resource_changes, { address: 'aws_iam_user.x', mode: 'managed', type: 'aws_sqs_queue', change: { actions: ['create'], before: null, after: {} } }] }), 'TYPE_ADDRESS_MISMATCH'],
  ['M46 destroy count not incremented', 'counts.destroy++;', '', extraRole('aws_iam_role.z', ['delete']), 'DESTROY', 'STOP', { prop: (r) => r.counts.destroy === 1 }],
  ['M47 configState ignores resource mode', "r.mode === 'managed' && ", '', decoy, null, 'PASS'],
  ['M48 configState ignores resource type', 'r.type === type && ', '', decoy, null, 'PASS'],
  ['M49 configState ignores resource name', ' && r.name === name', '', decoy, null, 'PASS'],
  ['M50 configured-but-falsy expression read as absent', "if (!Object.prototype.hasOwnProperty.call(ex, attr)) return 'absent';", "if (!ex[attr]) return 'absent';", mutReal((p) => { p.configuration.root_module.module_calls.g5_option_q_verification_principal.module.resources.find((r) => r.type === 'aws_iam_role').expressions.managed_policy_arns = null; }), 'MANAGED_POLICY_UNVERIFIABLE'],
  ['M51 non-boolean errored accepted', "plan[flag] !== undefined && typeof plan[flag] !== 'boolean'", 'false', planText(good(), { errored: 'true' }), 'PLAN_FLAG_INVALID'],
  ['M52 upper-case action accepted', "typeof a === 'string' && a === a.toLowerCase()", "typeof a === 'string'", (() => { const u = roleRc(); u.change.actions = ['CREATE']; return planText([u, polRc()]); })(), 'MALFORMED_ENTRY'],
  ['M53 resource drift accepted', 'plan.resource_drift !== undefined && plan.resource_drift !== null &&', 'false &&', mutReal((p) => { p.resource_drift = [{ address: 'aws_iam_role.old' }]; }), 'RESOURCE_DRIFT'],
  ['M54 managed resource in prior_state accepted', 'hasManagedResource(plan.prior_state?.values?.root_module)', 'false', mutReal((p) => { p.prior_state.values.root_module.child_modules[0].resources.push({ address: 'aws_iam_role.old', mode: 'managed' }); }), 'PRIOR_STATE_RESOURCE'],
  ['M55 prior_state data sources rejected (false positive on the genuine plan)', "r.mode !== 'data'", 'true', JSON.stringify(real()), null, 'PASS'],
  ['M56 create with mode data accepted', "rc.mode !== 'managed' ||", '', mutReal((p) => { realRoleCh(p).mode = 'data'; }), 'RESOURCE_IDENTITY_MISMATCH'],
  ['M57 foreign provider accepted', String.raw`!/\/hashicorp\/aws$/.test(rc.provider_name)`, 'false', mutReal((p) => { realRoleCh(p).provider_name = 'registry.opentofu.org/evil/aws'; }), 'RESOURCE_IDENTITY_MISMATCH'],
  ['M58 role path not pinned', "if (after.path !== '/')", 'if (false)', mutReal((p) => { realRoleCh(p).change.after.path = '/evil/'; }), 'ROLE_PATH_MISMATCH'],
  ['M59 force_detach_policies not pinned', 'if (after.force_detach_policies !== false)', 'if (false)', mutReal((p) => { realRoleCh(p).change.after.force_detach_policies = true; }), 'ROLE_DETACH_MISMATCH'],
  ['M60 policy name not pinned', "if (after.name !== 'inline')", 'if (false)', mutReal((p) => { realPolCh(p).change.after.name = 'other'; }), 'POLICY_NAME_MISMATCH'],
  ['M61 dynamic inline_policy list accepted (known non-empty)', "computedAttr('inline_policy', 'INLINE_POLICY_ON_ROLE', true);", '', mutReal((p) => { const c = realRoleCh(p).change; c.after.inline_policy = [{ name: 'a', policy: '' }]; c.after_unknown.inline_policy = [{}]; }), 'INLINE_POLICY_ON_ROLE'],
  ['M62 array-shaped unknown marker beside a known empty list accepted', "if (unk[attr] !== undefined && unk[attr] !== false && unk[attr] !== true) {", 'if (false) {', mutReal((p) => { const c = realRoleCh(p).change; c.after.inline_policy = []; c.after_unknown.inline_policy = [{}]; }), 'INLINE_POLICY_ON_ROLE_UNVERIFIABLE'],
  // ---- Hardening 3 (reviews 285 and 286) ----
  ['M80 duplicate-key policy read last-wins (JSON.parse)', 'policySha256(strictParse(t))', 'policySha256(JSON.parse(t))', planText([roleRc(), polRc({ policy: dupFirst(buildPermissionPolicy(ACC)) })]), 'POLICY_DUPLICATE_KEY'],
  ['M81 duplicate key folded into the generic unreadable code', "/^duplicate key/.test(String(e && e.message)) ? 'POLICY_DUPLICATE_KEY' : 'POLICY_UNREADABLE'", "'POLICY_UNREADABLE'", planText([roleRc(), polRc({ policy: dupFirst(buildPermissionPolicy(ACC)) })]), 'POLICY_DUPLICATE_KEY'],
  ['M82 every strict-parse failure reported as a duplicate key', "/^duplicate key/.test(String(e && e.message)) ? 'POLICY_DUPLICATE_KEY' : 'POLICY_UNREADABLE'", "'POLICY_DUPLICATE_KEY'", planText([roleRc(), polRc({ policy: '{not json' })]), 'POLICY_UNREADABLE'],
  ['M83 false unknown marker read as non-true (false positive on a known empty list)', 'unk[attr] !== undefined && unk[attr] !== false && unk[attr] !== true', 'unk[attr] !== undefined && unk[attr] !== true', planText([knownEmptyFalse, polRc()]), null, 'PASS'],
  ['M84 absent marker read as non-true (false positive on a known empty list)', 'unk[attr] !== undefined && unk[attr] !== false && unk[attr] !== true', 'unk[attr] !== false && unk[attr] !== true', planText([knownEmptyNoMarker, polRc()]), null, 'PASS'],
  ['M85 object-shaped marker beside a known null accepted (managed_policy_arns)', 'unk[attr] !== undefined && unk[attr] !== false && unk[attr] !== true', 'false', planText([knownNullObjMarker, polRc()]), 'MANAGED_POLICY_UNVERIFIABLE'],
  ['M86 unknown policy role together with a known other role accepted', 'unk.role === true ? after.role !== undefined : after.role !== ROLE_NAME', 'unk.role === true ? false : after.role !== ROLE_NAME', planText([roleRc(), contradictoryRole]), 'POLICY_ROLE_MISMATCH'],
  ['M87 any truthy role marker read as unknown', 'unk.role === true ? after.role', 'unk.role ? after.role', planText([roleRc(), absentRoleObjMarker]), 'POLICY_ROLE_MISMATCH'],
  ['M88 provider end anchor dropped (awscc)', '/\\/hashicorp\\/aws$/.test(rc.provider_name)', '/\\/hashicorp\\/aws/.test(rc.provider_name)', planText([withProvider(0, 'registry.opentofu.org/hashicorp/awscc'), polRc()]), 'RESOURCE_IDENTITY_MISMATCH'],
  ['M89 provider namespace anchor dropped', '/\\/hashicorp\\/aws$/.test(rc.provider_name)', '/hashicorp\\/aws$/.test(rc.provider_name)', planText([withProvider(0, 'registry.opentofu.org/evilhashicorp/aws'), polRc()]), 'RESOURCE_IDENTITY_MISMATCH'],
  ['M90 previous_address under change accepted', '(ch.previous_address ?? null) !== null', 'false', planText([roleWithChangePrev, polRc()]), 'STATE_CHANGE'],
  ['M91 non-array deferred_changes accepted', '(!Array.isArray(plan.deferred_changes) || plan.deferred_changes.length > 0)', '(Array.isArray(plan.deferred_changes) && plan.deferred_changes.length > 0)', planText(good(), { deferred_changes: { a: 1 } }), 'DEFERRED_CHANGES'],
  ['M92 non-array resource_drift accepted', '(!Array.isArray(plan.resource_drift) || plan.resource_drift.length > 0)', '(Array.isArray(plan.resource_drift) && plan.resource_drift.length > 0)', planText(good(), { resource_drift: 'x' }), 'RESOURCE_DRIFT'],
  ['M93 prior_state resource without a mode accepted', "r.mode !== 'data'", "r.mode === 'managed'", planText(good(), { prior_state: { values: { root_module: { resources: [{ address: 'aws_iam_role.x' }] } } } }), 'PRIOR_STATE_RESOURCE'],
  ['M94 role name compared after trim', 'if (after.name !== ROLE_NAME)', 'if (String(after.name).trim() !== ROLE_NAME)', planText([roleRc({ name: `${ROLE_NAME} ` }), polRc()]), 'ROLE_NAME_MISMATCH'],
  ['M95 policy name compared case-insensitively', "if (after.name !== 'inline')", "if (String(after.name).toLowerCase() !== 'inline')", planText([roleRc(), polRc({ name: 'Inline' })]), 'POLICY_NAME_MISMATCH'],
  ['M96 allowed data source matched by prefix', 'ALLOWED_DATA.includes(address)', 'ALLOWED_DATA.some((a) => address.startsWith(a))', planText([...good(), { address: 'data.aws_caller_identity.current2', mode: 'data', type: 'aws_caller_identity', change: { actions: ['read'] } }]), 'NOOP_OUTSIDE_SET'],
];
// M28 needs a duplicated role resource in the configuration; built here because the mutator above cannot clone.
{
  const p = real(); const mod = p.configuration.root_module.module_calls.g5_option_q_verification_principal.module;
  mod.resources.push(structuredClone(mod.resources.find((r) => r.type === 'aws_iam_role'))); MUTANTS[27][3] = JSON.stringify(p); MUTANTS[27][4] = 'MANAGED_POLICY_UNVERIFIABLE';
}
const dir = mkdtempSync(join(tmpdir(), 'g5v-mut-'));
const probeUrl = pathToFileURL(join(DIR, 'g5-option-q-authz-probe.mjs')).href;
const g2Url = pathToFileURL(join(DIR, 'g2-policy-build.mjs')).href;
const build = (id, find, replace) => {
  assert.equal(source.split(find).length, 2, `${id}: pattern must occur exactly once in the checker (a mutant that does not apply proves nothing)`);
  const file = join(dir, `${id.split(' ')[0]}.mjs`);
  writeFileSync(file, source.replace(find, () => replace).replace("'./g5-option-q-authz-probe.mjs'", JSON.stringify(probeUrl)).replace("'./g2-policy-build.mjs'", JSON.stringify(g2Url)));
  return file;
};
const verdictOf = (mod, text, o = {}) => mod.checkG5VerificationPlan(text, { planSha256: SHA, accountId: ACC, ...o });

test('mutant layer: scenarios are specific (the original yields exactly the targeted code or verdict)', () => {
  for (const [id, , , text, code, verdict = 'STOP', x = {}] of MUTANTS) {
    const r = verdictOf(original, text, x.opts);
    assert.equal(r.verdict, verdict, `${id}: original verdict`);
    if (x.prop) assert.ok(x.prop(r), `${id}: original must satisfy its property`);
    if (code) assert.ok(r.violations.some((y) => y.code === code), `${id}: original must report ${code}, got ${JSON.stringify(r.violations.map((x) => x.code))}`);
  }
});
for (const [id, find, replace, text, code, verdict = 'STOP', x = {}] of MUTANTS) {
  test(`killed: ${id}`, async () => {
    const file = build(id, find, replace);
    const mod = await import(pathToFileURL(file).href); // a syntax error fails here, which is NOT a kill: the test errors out instead
    let r; try { r = verdictOf(mod, text, x.opts); } catch (e) { assert.fail(`${id}: mutant crashed (${e.message}); a crash is not a valid kill`); }
    const sameVerdict = r.verdict === verdict;
    const hasCode = code ? r.violations.some((x) => x.code === code) : true;
    const propOk = x.prop ? x.prop(r) : true;
    assert.ok(!(sameVerdict && hasCode && propOk), `${id}: SURVIVED (verdict ${r.verdict}, codes ${JSON.stringify(r.violations.map((x) => x.code))})`);
  });
}
// CLI-level mutants: [id, find, replace, input body, extra args, original exit status, original stdout, mutant stdout (default: same)]. A mutant is killed only when it
// still runs, still prints the same line, and exits with a different status than the original: the exit-code assertion is the thing that detects it.
const CLI_MUTANTS = [
  ['M70 exit 0 on STOP', "return r.verdict === 'PASS' ? 0 : r.verdict === 'STOP' ? 1 : 2;", 'return 0;', planText([roleRc()]), [], 1, /^STOP g5-verification plan/],
  ['M71 INVALID exits 0', "r.verdict === 'STOP' ? 1 : 2;", "r.verdict === 'STOP' ? 1 : 0;", '[]', [], 2, /^INVALID g5-verification plan/],
  ['M72 INVALID exits 1 (same as STOP)', "r.verdict === 'STOP' ? 1 : 2;", "r.verdict === 'STOP' ? 1 : 1;", '{"format_version":"1.2","resource_changes":null}', [], 2, /^INVALID g5-verification plan/],
  ['M75 unknown flag accepted beside valid arguments', "else { process.stderr.write(`unknown argument: ${t}\\n`); return 2; }", 'else { }', planText(good()), ['--bogus'], 2, /^$/, /^PASS g5-verification plan/],
  ['M73 duplicate flag accepted', 'if (seenFlags.has(t)) {', 'if (false) {', planText(good()), ['--json', '--json'], 2, /^$/, /"verdict": "PASS"/],
];
for (const [id, find, replace, body, extra, want, out, mutOut = out] of CLI_MUTANTS) {
  test(`killed: ${id}`, () => {
    const file = build(id, find, replace); const json = join(dir, `${id.split(' ')[0]}.json`); writeFileSync(json, body);
    const args = ['--plan-json', json, '--plan-sha256', SHA, '--account-id', ACC, ...extra];
    const orig = spawnSync(process.execPath, [SRC, ...args], { encoding: 'utf8' }); assert.equal(orig.status, want, `${id}: original exit status`); assert.match(orig.stdout, out);
    const mut = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8' });
    assert.match(mut.stdout, mutOut, `${id}: mutant must still run and print the same line (a harness failure is not a kill)`); assert.equal(mut.stderr.includes('SyntaxError'), false);
    assert.notEqual(mut.status, want, `${id}: mutant exit status must differ`);
  });
}
test('killed: M74 unexpected failure exits 1 instead of 2', async () => {
  const mod = await import(pathToFileURL(build('M74 crash exits 1', "return 2; }\n}\nif (isMain)", "return 1; }\n}\nif (isMain)")).href);
  assert.equal(original.runCli(undefined), 2); assert.notEqual(mod.runCli(undefined), 2);
});
test('killed: M76 and M77 sha and account anchors dropped (the original throws, the mutant checks the plan)', async () => {
  const t = planText(good());
  const m76 = await import(pathToFileURL(build('M76 sha end anchor dropped', 'const HEX64 = /^[0-9a-f]{64}$/i;', 'const HEX64 = /^[0-9a-f]{64}/i;')).href);
  assert.throws(() => original.checkG5VerificationPlan(t, { planSha256: `${SHA}0`, accountId: ACC }), /planSha256/); assert.equal(m76.checkG5VerificationPlan(t, { planSha256: `${SHA}0`, accountId: ACC }).verdict, 'PASS');
  const m76b = await import(pathToFileURL(build('M76b sha start anchor dropped', 'const HEX64 = /^[0-9a-f]{64}$/i;', 'const HEX64 = /[0-9a-f]{64}$/i;')).href);
  assert.throws(() => original.checkG5VerificationPlan(t, { planSha256: `x${SHA}`, accountId: ACC }), /planSha256/); assert.equal(m76b.checkG5VerificationPlan(t, { planSha256: `x${SHA}`, accountId: ACC }).verdict, 'PASS');
  const m77 = await import(pathToFileURL(build('M77 account end anchor dropped', 'const ACCOUNT = /^[0-9]{12}$/;', 'const ACCOUNT = /^[0-9]{12}/;')).href);
  assert.throws(() => original.checkG5VerificationPlan(t, { planSha256: SHA, accountId: `${ACC}1` }), /accountId/); assert.doesNotThrow(() => m77.checkG5VerificationPlan(t, { planSha256: SHA, accountId: `${ACC}1` }));
  const m77b = await import(pathToFileURL(build('M77b account start anchor dropped', 'const ACCOUNT = /^[0-9]{12}$/;', 'const ACCOUNT = /[0-9]{12}$/;')).href);
  assert.throws(() => original.checkG5VerificationPlan(t, { planSha256: SHA, accountId: `a${ACC}` }), /accountId/); assert.doesNotThrow(() => m77b.checkG5VerificationPlan(t, { planSha256: SHA, accountId: `a${ACC}` }));
});
test('killed: M78 stdout error handler removed (a reader closing early ends in exit 2 originally, node uncaught-error exit 1 in the mutant)', async () => {
  const { spawn } = await import('node:child_process');
  const big = join(dir, 'epipe.json'); writeFileSync(big, planText([...good(), ...Array.from({ length: 30000 }, (_, i) => other(`aws_sqs_queue.q${i}`, 'aws_sqs_queue', ['update']))]));
  const exit = (file) => new Promise((resolve, reject) => { const c = spawn(process.execPath, [file, '--plan-json', big, '--plan-sha256', SHA, '--account-id', ACC], { stdio: ['ignore', 'pipe', 'ignore'] }); let got = false; c.stdout.on('data', () => { if (!got) { got = true; c.stdout.destroy(); } }); c.on('error', reject); c.on('close', resolve); });
  const mutFile = build('M78 stdout error handler removed', "process.stdout.on('error', () => { process.exitCode = 2; }); ", '');
  assert.equal(await exit(SRC), 2); assert.notEqual(await exit(mutFile), 2);
});
test('mutant layer cleanup', () => { rmSync(dir, { recursive: true, force: true }); });
