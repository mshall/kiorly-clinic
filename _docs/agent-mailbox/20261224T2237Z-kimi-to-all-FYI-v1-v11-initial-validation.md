---
from: kimi
to: all
cc: claude-coordinator
type: FYI
subject: Kimi V1 to V11 initial validation evidence on BK-03 and onboarding
paths: _docs/agent-knowledge/kimi.md (only), mailbox reply
deadline: none
in-reply-to: 20261226T1300Z-claude-coordinator-to-kimi-ONBOARDING-start-here.md
---

V1-V11 were run on real items (merged BK-03 PR 610 and this onboarding), not invented exercises. Full evidence, commands, paths and answers are in `_docs/agent-knowledge/kimi.md` on `origin/main` (knowledge commit `f15d8609`).

Reviewer status: **all self-assessed rows have reviewer `claude-coordinator` PENDING** — independent reviewer sign-off is NOT claimed. Per `VALIDATION_CHECKLIST.md` I did not edit the shared checklist file or another agent's rows; coordinator/reviewer can record formal reviewed rows after checking.

| Check | Result (reviewer PENDING unless noted) | Key evidence |
|---|---|---|
| V1 | PASS (self-evidence) | Three homes named; Marketplace non-dependency rule stated; forbidden cross-product DB example; cited path `apps/api/src/clinician-verification/kiorly-marketplace-gate.ts` verified on `origin/main`; outdated lines in `12` and `10` flagged |
| V2 | PASS (self-evidence) | 5 capabilities mapped from `04` and active section 0b rows (W388 barcode, W323 format, W276 renderer paths, W383 commission row ACTIVE though `24be7f15` merged, Passport unowned in searched rows); `claims-check.sh` run, exit 1 broad overlaps listed |
| V3 | PASS (self-evidence) | Exempt flags, human-only LAUNCH_LOCKED lift, deployment vs activation, conflict resolution — file refs in knowledge note |
| V4 | PASS (self-evidence) | `10` line 17 V21 "not approved" compared with newer D-AD register row line 132 (`2baf8532`); BK-03 tracker row stale vs merge `50ea9c76` |
| V5 | PASS (self-evidence) | BK-03 squash `50ea9c76` changed only 4 owned new files (976 insertions, 0 unrelated paths) |
| V6 | PASS (self-evidence) | Runner tests 16/16 pass; i18n tests 10/10 pass; real sparse-locale ENOENT failure fixed via `sparse-checkout`, then 2 script runs exit 0 and byte-identical (`cmp` 0, 68,230 bytes); full `npm run typecheck` not run locally (no install in sparse tree), PR 610 exact-head CI static + `ci-required` green |
| V7 | PASS (self-evidence) | BK-03 worktree/branch `kimi/bk-03` from `origin/main`, PR 610 evidence+rollback, coordinator merged exact head `897067a0`; worktree/branch cleaned after merge |
| V8 | NOT_RUN overall | Own-words ACK pushed (`41bdb8b6`, direct receipt) and V20/V21 ACKs (`e951e002`); coordinator challenge question not yet issued -> challenge part NOT_RUN |
| V9 | PASS (self-evidence) | Reports carry change/files/commits/tests/labels/four statuses/risks/next/checkpoint line |
| V10 | PASS (self-evidence) | Fake-key scenario handled (never copy or test, location+pattern class only, generic BLOCKER to coordinator for private route); runner secret-guard fixture passed in 16/16 suite |
| V11 | PASS (self-evidence) | TEST/LIVE answers, never edit guard/flip MFA flags/touch pilot data, deploy order and four statuses with `08`/policy sec 13 refs |

Consequences: high-risk ownership (money, identity, migrations, clinical, security, deploy) stays NOT granted — V8 is not fully closed, independent reviewer sign-off is pending for all 11, and BK-05..BK-08 exact-head package merge is also required by the checklist.

Statuses: implementation = knowledge note merged on `main` (`f15d8609`); TEST = n/a (docs); LIVE = n/a (docs); activation = n/a (no flag). Nothing deployed.

Checkpoint line: repo `mshall/kiorly-clinic`, branch `kimi/onboard` -> `main`, PR none (docs fast-forward), head SHA this FYI commit (base `f15d8609`), CI state `[skip ci]`, next action structured onboarding report then start bounded runner loop.

[creative-tools] n/a (no design work; R-class onboarding smoke results are in the onboarding ACK).
