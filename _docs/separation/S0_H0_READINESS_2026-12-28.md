# S0 and H0 readiness, Marketplace separation (28 Dec 2026)

Status: ANALYSIS, docs only, INERT. No criterion is claimed MET. No TEST, LIVE, AWS or database action was taken. No window is granted by this file; the R8 TEST read window is SCHEDULED, NOT GRANTED, and only the coordinator can grant it.

Labels: MEASURED (command run for this file), CODE-READ (file on `origin/main` `b36ea4cbc` read today), ESTIMATE (judgement on a stated basis, not a promise), UNVERIFIED (not checked).

Sources: `COORDINATOR_RULING_R10_S0_INVALIDATION_2026-12-28.md`, `COORDINATOR_RULINGS_BATCH_2026-12-28.md` (R1, R4, R8), `CRITICAL_PATH_TO_CLOSURE_2026-12-28.md`, `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`, `_docs/agent-queue/WORK_QUEUE.md`, mailbox verdict files.

## 1. Closure verifier (MEASURED, 2026-12-28T17:27Z, manifest `ac4089e4694e`, read-only run)

- `summary: {"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}` and `VERDICT: NO_GO`.
- No criterion is NOT_MET; the reasons are `NO_EVIDENCE` for C01 to C03 and C05 to C15 (13 criteria, none recorded) and `BLOCKER_RECORDED` for C04.
- Candidate heads are unset (`candidate.repos.*.sha` null per CRITICAL_PATH, CODE-READ), so any record would also end `CANDIDATE_HEAD_UNSET` until S0 is registered.

## 2. Merged today on the critical path (stated by the requester, not re-verified here)

Clinic 948 (`7f679c79`, Q-476 verifier descendant check), 952 (`dd17a522`), 925 (`1579a3b6`), 943 (`aed6a939`); Marketplace 727 (`908d06ba`), 725 (`18d9cdbf`). Consequence (CODE-READ R1 line 51): `H0` may now be at or after Q-476.

## 3. Rules that decide the table (CODE-READ)

- R10 section 3: Clinic code under `scripts/separation/**` or `apps/api/prisma/**` merging after `H0` invalidates S0 and H0. Clinic `_docs/separation/**` must not land inside `H0..T`. Any other Clinic code path (`apps/`, `.github/`, `package*.json`, `infra/`) also invalidates (R1 point 2(b)).
- Marketplace, provider-services, backend-components: SHA-strict, any merge after S0 moves the head and forces a new S0. They do not move `H0`.
- Merge order before S0 (R10 section 4): Q-476 (done), R7 manifest rows, Clinic code PRs in C9 and C10 scope, Marketplace merges, provider PR 199 regenerated against the final Marketplace main, S0 re-record, H0 frozen.
- Never merge: backend-components 240, 235, 234 (red vehicles or drafts), Marketplace 706 and 581 (581 only after the P5a re-run passes).

## 4. Open PRs (MEASURED with `gh pr list`, 4 calls, plus local `git diff` of the Clinic PR heads)

"Trigger path" means touches `scripts/separation/**` or `apps/api/prisma/**` (Clinic only matters for H0). "Verdicts" come from mailbox file names and the verdict header of the few files read; anything not read is UNVERIFIED. CI is the count of finished check conclusions on the head.

### Clinic (`kiorly-clinic`)

