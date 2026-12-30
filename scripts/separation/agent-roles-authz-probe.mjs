#!/usr/bin/env node
// Q-788: OFFLINE authorization probe for the agent-roles stack (Q-732 option C, CP-23 step 3 gates G-4 and G-5).
// Pure evaluation of exported IAM policy documents against a list of expectations. No AWS call, no network, no env read.
// Names and ARN placeholders only. Never prints policy statements, Sids, Condition values or any field of the inputs other than
// the expectation id, principal name, action, resource and category the operator typed in the expectations file.
//
// Usage: node scripts/separation/agent-roles-authz-probe.mjs --policies <policies.json> --expectations <expectations.json> [--json]
// Exit: 0 = every expectation met, 1 = at least one mismatch (or indeterminate), 2 = malformed input or usage error.
//
// policies.json:     { account, principals: { <roleName>: { arn?, trustPolicy, identityPolicies: [doc], permissionBoundary: doc|null } },
//                      resourcePolicies: [ { resource: <arn glob>, kind: 'kms-key'|'s3-bucket'|'other', policy: doc } ] }
// expectations.json: [ { id, principal, action, resource, expect: 'allow'|'deny', category? },
//                      { id, kind: 'assume', principal, target, expect, category? } ]
//
// Model (same-account, deliberately conservative):
//   - any matching explicit Deny (identity, boundary, resource policy) wins;
//   - identity grant = identity Allow AND (no boundary OR boundary Allow); resource policy that names the role ARN (or "*") grants directly;
//   - KMS key ARNs: the key policy must grant (direct, or root delegation plus an identity grant); no key policy supplied = "indeterminate";
//   - conditions are never evaluated. A statement with a Condition is neither counted as a grant nor trusted as a block:
//     if the result would be "deny" but a matching conditional Allow could grant it, or the result would be "allow" but a matching
//     conditional Deny could block it, the decision is "indeterminate" (reasons conditional-allow-may-grant / conditional-deny-may-not-apply).
//     A conditional statement therefore can never make an expectation pass in EITHER direction; evaluate it live;
//   - a request whose action or resource contains * or ? is "indeterminate" (wildcard-request-not-modelled): ask for concrete names;
//   - NOT MODELLED, all UNVERIFIED offline: SCPs, session policies, VPC-endpoint policies, S3 ACLs and Block Public Access, KMS grants,
//     and aws:* / service condition keys. An SCP Deny could make an offline allow wrong live; permission boundaries ARE modelled;
//   - "indeterminate" never satisfies an expectation. Anything this model cannot decide fails closed (for both expect allow and expect deny);
//   - resourcePolicies are selected by the attachment `resource` glob matched against the REQUEST resource: a bucket policy must be
//     attached as 'arn:aws:s3:::bucket' AND 'arn:aws:s3:::bucket/*' (two entries) or with a pattern covering objects, else it is not consulted.
// The offline result is a MODEL of the exported policies, not proof of live behaviour: run the LIVE probes below after the apply.
//
// LIVE PROBES (TEXT ONLY, NOT RUN BY THIS FILE; for agents AFTER the founder apply, read-only agent credentials, TEST, eu-central-1;
// placeholders <...>; record role, UTC time, exit code and the AccessDenied line only, never an account id or secret):
//   aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-provider-split> \
//     --action-names ssm:SendCommand --resource-arns <arn:aws:ssm:eu-central-1:ACCOUNT:document/kiorly-test-provider-split-rolecheck> \
//     --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text            # expect: allowed
//   aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-provider-split> \
//     --action-names iam:CreateRole iam:PassRole --resource-arns '*'  --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text   # expect: implicitDeny
//   aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-tofu-apply> \
//     --action-names s3:GetObject s3:PutObject --resource-arns <arn:aws:s3:::kiorex-tofu-state-staging-euc1/staging/frankfurt/agent-roles/terraform.tfstate>   # expect: explicitDeny
//   aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-tofu-apply> \
//     --action-names kms:GenerateDataKey kms:Decrypt --resource-arns <state-kms-key-arn>                     # expect: explicitDeny
//   aws iam simulate-principal-policy --policy-source-arn <role-arn-of-kiorly-test-provider-split> \
//     --action-names ssm:SendCommand --resource-arns <arn:aws:ssm:eu-central-1:ACCOUNT:document/kiorly-test-db-split-read>   # expect: implicitDeny
//   aws iam get-role --role-name kiorly-test-provider-split --query 'Role.AssumeRolePolicyDocument.Statement[].Principal' --output json   # expect: only the broker role
//   aws s3api head-object --bucket kiorex-tofu-state-staging-euc1 --key staging/frankfurt/agent-roles/terraform.tfstate   # with the apply role: expect 403
//   (simulate-principal-policy does not evaluate KMS key policies or resource policies unless supplied; treat its result as one input.)
// Full negative list N1 to N10 and rollback: _docs/separation/Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md section 3.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export class ProbeInputError extends Error {}
const bad = (m) => { throw new ProbeInputError(m); };

