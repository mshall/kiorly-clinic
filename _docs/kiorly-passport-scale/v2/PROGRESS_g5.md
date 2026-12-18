<!-- STATUS_BLOCK v1 -->
Agent: V2 g5 | Updated: 2026-12-18T02:00Z | Overall: 0% (0/35 rows)
DONE (merged/deployed/verified): - MERGED: marketplace PR 343 (b29484a8, 18 Dec 00:24Z); post-merge main (incl. g7 #345) re-verified locally: 433 unit suites green, 34 g5/inventory integration tests green
IN PROGRESS: - none. DEPLOYED_TEST at 49705e3e (health 200); P18-V2-R007 hosted shadow run BLOCKED on admin MFA session
PENDING: - merge PR 343 and verify build id (g5); - web/mobile UI for referrals and journey (DEFERRED, web owner); - flags needing founder gate: none new
BLOCKED: - P16-V2-R010 pharmacy inventory (kiorly-pharmacy adapter); - P16-V2-R007 per-visit travel store (g7/nursing)
<!-- /STATUS_BLOCK -->

# PASSPORT V2 g5 progress (sections 13, 16, 17, 18)

Marketplace worktree: /Users/shall/Documents/Peraonal/Work/kiorex-v2/_wt/v2-g5 (branch passport/v2-g5, PR mshall/kiorly-marketplace#343). Clinic docs worktree: _wt/v2-g5-clinic (branch passport/v2-g5-clinic). Migration prefix 20271218500000. Resume: `cd _wt/v2-g5 && git fetch && git merge origin/main && npm run openapi:export -w apps/api && node scripts/naming-inventory.mjs && node scripts/naming-gate.mjs`; tests: `TEST_DATABASE_URL=<private pg> npx jest --selectProjects integration --runInBand --testPathPatterns passport-v2-g5`.

## Reconciliation (parent, existing, delta, owner)
| Section | Parent | Existing | Delta (g5) | Owner |
|---|---|---|---|---|
| 13 | ps-05 s13 service requests (11 states) | service-request-core and service | 16-state referral table, ack vs delivery, re-route, correction, withdrawal; PARENT_STATE_MAP | g5 (extends ps-05) |
| 16 | ps-05 s10 unified booking | booking-core, atomic reserve, waitlist, expiry, payment callback | requirement templates, aligned multi-resource plan, reconnect and stale, earliest and same-day, DST day | g5 |
| 17 | ps-05 booking, ps-02 identity | nothing for anonymous journeys | journey store, resume, bind, revalidate | g5 |
| 18 | ps-07 s23 launch machine | launch-core, launch.service | mode view, overlay, most-restrictive, shadow world, proof | g5 (one export line added to passport-scale-public) |

## Acceptance rows
Condensed columns. Expected persisted result is the rows named in the test; actual result: test passes on 18 Dec 2026 against a private local Postgres (FIXTURE_TESTED, not hosted). Rollback for all: revert the PR; tables are additive and unused when the env switches are off.

| ID | Parent | Actor | Precondition | Risk | Expected | Source | Status | Test |
|---|---|---|---|---|---|---|---|---|
| P13-V2-R001 | s13 / ps-05 service-request-core | Issuer clinician | Valid kind, minimum payload | Duplicate order | Issue idempotent on order key; PAYLOAD_NOT_MINIMUM refused | referral-core.ts, referral.service.ts issue | FIXTURE_TESTED | int: duplicate order (3 concurrent -> 1 row) |
| P13-V2-R002 | s13 transition table | All actors | Any state | Wrong actor or illegal edge | 16 states, per-edge actors and guards; exhaustive state x target x actor test | referral-core.ts TABLE | FIXTURE_TESTED | unit referral-core |
| P13-V2-R003 | s13 patient-led sharing | Patient / issuer staff | Participating recipient | Hidden steering | Patient-confirmed selection; financial interest disclosed; non-participating refused | referral.service.ts share | FIXTURE_TESTED | int: sharing needs participating recipient and disclosure |
| P13-V2-R004 | s13 ack vs delivery | Transport / issuer clinician | Result available | False assurance | DELIVERED needs transport receipt; ACKNOWLEDGED only by a named clinician of the issuer after delivery | referral-core.ts, referral.service.ts | FIXTURE_TESTED | int: delivery receipt is not acknowledgement |
| P13-V2-R005 | s13 re-routing | Patient / issuer | Refusal | Double work or billing | Reassign to a new recipient only; refused recipient not retried; refused once work started; prior claim voided | referral.service.ts | FIXTURE_TESTED | int: refusal then re-routing; work started |
| P13-V2-R006 | s13 duplicate callback | Messaging | Receipt twice or out of order | Wrong state | Duplicate and superseded revision ignored | decideCallback | FIXTURE_TESTED | int + unit callbacks |
| P13-V2-R007 | s13 correction after ack | Recipient | ACKNOWLEDGED | Stale ack | New revision reopens RESULT_AVAILABLE, resets delivery and ack, no new billable | recipientAct correct | FIXTURE_TESTED | int: correction after acknowledgement |
| P13-V2-R008 | s13 consent withdrawal | Patient | Any non-terminal | Disclosure after withdrawal | Pre-result CANCELED; post-result CLOSED; recipient 404; delivery stops; no recall claim | planWithdrawal, withdraw | FIXTURE_TESTED | int: consent withdrawal (service + HTTP) |
| P13-V2-R009 | s13 timeout and recovery | System | Overdue state | Stalled loop | EXPIRE or one ESCALATE event naming accountable owner | overdue(), sweep | FIXTURE_TESTED | int: timers |
| P13-V2-R010 | s13 billing | Recipient | Completed | Double billing | One unvoided billable per referral | planBilling, recordBillable | FIXTURE_TESTED | int: refusal and correction billing |
| P13-V2-R011 | s13 concurrency | Recipient | Simultaneous accept and reject | Lost update | Optimistic version; exactly one wins | move() | FIXTURE_TESTED | int: simultaneous accepts |
| P13-V2-R012 | s13 patient and provider screens | Patient / provider | - | No UI | API only in this PR; web and mobile screens not built | - | DEFERRED | owner web/mobile |
| P16-V2-R001 | s16 / ps-05 booking | Patient / provider | Org has slots | Half hold | Clinician and room held together via existing atomic reserve; one reservation; HoldGroup row | resource.service.ts hold | FIXTURE_TESTED | int: clinician and room held together |
| P16-V2-R002 | s16 partial failure | Patient | Room full | Stranded reservation | Nothing held; failed role and code, alternatives returned | planHold, hold | FIXTURE_TESTED | int: partial resource failure |
| P16-V2-R003 | s16 last capacity race | Direct vs Marketplace | One bundle left | Double sale | Exactly one of 4 origins wins; no over-reserve | guarded UPDATE in reserve | FIXTURE_TESTED | int: lost race / competition |
| P16-V2-R004 | s16 idempotency | Patient | Same key | Duplicate sale | Replay returns original; different request conflicts | hold() | FIXTURE_TESTED | int: replay |
| P16-V2-R005 | s16 verticals | Radiology / Nursing | Profiles | Wrong skill or area | Technician skill, nurse skill and area enforced; variable duration spans slots | REQUIREMENTS, setProfile | FIXTURE_TESTED | int: variable duration and skills |
| P16-V2-R006 | s16 DST | - | DST day | Wrong day length | Local day 23 or 25 h, absolute durations; ps-05 slot generation reused | localDayOf, endOf | FIXTURE_TESTED | unit resource-core |
| P16-V2-R007 | s16 travel conflict | Nursing | Visit areas | Overbooked travel | Pure travelConflict built; per-visit area not stored | travelConflict | DEFERRED | owner g7/nursing adapter |
| P16-V2-R008 | s16 cancel recovery and payment after expiry | Patient | Hold expired | Stranded or duplicate | Cancel frees once and offers waitlist; late payment refund due when taken | ps-05 booking.service reused | FIXTURE_TESTED | int: cancellation, payment after expiry |
| P16-V2-R009 | s16 reconnection and stale | Client | Offline | Showing a taken slot | reconcile marks TAKEN, BLOCKED, PAST, STALE_UNVERIFIED | reconcileShown | FIXTURE_TESTED | int: reconnection |
| P16-V2-R010 | s16 pharmacy inventory and prep | Pharmacy | Stock | Oversell | Pure reserveInventory and prepEstimate; marketplace has no inventory table | resource-core.ts | BLOCKED | owner kiorly-pharmacy adapter via g1 SDK |
| P17-V2-R001 | s17 snapshot | Visitor | - | PHI or identity in store | Allow-list only; extra fields refused | validateSnapshot | FIXTURE_TESTED | unit + int anonymous HTTP |
| P17-V2-R002 | s17 secure resume | Visitor | Two devices | Token theft | Secret in URL fragment, proof, hashed storage, session rotation, lockout after 5 | journey.service.ts | FIXTURE_TESTED | int: cross-device resume |
| P17-V2-R003 | s17 bind and other profile | Patient | Bound journey | Wrong profile | Bind only on confirmation; other user or anonymous refused; bind rotates session | decideBind, resume | FIXTURE_TESTED | int: different returning user |
| P17-V2-R004 | s17 back, language, interruption | Visitor | - | Lost or overwritten state | Revision check; locale change keeps quote; verification pending | decideUpdate | FIXTURE_TESTED | int: back button |
| P17-V2-R005 | s17 revalidation | Patient | Commit | Stale quote | Price, slot, plan, patient revalidated; reasons and alternatives; no silent charge | revalidate, commit | FIXTURE_TESTED | int: commit revalidates |
| P17-V2-R006 | s17 web UI and browser storage proof | Visitor | - | Sensitive storage | Policy constant only; no UI; browser behaviour not verified | STORAGE_POLICY | DEFERRED | owner web |
| P18-V2-R001 | s18 modes to launch states | Ops | - | Second state machine | 8 modes map to launch-core states plus overlay bit | modeOf | FIXTURE_TESTED | unit shadow-core |
| P18-V2-R002 | s18 one transition table | Ops | - | Rule drift | modeTransition delegates to checkTransition; 56-pair table generated | modeTransitionTable | FIXTURE_TESTED | unit + int table route |
| P18-V2-R003 | s18 readiness separate | Ops | - | Score drives mode | modeView returns mode and readiness side by side | modeView | FIXTURE_TESTED | unit + int |
| P18-V2-R004 | s18 most restrictive scope | Ops | Scopes with branch and product | Wrong exposure | resolveMostRestrictive across all dims; ps-07 gate itself unchanged | resolveMostRestrictive | FIXTURE_TESTED | unit + int resolve |
| P18-V2-R005 | s18 isolated shadow world | Super admin | TEST only | Live contamination | In-memory synthetic world; LiveGuard calls 0; live table counts unchanged; synthetic sink only; no public index or reviews | exerciseShadow, shadow.service run | FIXTURE_TESTED | unit + int zero live mutations |
| P18-V2-R006 | s18 pause and rollback | Ops | - | Care stopped | Pause closes acquisition only; obligations open; rollback needs no second person; resume needs requalification | pauseMatrix, modeTransition | FIXTURE_TESTED | unit |
| P18-V2-R007 | s18 hosted TEST run | Ops | Deployed TEST | - | Merged and deployed (kx-test at 49705e3e, health/ready 200) | - | BLOCKED | POST /api/v1/admin/passport-v2/shadow/runs needs an admin session (privileged MFA step-up); unauthenticated POST via app.test host returns 403 from the CDN. No credentials entered. Owner: operator with admin session runs it once; synthetic only |

## Not verified or deferred
- Everything is FIXTURE_TESTED locally. Nothing is MERGED, DEPLOYED_TEST or VERIFIED_TEST yet.
- The shadow proof compares live-table counts before and after in one process; concurrent live traffic in a shared TEST database would show as a change.
- No user-facing strings were added (API codes only), so ar/en/fr/es copy, RTL and accessibility checks apply only once UI exists.
- ps-07's own gate still uses narrower-override; V2 most-restrictive is exposed only by /admin/passport-v2/shadow/resolve. Rewiring the gate needs the ps-07 owner.