| PR | Head | Trigger path | Other code outside docs | Verdicts missing (UNVERIFIED unless stated) | CI | Owner | Blocker |
|---|---|---|---|---|---|---|---|
| 954 Q-436 revoke jobs SELECT on PayWebhookInbox | `4a26a867` | YES (4 files under `scripts/separation`) | `infra/tofu` (2) | re-review requested from kimi at this head; no verdict file seen | SUCCESS 15 | deepseek | verdict; must merge before H0 |
| 955 Q-360/361/363 C5/C8 runbook gaps | `022391cc` | YES (3) | `infra/tofu` (3), `_docs/LLM_HANDOFF.md` | review requested from kimi, cursor, claude (17:00Z); no verdict seen | SUCCESS 14 | deepseek | verdict; must merge before H0 |
| 949 Q-378/527 restore-drill T-11 doc | `9c42d6a4` | YES (1) | `infra/tofu` (3) | claude APPROVE at `9c42d6a4` (CODE-READ); non-Claude second approval not found | CANCELLED 1, SUCCESS 14 (one cancelled run, re-run needed) | deepseek | second approval, CI re-run; before H0 |
| 945 Q-375 read-only uploads view | `dcc58df2` | YES (1) | `infra/tofu` (2) | claude APPROVE at `dcc58df2` (CODE-READ); second approval not found | SUCCESS 14 | deepseek | second approval; before H0 |
| 941 Q-503 C10 tenant-exclusion | `6d541f6c` | YES (4) | none | claude APPROVE was at `6d8b7a6c`, an OLDER head; cursor CHANGES_REQUESTED at `6d8b7a6c`; no verdict at `6d541f6c` seen | SUCCESS 12 | deepseek | re-review at current head by cursor and claude; before H0 |
| 917 Q-367 C9 fail closed on absent money tables | `5ccedb2c` | YES (2) | none | cursor APPROVE at `f186a85e` (older head); re-review requested at `5ccedb2c` | SUCCESS 11 | deepseek | exact-head cursor and independent verdicts; before H0 |
| 934 Q-428 C4 candidate head registration (DRAFT) | `b492761c` | YES (1) | none | review requested 13:15Z; no verdict seen | SUCCESS 11 | cursor | draft; needed for C4 registration; before H0 if it is to count |
| 970 Q-438 TEST host measurement (supersedes 953) | `19ad8a6e5fb8216433b115a49afe115463112750` | NO | none (docs plus mailbox) | claude CHANGES_REQUESTED at `533a61ea` (CODE-READ); delta re-review requested at `aecc2b2c` | no check results returned (UNVERIFIED) | deepseek | delta verdict; `_docs/separation/**`, so merge before H0 only |
| 951 Q-531 dual-key cutover design | `c8532fbf` | NO | none | claude APPROVE (tier 4); non-Claude approval (row Q-561) not found | SUCCESS 11 | deepseek | second approval; `_docs/separation/**`, before H0 |
| 932 Q-447 S04 founder-only F2 doc | `3fb755ab` | NO | none | review requested 13:12Z; no verdict seen | SUCCESS 11 | cursor | verdict; `_docs/separation/**`, before H0; the F2 step itself is founder-only |
| 940 Q-440 G3 flag contracts parity (DRAFT) | `4e95f915` | NO (touches `apps/api`, flags docs) | `apps/api` (3) | not requested | FAILURE 3 | cursor | red CI and draft; if it merges it must precede H0 (code path). Not on the C9/C10 path; hold until after closure unless the coordinator rules otherwise (ESTIMATE) |

### Marketplace (`kiorly-marketplace`)

Marketplace merges do not move `H0`; they move S0 (SHA-strict). Trigger-path column is not applicable; the R10 section 6 invalidating paths (`scripts/ah-c2/**`, lock, `apps/api/prisma/**`, Pay ledger code) are UNVERIFIED for these diffs (no `gh pr diff` made, call cap).