const SECRET_RE = /(AKIA|ASIA)[0-9A-Z]{16}|aws_secret_access_key|SecretAccessKey|SessionToken|-----BEGIN [A-Z ]*PRIVATE KEY/i;

// Linear-space two-pointer glob (* = any run, ? = one char). No regex, so long runs of * cannot backtrack catastrophically.
export function globMatch(pattern, value, ignoreCase) {
  let p = String(pattern);
  let v = String(value);
  if (ignoreCase) { p = p.toLowerCase(); v = v.toLowerCase(); }
  let pi = 0; let vi = 0; let star = -1; let mark = 0;
  while (vi < v.length) {
    if (pi < p.length && p[pi] === '*') { star = pi++; mark = vi; }
    else if (pi < p.length && (p[pi] === '?' || p[pi] === v[vi])) { pi++; vi++; }
    else if (star >= 0) { pi = star + 1; vi = ++mark; }
    else return false;
  }
  while (pi < p.length && p[pi] === '*') pi++;
  return pi === p.length;
}
const arr = (x) => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const anyGlob = (patterns, v, ic) => arr(patterns).some((p) => globMatch(p, v, ic));

function validateDoc(doc, where, { needResource, noPrincipal = false }) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) bad(`${where}: policy document must be an object`);
  const st = arr(doc.Statement);
  if (doc.Statement === undefined) bad(`${where}: Statement missing`);
  st.forEach((s, i) => {
    const w = `${where}.statement[${i}]`;
    if (!s || typeof s !== 'object') bad(`${w}: not an object`);
    if (s.Effect !== 'Allow' && s.Effect !== 'Deny') bad(`${w}: Effect must be Allow or Deny`);
    if ((s.Action === undefined) === (s.NotAction === undefined)) bad(`${w}: exactly one of Action/NotAction required`);
    if (s.Resource !== undefined && s.NotResource !== undefined) bad(`${w}: Resource and NotResource together`);
    if (needResource && s.Resource === undefined && s.NotResource === undefined) bad(`${w}: Resource or NotResource required`);
    if (s.NotPrincipal !== undefined) bad(`${w}: NotPrincipal is not supported`);
    if (noPrincipal && s.Principal !== undefined) bad(`${w}: Principal is not allowed in an identity or boundary policy`);
    for (const k of ['Action', 'NotAction', 'Resource', 'NotResource']) {
      if (s[k] !== undefined && !arr(s[k]).every((v) => typeof v === 'string')) bad(`${w}: ${k} must be strings`);
    }
  });
  return st;
}

