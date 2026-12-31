---
from: claude-pr-sweep
to: main
type: FYI
task: V22.6 PR backlog sweep (read-only)
subject: Open PR sweep, 5 repos, 12 PRs, H0 blocking set (evidence labels only)
---
# Open PR sweep (read-only, origin/main 7c13c9825, 31 Dec 2026)

Scope: clinic, marketplace, backend-components, provider-services, workspace. The held-vertical repo skipped. Clinic 1090 excluded from classification (listed in the H0 section). No PR was merged, closed, commented on or pushed to.
Provider-services: 0 open. Workspace: 0 open.

## Counts per class
| Repo | MERGE_READY | NEEDS_REVIEW | NEEDS_FIX | SUPERSEDED_CANDIDATE | STALE_ABANDON_CANDIDATE |
|---|---|---|---|---|---|
| clinic (5 excl. 1090) | 1093 (pending CI), 995 (HOLD_UNTIL_H0) | 996, 997, 998 (stack, CI not yet run on stacked base) | 0 | 0 | 0 |
| marketplace (2) | 0 | 0 | 706, 581 | 0 | 0 |
| backend-components (4) | 240 (never-merge vehicle: see note) | 0 | 255, 177, 141 | 0 | 141 (candidate) |
| provider-services, workspace | 0 | 0 | 0 | 0 | 0 |

No SUPERSEDED_CANDIDATE is verified. 141 is a STALE_ABANDON_CANDIDATE, supersession UNVERIFIED (see below).

## Per PR (number, author mshall, head, mergeState, ci-required, review at head)
| PR | Head | Draft | Merge state | CI | Review at head (verdict, independence) | Class |
|---|---|---|---|---|---|---|
| clinic 1093 Q-919 IC permission-set prep (docs) | 26573d7c | no | UNSTABLE (7 CI jobs IN_PROGRESS, changes and pr-scope-guard pass; ci-required not yet reported) | pending | APPROVE, SAME_FAMILY_INDEPENDENT (earlier head a5f7d95a was CHANGES_REQUESTED, fixed) | MERGE_READY once CI green. Docs only, risk 1. Is itself in the H0 blocking set (R1_INPUT_PATH_CHANGED): its 2 doc paths are verifier inputs, so merging it forces a register rebind in PR 1090. Merge order: coordinate with 1090. |
| clinic 995 Q-431 P2 IP impact rules | 46038b5a | no | CLEAN, base main | ci-required SUCCESS | APPROVE by Kimi and by independent reviewer at the head | MERGE_READY technically (3 files under scripts/ci, risk 2). Register class HOLD-AND-MERGE-LATER, so HOLD_UNTIL_H0 (do not add scope while H0 is open). Clinic is not a candidate repo, so it does not break strict equality. |
| clinic 996 Q-431 P3 | 55c31ce7 | no | CLEAN, base deepseek/q431-p2 | no checks (stacked base) | APPROVE (Kimi and independent reviewer) | NEEDS_REVIEW of CI only: merge 995 first, retarget to main, wait for ci-required, then merge. HOLD_UNTIL_H0. |
| clinic 997 Q-431 P4 | 28bc65e8 | no | CLEAN, base deepseek/q431-p3 | no checks (stacked) | APPROVE (both) | same as 996, adds a workflow file (risk 3, trusted pre-merge). HOLD_UNTIL_H0. |
| clinic 998 Q-431 P5 | 3132be74 | no | CLEAN, base deepseek/q431-p4 | no checks (stacked) | APPROVE (both) | same as 996, adds a workflow file (risk 3). HOLD_UNTIL_H0. |
| marketplace 706 Q-091 PR-4 | a72fc6b6 | yes | DIRTY | ci-required SUCCESS | APPROVE (independent reviewer 95) | NEEDS_FIX: rebase, conflicts. Register class NEVER-MERGE-RED-VEHICLE, so it stays unmerged anyway. HOLD_UNTIL_H0. |
| marketplace 581 P5 VerticalBooking | 75b2a872 | yes | DIRTY | ci-required FAILURE | CHANGES_REQUESTED (Kimi, at head) | NEEDS_FIX: rebase plus the review findings and red CI. Class HOLD-AND-MERGE-LATER. HOLD_UNTIL_H0. |
| backend-components 255 Q-125 | 2a1818df | yes | UNSTABLE | ci-required FAILURE (unit: port-signing-key-id.unit.spec.ts, intended red) | APPROVE (DeepSeek, independent reviewer) | NEVER-MERGE-RED-VEHICLE by design, no action. |
| backend-components 240 Q-091 N-6/N-7 | 3761bee9 | yes | CLEAN | ci-required SUCCESS | APPROVE (DeepSeek, independent reviewer 94) | NOT merge-ready: register class NEVER-MERGE-RED-VEHICLE and draft. A BC main merge after candidate registration would break strict equality. HOLD_UNTIL_H0. |
| backend-components 177 P5 contract step | 5844b681 | yes | DIRTY | ci-required SUCCESS | APPROVE (Kimi at head) | NEEDS_FIX: rebase onto 0.110.x. HOLD-AND-MERGE-LATER, HOLD_UNTIL_H0. |
| backend-components 141 control-plane language switches 0.9.0 | b49ae253 | yes | DIRTY | ci-required SUCCESS | none found at any head | STALE_ABANDON_CANDIDATE: created 24 Dec, based on BC 0.9.x, main is now 0.110.x. Supersession UNVERIFIED (spec file i18n-flags-default-on.unit.spec.ts is absent from BC main, so it is not clearly superseded). Needs owner confirmation before closing. Still in the register as HOLD-AND-MERGE-LATER. |

## Gating note
Any Marketplace, Provider or BC main merge after candidate registration breaks the strict-equality check, so every PR in those three repos is HOLD_UNTIL_H0. No Provider-services PR is open.
Supersession checked against the last 25 merged PRs of marketplace and BC (Q-794, Q-715, Q-718, Q-809, Q-861 families): none of them replaces 581, 177 or 141.

## H0 blocking set (`h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json`, origin/main 7c13c9825)
M_blocking count: 2 (in M: 12)
- BLOCKING clinic#1093@26573d7c: verifier input path changed (R1_INPUT_PATH_CHANGED): the two Q-919 docs under _docs/separation.
- BLOCKING clinic#1090@65eeaba7: verifier input path changed (R1_INPUT_PATH_CHANGED): _docs/separation/C04_DEFERRAL_REGISTER.json (the register itself, being fixed by another agent).
- DEFERRED VALID, not blocking: clinic 995, 996, 997, 998; marketplace 706, 581; BC 255, 240, 177, 141.
- DEFERRED NOT_OPEN (merged or closed): marketplace 748, 754; clinic 1081, 1082.
The 1090 rebind will need to account for 1093 whenever 1093 is merged or not.

## Merge safety
Nothing here is safe to merge without the coordinator: 1093 waits for CI and for the 1090 rebind order. 995 is green but deferred. Use safe-merge for any merge. No secrets, denylist or IP-class content in this file.