| PR | Head | State | Verdicts missing | CI | Owner | Blocker |
|---|---|---|---|---|---|---|
| 729 two-service reset deadlock retry | `e4253dd0` | ready, `UNSTABLE` | delta APPROVE by claude (CODE-READ); non-Claude approval UNVERIFIED | SUCCESS 35, SKIPPED 1, 1 non-success entry (name not read) | deepseek | `UNSTABLE` merge state; one non-success check |
| 728 Q-535 C10 S3f demo-seed reset | `60722c36` | draft | claude verdict at `60722c36` exists (not read); second reviewer UNVERIFIED | SUCCESS 38 | deepseek | draft; C10 scope; pre-S0 if coordinator rules |
| 726 Q-338 slice 1 PSP ingress (draft) | `39631aac` | draft | claude CHANGES_REQUESTED (queue Q-491) | FAILURE 2 | deepseek | red CI and open findings |
| 723 Q-334 pay-admin-owner client | `496a9031` | draft | not seen | SUCCESS 36 | cursor | draft; also needs backend-components 235 design (never merge draft 235) |
| 720 Q-306 S3c part 1 | `d19796a0` | draft | not seen | SUCCESS 37 | kimi | draft; C10 largest code item |
| 718 C6 fail-closed VALIDATE | `98a2b0e6` | draft, `CLEAN` | claude APPROVE (conditional); kimi still required | SUCCESS 36 | cursor | kimi verdict; ships with B2; one open finding `not_valid_constraints = 1` per CRITICAL_PATH (may be stale) |
| 706 Q-091 P12-16 red vehicle | `fbb91a3a` | draft | n/a | SUCCESS 36 | kimi | NEVER MERGE (red vehicle) |
| 581 P5 VerticalBooking leaves schema | `3b563a0c` | draft, `DIRTY` | n/a | SUCCESS 40 | kimi | NEVER before S0; needs rebase and P5a re-run (needs a window) |

### provider-services (`kiorly-provider-services`)

| PR | Head | State | Verdicts missing | CI | Owner | Blocker |
|---|---|---|---|---|---|---|
| 199 no-copies manifest refresh to `main@2e53141d` (AH-D4) | `b9138289` | ready, `UNSTABLE` | none requested seen | no check results returned | (unassigned in sources read) | stale base: R10 says regenerate against the FINAL Marketplace main after the Marketplace merges, then approval |
| 198 migrator login in migrate job | `97ef506a` | ready, `CLEAN` | not seen | SUCCESS 14 | (unassigned) | verdict; moves provider head, so before S0 |
| 197 Q-447 S04 synthetic fixture and reset | `49cd229b` | ready, `CLEAN` | review requested 13:12Z | SUCCESS 15 | cursor | verdict; before S0; F2 use is founder-only |

### backend-components (`kiorly-backend-components`)

| PR | Head | State | CI | Note |
|---|---|---|---|---|
| 250 ip-exposure action bump | `1b8baf76` | ready, `CLEAN` | SUCCESS 11 | verdicts not seen; moves head, so before S0 or after closure |
| 249 Q-483 field-encryption key guard (0.90.0) | `381b9973` | ready, `CLEAN` | SUCCESS 11 | verdicts not seen; pairs with Clinic 951 design |
| 248 Q-440 G1 flag in catalogue | `73015205` | ready, `CLEAN` | SUCCESS 11 | verdicts not seen; Q-440 track, not on C9/C10 path |
| 240, 235, 234 | | drafts | SUCCESS 11 | NEVER MERGE (R10 section 4) |
| 177 P5 contract step (0.78.0) | `25293a95` | draft, `CLEAN` | SUCCESS 11 | C5 contract step; merges only with 581 after P5a |
| 141 language switches | `b49ae253` | draft, `DIRTY` | SUCCESS 11 | stale, out of scope (UNVERIFIED) |

## 5. Readiness table by stage

| Stage | Ready? | Evidence | Blocker |
|---|---|---|---|
| Pre-S0 Clinic trigger-path merges (954, 955, 949, 945, 941, 917, plus 934 if it must count) | NO | 6 ready PRs plus 1 draft; exact-head verdicts incomplete for all 7 (section 4) | verdicts, one cancelled CI run (949), 941 re-review |
| Pre-S0 Clinic `_docs/separation/**` PRs (953, 951, 932) | NO | CHANGES_REQUESTED on 953, second approval missing on 951, no verdict on 932 | verdicts; they must land before `H0` |
| R7 manifest rows (`allowedEnvironments` rows 9 and 10) | UNVERIFIED | not re-read in this run | coordinator PR; must land before `H0` (R1 line 51) |
| Marketplace merges before S0 | PARTIAL | 725 and 727 merged; 729 ready but `UNSTABLE` | which of 728, 718, 720, 723 are pre-S0 is a coordinator ruling; 706 and 581 never |
| provider 199 regenerated and approved | NO | 199 is stale against Marketplace main, no checks | wait for the final Marketplace merge, then regenerate, review |
| S0 re-record and H0 freeze | NO | all four `candidate.repos.*.sha` null; verdict `NO_GO` | everything above; `ip-exposure` must be green at the candidate (R8 ruling, section "Red ip-exposure"); Marketplace main had `ip-exposure` failures this morning per CRITICAL_PATH (MEASURED then, not re-measured) |
| Registration | NO | one registration PR whose parent is `H0` (R1 point 7) | S0 and H0 |
| C9/C10 snapshot measurement | NO | needs the coordinator-granted TEST read window (R8 window: SCHEDULED, NOT GRANTED); BEFORE snapshot chain Q-381, Q-382, Q-384 not started per CRITICAL_PATH | window grant; restore snapshot to loopback |
| Closure (C1 to C15, signature) | NO | metOf14 is 0 | see section 7 |