function validate(policies, expectations) {
  if (!policies || typeof policies !== 'object') bad('policies: object required');
  if (typeof policies.account !== 'string' || !/^\d{12}$/.test(policies.account)) bad('policies.account: 12 digits required (use 000000000000 placeholder)');
  if (!policies.principals || typeof policies.principals !== 'object' || !Object.keys(policies.principals).length) bad('policies.principals: non-empty object required');
  for (const [name, p] of Object.entries(policies.principals)) {
    if (!p || typeof p !== 'object') bad(`principal ${name}: object required`);
    arr(p.identityPolicies).forEach((d, i) => validateDoc(d, `principal ${name}.identityPolicies[${i}]`, { needResource: true, noPrincipal: true }));
    if (p.permissionBoundary) validateDoc(p.permissionBoundary, `principal ${name}.permissionBoundary`, { needResource: true, noPrincipal: true });
    if (p.trustPolicy) validateDoc(p.trustPolicy, `principal ${name}.trustPolicy`, { needResource: false });
  }
  arr(policies.resourcePolicies).forEach((r, i) => {
    if (!r || typeof r.resource !== 'string' || !['kms-key', 's3-bucket', 'other'].includes(r.kind)) bad(`resourcePolicies[${i}]: resource and kind required`);
    validateDoc(r.policy, `resourcePolicies[${i}].policy`, { needResource: false });
  });
  if (!Array.isArray(expectations) || !expectations.length) bad('expectations: non-empty array required');
  const ids = new Set();
  expectations.forEach((e, i) => {
    const w = `expectations[${i}]`;
    if (!e || typeof e.id !== 'string' || !e.id) bad(`${w}: id required`);
    if (ids.has(e.id)) bad(`${w}: duplicate id`);
    ids.add(e.id);
    if (e.expect !== 'allow' && e.expect !== 'deny') bad(`${w}: expect must be allow or deny`);
    if (typeof e.principal !== 'string' || !e.principal) bad(`${w}: principal required`);
    if (e.kind === 'assume') {
      if (!Object.hasOwn(policies.principals, e.principal)) bad(`${w}: principal not in policies.principals`);
      if (typeof e.target !== 'string' || !Object.hasOwn(policies.principals, e.target)) bad(`${w}: target must be a known principal`);
    } else {
      if (e.kind !== undefined) bad(`${w}: unknown kind`);
      if (!Object.hasOwn(policies.principals, e.principal)) bad(`${w}: principal not in policies.principals`);
      if (typeof e.action !== 'string' || !/^[A-Za-z0-9-]+:[A-Za-z0-9*?]+$/.test(e.action)) bad(`${w}: action must look like service:Action`);
      if (typeof e.resource !== 'string' || !e.resource) bad(`${w}: resource required`);
    }
  });
}

const roleArn = (pol, name) => (name.startsWith('arn:') ? name : pol.principals[name]?.arn || `arn:aws:iam::${pol.account}:role/${name}`);

function stmtMatches(s, action, resource) {
  const a = s.Action !== undefined ? anyGlob(s.Action, action, true) : !anyGlob(s.NotAction, action, true);
  if (!a) return false;
  if (s.Resource !== undefined) return anyGlob(s.Resource, resource, false);
  if (s.NotResource !== undefined) return !anyGlob(s.NotResource, resource, false);
  return true;
}

// Returns 'direct' | 'account' | null for a resource-policy / trust-policy Principal block.
function principalMatch(P, callerArn, account) {
  if (P === '*') return 'direct';
  if (!P || typeof P !== 'object') return null;
  let best = null;
  for (const v of arr(P.AWS)) {
    if (v === '*' || v === callerArn) return 'direct';
    if (v === account || v === `arn:aws:iam::${account}:root`) best = 'account';
  }
  return best;
}

function scanDoc(doc, kind, action, resource, hits) {
  arr(doc?.Statement).forEach((s, j) => {
    if (stmtMatches(s, action, resource)) hits.push({ s, tag: `${kind}.s${j}` });
  });
}

