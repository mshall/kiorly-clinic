# Multi-role users (FD-01)

| Status | Done (per-tab read/write grants; API + web on org modules: patients, encounters, appointments, operations, expenses, revenue, HR, reports, support, clinics) |
|--------|------|

## Model

- `User.role` — primary role (unchanged for legacy callers).
- `User.additionalRoles` — extra `UserRole[]` (default `[]`).
- `User.isTenantOwner` — exactly one `true` per tenant (ownership transfer, billing).

## API helpers

`apps/api/src/common/effective-roles.ts`: `effectiveRoles`, `hasRole`, `hasAnyRole`, `hasAnyRoleInSet`, `isTenantOwnerPrincipal`.

JWT/session payload includes `roles[]`, `additionalRoles`, `isTenantOwner`. Nav tabs = union of role presets (`TenantRoleNavTabsService.effectiveRoleNavTabKeysForPrincipal`).

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| `PATCH` | `/api/v1/admin/users/:id/roles` | `{ additionalRoles }` |
| `POST` | `/api/v1/admin/tenant/transfer-ownership` | `{ toUserId, mfaCode? }` |

## Tests

- `rbac-role-check.node.test.ts` — grep guard + owner-physician unit cases.
- `apps/web/e2e/owner-physician-flow.spec.ts` — E2E golden flow.

## Call center

- Default nav includes **encounters** (CRUD via nav-tab mutate) plus patients, appointments, operations, customer support.
- **Money visibility:** encounter / appointment fee amounts stay hidden unless a per-user override shows them (`user-money-visibility`; role default excludes `CALL_CENTER` from encounter money roles).

## Follow-ups

- Plan-based seat limits for additional roles (currently capped at 3 in API).
- Per-role nav tab grants when user holds multiple roles (today: union of tenant role presets).
## Capability authorization matrix (D-53)

`apps/api/src/auth/authorization-matrix.ts` is the authoritative register for the 12 role-gated capabilities tracked by the E02 golden table; `decideCapability(principal, capability, context?)` is the resolver.

- **Primary role** in the row's `primaryRoles` grants the capability.
- **Additional roles** grant a capability only when the row sets `additionalRoleAccess: "approved"`. The four GM-16 sensitive capabilities (`invoice.generate`, `operation.admin_edit_completed`, `employee.manage`, `employee.archive`) are `"primary-only"`, which is also the default for any row that omits the field.
- **Explicit denials** (`explicitDenials`) override every grant — primary role, approved additional role and the tenant-owner flag. `PLATFORM_SUPER_ADMIN` and `SALES_REP` are explicitly denied on every row.
- **Separation of duties** (`makerChecker`): `money.approve_refund` is maker-checker. Pass `{ requestedByUserId }` to `decideCapability` and the requester is denied on their own request (the engine's `NOT_SELF` rule); the live refund service keeps its own explicit self-approval check.
- **Fail-closed:** absent principal, unknown capability, cross-tenant subject (when `context.tenantId` is passed), ungranted role, non-approved additional role and maker-checker conflict are all denials.

Live helpers route through the matrix: `common/invoice-generate-roles.ts`, `operation-admin-roles.ts`, `employee-manage-roles.ts`, `org-clinical-delete-roles.ts`, `group-admin-role-policy.ts`, `billing/patient-money.ts` (`canApproveRefunds`, `canHandlePatientMoney`), `patient-identity/self-registration-access.ts` (`selfRegistrationRoleDefault`), and the `assertAdmin*` gates of integration clients, audit integrity and inbound DLQ. Every role × additional-role decision is unchanged from before the matrix (parity oracle: `apps/api/src/auth/authorization-matrix.node.test.ts`); the only difference is that a platform role explicitly denied on a row now also loses a primary-role, additional-role or tenant-owner grant.

Not routed through the matrix yet: nav-tab/module access, growth/marketing, mobile, billing-platform, support-access approval, clinic scope and other roles outside the E02 table; web-side role mirrors stay cosmetic, the API is authoritative.
