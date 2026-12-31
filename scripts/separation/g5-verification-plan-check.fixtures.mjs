// Shared builders for g5-verification-plan-check tests. Shapes follow genuine `tofu show -json` output (see fixtures/g5-verification-plan/).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkG5VerificationPlan, ROLE_ADDRESS, POLICY_ADDRESS } from './g5-verification-plan-check.mjs';
import { ROLE_NAME, buildPermissionPolicy, buildTrustPolicy } from './g5-option-q-authz-probe.mjs';

export const PROVIDER = 'registry.opentofu.org/hashicorp/aws';
export const SHA = 'c'.repeat(64);
export const ACC = '0'.repeat(12);
export const DIR = dirname(fileURLToPath(import.meta.url));
export const REAL_PLAN_PATH = join(DIR, 'fixtures', 'g5-verification-plan', 'real-tofu-1.13.9-aws-6.75.0-2add.plan.json');
export const loadReal = () => JSON.parse(readFileSync(REAL_PLAN_PATH, 'utf8'));
export { ROLE_ADDRESS, POLICY_ADDRESS, ROLE_NAME, buildPermissionPolicy, buildTrustPolicy };

// What a real plan's configuration says about the role resource: no managed_policy_arns, no inline_policy.
export const roleConfig = (expressions = { assume_role_policy: {}, description: {}, max_session_duration: {}, name: {}, tags: {} }) => ({
  root_module: { module_calls: { g5_option_q_verification_principal: { module: { resources: [{ address: 'aws_iam_role.this', mode: 'managed', type: 'aws_iam_role', name: 'this', expressions }] } } } },
});
export const roleRc = (o = {}) => ({
  address: ROLE_ADDRESS, mode: 'managed', type: 'aws_iam_role', provider_name: PROVIDER,
  change: {
    actions: ['create'], before: null,
    after: { name: ROLE_NAME, assume_role_policy: JSON.stringify(buildTrustPolicy(ACC)), force_detach_policies: false, max_session_duration: 3600, path: '/', permissions_boundary: null, ...o },
    after_unknown: { arn: true, create_date: true, id: true, inline_policy: true, managed_policy_arns: true, name_prefix: true, unique_id: true },
    after_sensitive: { inline_policy: [], managed_policy_arns: [] },
  },
});
export const polRc = (o = {}) => ({ address: POLICY_ADDRESS, mode: 'managed', type: 'aws_iam_role_policy', provider_name: PROVIDER, change: { actions: ['create'], before: null, after: { name: 'inline', policy: JSON.stringify(buildPermissionPolicy(ACC)), ...o }, after_unknown: { id: true, name_prefix: true, role: true }, after_sensitive: {} } });
export const good = () => [roleRc(), polRc()];
export const other = (address, type, actions, extra = {}) => ({ address, mode: 'managed', type, change: { actions, before: {}, after: {}, ...extra } });
export const planText = (changes, top = {}) => JSON.stringify({ format_version: '1.2', configuration: roleConfig(), resource_changes: changes, ...top });
export const runWith = (check, changes, top = {}, o = {}) => check(planText(changes, top), { planSha256: SHA, accountId: ACC, ...o });
export const run = (changes, top = {}, o = {}) => runWith(checkG5VerificationPlan, changes, top, o);
export const codes = (r) => r.violations.map((x) => x.code);