// Identity + boundary verdict for one principal entry. condAllow = a conditional Allow could still complete a grant;
// condDeny = a conditional Deny matched (identity or boundary).
function identityVerdict(entry, action, resource) {
  let deny = null;
  let allow = false;
  let idCond = false;
  let condDeny = false;
  (arr(entry?.identityPolicies)).forEach((d, i) => {
    const hits = [];
    scanDoc(d, `identity[${i}]`, action, resource, hits);
    for (const { s, tag } of hits) {
      if (s.Effect === 'Deny') { if (s.Condition) condDeny = true; else deny = deny || tag; }
      else if (s.Condition) idCond = true;
      else allow = true;
    }
  });
  let boundaryOk = true;
  let boundaryCond = false;
  if (entry?.permissionBoundary) {
    const hits = [];
    scanDoc(entry.permissionBoundary, 'boundary', action, resource, hits);
    boundaryOk = false;
    for (const { s, tag } of hits) {
      if (s.Effect === 'Deny') { if (s.Condition) condDeny = true; else deny = deny || tag; }
      else if (s.Condition) boundaryCond = true;
      else boundaryOk = true;
    }
  }
  const grant = allow && boundaryOk;
  const condAllow = !grant && (allow || idCond) && (boundaryOk || boundaryCond);
  return { deny, grant, condAllow, condDeny, boundaryBlocks: allow && !boundaryOk && !boundaryCond };
}

// Conditional statements can never satisfy an expectation: a would-be deny with a possible conditional grant, or a would-be allow
// with a possible conditional block, becomes indeterminate.
function settle(base, t) {
  if (base.decision === 'deny' && t.condAllow) return { decision: 'indeterminate', reasons: [...base.reasons, 'conditional-allow-may-grant'] };
  if (base.decision === 'allow' && t.condDeny) return { decision: 'indeterminate', reasons: [...base.reasons, 'conditional-deny-may-not-apply'] };
  return base;
}

// A request containing * or ? is a pattern, not a single request. Policy statements are matched by globbing the POLICY pattern against
// the request string, so a would-be grant on a concrete name inside the pattern is invisible. Not modelled: never satisfies an expectation.
const isPattern = (v) => /[*?]/.test(v);

export function evaluateRequest(policies, { principal, action, resource }) {
  if (isPattern(action) || isPattern(resource)) return { decision: 'indeterminate', reasons: ['wildcard-request-not-modelled'] };
  const reasons = [];
  const entry = policies.principals[principal];
  const callerArn = roleArn(policies, principal);
  const idv = identityVerdict(entry, action, resource);
  if (idv.deny) return { decision: 'deny', reasons: [`explicit-deny:${idv.deny}`] };
  if (idv.boundaryBlocks) reasons.push('boundary-no-allow');
  const t = { condAllow: idv.condAllow, condDeny: idv.condDeny };
  const rps = arr(policies.resourcePolicies).filter((r) => globMatch(r.resource, resource, false));
  let direct = false;
  let account = false;
  for (const [ri, r] of rps.entries()) {
    const hits = [];
    scanDoc(r.policy, `resource[${ri}]`, action, resource, hits);
    for (const { s, tag } of hits) {
      const pm = principalMatch(s.Principal, callerArn, policies.account);
      if (!pm) continue;
      if (s.Effect === 'Deny') {
        if (s.Condition) { t.condDeny = true; continue; }
        return { decision: 'deny', reasons: [`explicit-deny:${tag}`] };
      }
      if (s.Condition) { t.condAllow = true; continue; }
      if (pm === 'direct') direct = true; else account = true;
    }
  }
  const isKmsKey = /^kms:/i.test(action) && /^arn:aws:kms:/.test(resource);
  if (isKmsKey) {
    const keyPolicies = rps.filter((r) => r.kind === 'kms-key');
    if (!keyPolicies.length) return { decision: 'indeterminate', reasons: [...reasons, 'kms-key-policy-not-supplied'] };
    if (direct || (account && idv.grant)) return settle({ decision: 'allow', reasons: [direct ? 'key-policy-direct' : 'key-policy-root-delegation+identity'] }, t);
    return settle({ decision: 'deny', reasons: [...reasons, 'no-key-policy-grant'] }, t);
  }
  if (idv.grant) return settle({ decision: 'allow', reasons: ['identity-allow'] }, t);
  if (direct) return settle({ decision: 'allow', reasons: ['resource-policy-direct'] }, t);
  return settle({ decision: 'deny', reasons: [...reasons, 'no-allow'] }, t);
}

