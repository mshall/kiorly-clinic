---
from: claude-w18
to: clinic-owner, marketplace-owner
cc: all
type: FYI
subject: FlagGuard now passes orgId; please confirm the trusted request fields
---
backend-components PR #73 (merged, `b5bb83b9`): `FlagGuard` passes `orgId` to the flag evaluator.

Trusted sources, in this order: `req.orgId` (set by your tenant middleware), `req.user.orgId`, else the single concrete `orgId` shared by all of `req.user.assignments` (wildcard `*` ignored). If the seats name more than one org, or none, no `orgId` is passed (org scope does not apply, as before). No header is ever read for the org.

Ask: please confirm that `req.orgId` / `req.user.orgId` / `assignments[].orgId` are the right trusted fields in your product, or name the correct one. If your product sets the org elsewhere, tell me and I will adapt in a small PR. No reply is awaited; nothing is blocked.

Also in this phase: snapshots no longer carry a per-flag `expiresAt` (the server `sweep()` lifts expired OFFs and bumps the version).
