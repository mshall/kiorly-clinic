# Enterprise organization (provider-owned UI + policy enforcement)

Status: **BUILT / FIXTURE_TESTED** (unit + one DB integration suite on CI). Flag `clinic.enterprise_org` stays **OFF by default**. This is a provider (clinic) feature, not a Control Center feature. No AI.

## What exists

| Layer | Where |
|-------|-------|
| Data | `OrgStructureNode`, `EnterprisePolicy` / `EnterprisePolicyVersion`, `EnterpriseApprovalRequest` (additive migration `20271214200000_enterprise_org_policy`) |
| API | `apps/api/src/enterprise-org` (`/api/v1/enterprise-org/*`), entitlement `enterprise_org` (Enterprise plan) |
| Web | `apps/web/src/features/enterprise-org` — route **`/organization/enterprise`** (sidebar link "Enterprise organization", shown only when the plan has `enterprise_org`) |
| i18n | `enterpriseOrg.*` in `en.json` and `ar.json` |

## Web UI (route `/organization/enterprise`)

Tabs: **Overview** (mode, org tree, existing clinics), **Structure** (add holding / group / legal entity / branch / department under a valid parent; a branch can link an existing clinic), **Policies** (list, version history, publish an approval-threshold version with an effective date and optional branch/entity scope), **Approvals** (list + status filter, request, approve/reject).

States:
- No `enterprise_org` entitlement (API 402 `PLAN_UPGRADE_REQUIRED`) -> "Enterprise plan required" panel. Nothing else is rendered.
- Entitled but flag OFF (`status.enabled === false` or 403 `FEATURE_DISABLED`) -> "not enabled for your organization" panel.
- Role gating mirrors the API: structure writes = owner / group admin / group supervisor; publish policy = owner / group admin; resolve approvals = owner / group admin / branch manager / finance officer (never the requester). The API stays the authority.

## Policy enforcement hook: refunds

`PatientMoneyService.createRefund` (the only place a patient refund is created) calls `EnterpriseOrgService.enforcedRefundThresholdMinor(tenantId, clinicId)`:

1. Returns `null` (legacy behavior, zero extra queries beyond entitlement/flag lookup) unless the tenant has `enterprise_org` **and** `clinic.enterprise_org` is ON.
2. Otherwise resolves the published `APPROVAL_THRESHOLDS` policy for the refund's clinic through `policy-resolution.core` (branch over entity over org-wide, effective-dated) and returns `refundAmountMinor`.
3. `effectiveRefundThreshold` (`refund-policy.core.ts`) converts minor to major units by currency (2/3/0 decimals) and takes the **lower** of the market-pack `refundApprovalThreshold` and the policy value. A policy can only **tighten** the market limit, never loosen it.
4. A refund above the effective threshold by a non-approver goes to `PENDING_APPROVAL` (existing two-person flow). The `REFUND_REQUESTED` / `REFUND_COMPLETED` audit metadata now records `thresholdSource` (`market` | `enterprise_policy`).

Not changed: approvers still complete their own refunds unless `refundSecondApproverAlways` is set; no schema change; no new refund state.

Tests: `enterprise-org/refund-policy.node.test.ts` (core, resolver, flag/entitlement no-op, wiring), `enterprise-org/refund-policy.integration.test.ts` (real DB: stricter policy forces approval and is audited; looser policy cannot raise the limit), `features/enterprise-org/enterprise-org-model.node.test.ts` (UI gating, parent rules, threshold form, active version), locale parity.

## Enabling for a synthetic TEST tenant only

Do **not** enable globally or on `main`/live organizations (Dr Ahmed Shall Group stays untouched).

1. Use a synthetic organization on the AWS TEST (or local) stack, never real PHI.
2. Give it the Enterprise plan entitlement: change plan under Platform -> Organizations, or add a `TenantEntitlementOverride` for `enterprise_org` on that tenant only.
3. Turn the flag on for that tenant only: Admin -> Organization & settings -> Organization feature flags -> `clinic.enterprise_org` (`PATCH /api/v1/admin/tenant-feature-flags/clinic.enterprise_org` with `{ "enabled": true }`). The global and market layers stay OFF-by-default; the org override is the only switch.
4. As owner/group admin open `/organization/enterprise`: add a legal entity and a branch (link the clinic), publish an approval-thresholds policy (e.g. refund `50000` minor = 500.00), then refund above that amount as a receptionist: the refund waits for an approver.
5. To revert: set the tenant flag back to off (existing structure/policy rows are kept; refunds immediately return to the market threshold).

## Follow-ups not done

- Policies cover discount / refund / PO thresholds only; the discount and PO checks are not yet wired into invoicing / purchasing (refund is the enforced path).
- No node rename/disable and no policy draft/unpublish endpoints exist yet (API additions needed).
- Policy amounts are in minor units without a currency (org-wide); a per-currency policy is a later design.
- `clinic.enterprise_org` still has no contracts-catalogue key.