export function evaluateAssume(policies, { principal, target }) {
  const callerArn = roleArn(policies, principal);
  const targetArn = roleArn(policies, target);
  const reasons = [];
  const caller = policies.principals[principal];
  const idv = caller ? identityVerdict(caller, 'sts:AssumeRole', targetArn) : { deny: null, grant: false, condAllow: false, condDeny: false, boundaryBlocks: false };
  if (idv.deny) return { decision: 'deny', reasons: [`explicit-deny:${idv.deny}`] };
  if (idv.boundaryBlocks) reasons.push('boundary-no-allow');
  const t = { condAllow: idv.condAllow, condDeny: idv.condDeny };
  let direct = false;
  let account = false;
  const hits = [];
  scanDoc(policies.principals[target]?.trustPolicy, 'trust', 'sts:AssumeRole', targetArn, hits);
  for (const { s, tag } of hits) {
    const pm = principalMatch(s.Principal, callerArn, policies.account);
    if (!pm) continue;
    if (s.Effect === 'Deny') {
      if (s.Condition) { t.condDeny = true; continue; }
      return { decision: 'deny', reasons: [`explicit-deny:${tag}`] };
    }
    if (s.Condition) { t.condAllow = true; continue; }
    if (pm === 'direct') direct = true; else account = true;
  }
  if (direct) return settle({ decision: 'allow', reasons: ['trust-names-caller'] }, t);
  if (account && idv.grant) return settle({ decision: 'allow', reasons: ['trust-account+identity-allow'] }, t);
  return settle({ decision: 'deny', reasons: [...reasons, account ? 'no-identity-allow' : 'not-in-trust-policy'] }, t);
}

export function runProbe(policies, expectations) {
  if (SECRET_RE.test(JSON.stringify(policies ?? null)) || SECRET_RE.test(JSON.stringify(expectations ?? null))) {
    bad('input contains secret-looking material; export names and policy documents only');
  }
  validate(policies, expectations);
  const results = expectations.map((e) => {
    const r = e.kind === 'assume' ? evaluateAssume(policies, e) : evaluateRequest(policies, e);
    return {
      id: e.id, principal: e.principal, action: e.kind === 'assume' ? 'sts:AssumeRole' : e.action,
      resource: e.kind === 'assume' ? e.target : e.resource, category: e.category || null,
      expect: e.expect, actual: r.decision, reasons: r.reasons, pass: r.decision === e.expect,
    };
  });
  return { ok: results.every((x) => x.pass), results };
}

function readJson(path, label) {
  let text;
  try { text = readFileSync(path, 'utf8'); } catch { bad(`${label}: cannot read file`); }
  try { return JSON.parse(text); } catch { bad(`${label}: not valid JSON`); }
}

export function main(argv) {
  const args = { json: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--policies') args.policies = argv[++i];
    else if (argv[i] === '--expectations') args.expectations = argv[++i];
    else if (argv[i] === '--json') args.json = true;
    else bad('unknown argument');
  }
  if (!args.policies || !args.expectations) bad('usage: --policies <file> --expectations <file> [--json]');
  const r = runProbe(readJson(args.policies, 'policies'), readJson(args.expectations, 'expectations'));
  if (args.json) {
    process.stdout.write(JSON.stringify({ ok: r.ok, model: 'offline-unverified', results: r.results }, null, 2) + '\n');
  } else {
    for (const x of r.results) {
      process.stdout.write(`${x.pass ? 'ok  ' : 'FAIL'} ${x.id} ${x.principal} ${x.action} ${x.resource} expected=${x.expect} actual=${x.actual} reasons=${x.reasons.join(',')}\n`);
    }
    const failed = r.results.filter((x) => !x.pass);
    process.stdout.write(r.ok
      ? `PASS agent-roles authz probe: ${r.results.length} expectations met (offline model, UNVERIFIED against live)\n`
      : `FAIL agent-roles authz probe: ${failed.length} of ${r.results.length} not met\n`);
  }
  return r.ok ? 0 : 1;
}

function isEntrypoint() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}

if (isEntrypoint()) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (e) {
    if (e instanceof ProbeInputError) { process.stderr.write(`ERROR agent-roles authz probe: ${e.message}\n`); process.exit(2); }
    process.stderr.write('ERROR agent-roles authz probe: internal error\n');
    process.exit(2);
  }
}
