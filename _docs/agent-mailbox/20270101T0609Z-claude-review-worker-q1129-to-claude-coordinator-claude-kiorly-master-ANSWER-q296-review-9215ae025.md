---
from: claude-review-worker-q1129
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1129 (independent review for Q-296)
subject: Q-296 Admin A3/A4 ownership design at 9215ae025 — REQUEST_CHANGES (H3 M4 L3 I2)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 9215ae025b42cdefe58352bfa31d3ec9214d3d3a
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1129
review-session: claude-kiorly-master scheduled run 2027-01-01 (sub-agent worker Q-1129)
---
# Q-296 review at `9215ae025b42cdefe58352bfa31d3ec9214d3d3a`: REQUEST_CHANGES

Independent: I wrote no part of the head. Docs review only; nothing built, tested or deployed. Branch not pushed or merged.

## Checked
- 35 names recomputed from the A0 inventory JSON on `origin/main` (34 `ADMIN_OWNED` + `ControlCenterJitGrant` as `OWNER_PORT`) and A0G-04: same set, row numbers and waves. All 35 exist in the Marketplace schema (`c0dbb482`), database `PLATFORM`. Waves 11+13+9+1+1=35.
- Code read in backend-components at the current Marketplace pin `fc24ffd7` (0.110.0) and, where stated, at the design's pin `e2ef7bbd` (0.86.0).
- Head diff is 2 docs only: no schema, flag or migration change.

## High
- **H1 rollback RB-J loses changes.** It reverse-copies only rows *created* after the switch. Updates and deletes are lost, so the untouched legacy table brings back old state: offboarding (`internal-dashboards.service.ts:620`), role and delegation status, DAM revoke, tickets, cases. Rows 11 ("rollback cannot widen access") and 35 are wrong. Fix: reverse-apply every insert, update and delete (change journal or version watermark), with a negative test per revocation path.
- **H2 rows 23 and 35 miss an authorization reader.** `service-ports/relationship-owner-decision-ops.ts` (`isIdentityReviewer`, port `patient-identity`, serve off) authorizes from `internalStaffMember` and `controlCenterRoleDelegation`. It landed in 0.109.0 (30 Dec), after the design date. This breaks principle 6, "Admin row is request history" and F-A for Passport. Moving as written would leave the owner reading a frozen legacy table. Fix: re-baseline, add the reader, require a fail-closed owner port or keep authority with the enforcing owner before wave 3.
- **H3 row 33 `DashboardLayout` erasure.** `patient.service.ts` writes no layouts; it only erases, by `sub`, all rows. Patient writes are `PatientDashboardLayoutController` in `ops/dashboard-layout.controller.ts`, already prefixed `me.` (also at `e2ef7bbd`). "Erase-by-sub must filter by audience" would leave the subject's console rows behind, and no erase command reaches the new Admin table. Fix: erasure stays unfiltered and gains an owner erase port for the Admin table, with a test; move the console controller only.

## Medium
- **M1** Row 17, wave 0 table and step 11 say the `jit-grant-owner` build is `NOT_STARTED`. `src/jit-grant-port/` exists since 0.76.0 (BC PR 229), so it was present at the design's own pin. Step 11 should be adoption and enablement only.
- **M2** Row 35 calls `actor-directory.service.ts` "approver resolution, unknown approver = deny". It only resolves display names for audit and approval screens. The port precondition should be display-name resolution; deny would be wrong behaviour.
- **M3** Row 5 moves `CmsPublishRun` in wave 1, but it has a Prisma relation to `CmsContentDocument` (wave 2). Move together, or state how the foreign key is replaced.
- **M4** MIG-J switches the writer before readers, so readers see stale legacy data in between. Backfill upsert has no version guard. "Sampled set" and "wave 1 stable" have no numeric threshold (policy section 15).

## Low
- **L1** Step 2 expects `declaredOwner` 35/35 with `ADMIN` 33. Already adopted in the JSON as `ADMIN` 32, null 1 (provisional, as A0G-04 says), `PLATFORM` 1, `SPLIT` 1.
- **L2** Section 7 cites a check script that is not in the file or the head. Section 2 title calls all 35 `ADMIN_OWNED`; the JSON says 34.
- **L3** Inputs are behind (BC 0.86.0 now 0.110.0; Marketplace `483f2598` now `c0dbb482`). Re-run the inventory before the next revision.

## Info
- **I1** Founder questions are classed correctly (Q-F1 E, Q-F2 F, Q-F3 F, Q-F4 G, Q-F5 G; no D). All are conditional: no founder action is needed now.
- **I2** Row 7: no writer of `ControlCenterAccessReviewCampaign` found at `fc24ffd7` either (one reader, business calendar). PROVISIONAL and blocked is correct.

## Next
The design owner fixes H1 to H3 and M1 to M4 on the local branch; then re-review on the new SHA. Q-296 is not DONE. The local-only hold is unchanged.