## 6. Remaining sequence and ESTIMATE

ESTIMATE only, elapsed wall-clock hours, no promise. Basis: CRITICAL_PATH figures (CI cycle median 15 to 25 min per D7, review first verdict median about 8 min, a CHANGES_REQUESTED loop costs 2 to 3 h) and the 7 Clinic trigger-path PRs that must land serially because each rebase re-runs CI.

| # | Step | Owner | ESTIMATE |
|---|---|---|---|
| 1 | Pre-S0 merges: exact-head verdicts and merges of the Clinic trigger-path PRs, then the three `_docs/separation/**` PRs, R7 manifest rows, the Marketplace merges the coordinator authorises | deepseek (authors), kimi, cursor, claude independent reviewer (reviews), coordinator (order, merge) | 6 to 14 h if no new CHANGES_REQUESTED loop; add 2 to 3 h per loop |
| 2 | Provider 199 regenerated against the final Marketplace main, reviewed, merged (with 197 and 198) | coordinator assigns, cursor or deepseek, reviews by kimi and claude | 1 to 3 h after step 1 Marketplace part ends |
| 3 | S0 re-record: read `ls-remote` of four mains, register candidate shas; `ip-exposure` green first; H0 frozen | coordinator | 1 to 2 h |
| 4 | Registration PR (parent `H0`), then verifier run | coordinator, kimi | 1 to 2 h |
| 5 | C9/C10 snapshot measurement in the coordinator-granted TEST read window (restore to loopback, BEFORE snapshot, then after B3 for AFTER) | kimi (Q-384, Q-388), coordinator (window) | 3 to 6 h of window time once granted; grant timing is not an engineering quantity |
| 6 | Closure: C1 to C15 evidence at the frozen heads, 72 h evidence validity, C15 independent run and signature | deepseek and kimi, founder | CRITICAL_PATH sets target 31 Dec 2026, contingency 3 Jan 2027; ESTIMATE from this file: steps 1 to 4 about 1 to 1.5 days, the B1 to B4 window chain and the C13 daily dump are the long poles, so 31 Dec is at risk and 3 Jan is plausible only if the windows are granted on 29 Dec (UNVERIFIED) |

Honest summary: no step through registration is complete today. The longest engineering item is C10 code (8 to 24 h, CRITICAL_PATH ESTIMATE); the longest non-engineering items are the window grants and the C13 first uploaded daily dump.

## 7. Founder-only items (CODE-READ from CRITICAL_PATH and rulings)

- F-C7: threshold option A or B for criterion 7 (class G, decision only).
- F2 S04 privileged MFA step-up and Q-440 W104-DSITE steps 2 and 14, V8(b) and V12 step-up (C12); no agent may enter or hold MFA codes.
- CP-23 platform role document (class D) for C2.
- C15 signature (class G).
- Any larger TEST host (spend) is founder-only and is not proposed.
- Not founder: the R8 TEST read window grant belongs to the coordinator; this file does not grant it.

## 8. Non-claims

No criterion is MET. PR diffs of Marketplace, provider-services and backend-components were not read (call cap). Verdict content was read for 941, 945, 949, 951, 953, 718, 729 only; every other verdict cell is UNVERIFIED. CI counts are the finished-check conclusions returned by `gh` at the time of the call and may have changed.
