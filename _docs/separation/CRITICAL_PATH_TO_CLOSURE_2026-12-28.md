# Critical path to SEPARATION_CLOSED, Marketplace separation (28 Dec 2026)

Status: **ANALYSIS, docs only, INERT.** Nothing was run against TEST, LIVE, AWS or a database. No manifest, gate, script or threshold is edited. **No criterion is claimed MET.** The closure verifier reads `NO_GO`, 0 of 14 MET.

Targets under test: V22.5 target **31 Dec 2026**, contingency **3 Jan 2027**.

Base: Clinic `origin/main` `75063452f` (read 28 Dec 2026, about 12:45Z). Evidence labels: **MEASURED** (a command or count run for this file), **CODE-READ** (read from a file on main), **ESTIMATE** (arithmetic or judgement on a stated basis), **UNVERIFIED** (nobody has checked). Estimates are elapsed wall-clock hours unless stated; they are not commitments.

Builds on, and does not repeat: `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` (per-criterion commands, window hours, founder list), `C13_C14_READINESS_2026-12-28.md`, `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md`, `C13_HEADS_FREEZE_PROCEDURE_Q319_2026-12-28.md`, `C14_NEGATIVE_CONTROL_PREP_Q439_2026-12-28.md`, `_docs/platform/D7_CI_QUEUE_MEASUREMENT_2026-12-28.md` (with its correction section), `_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md`. This file adds: elapsed time (not only window time), current PR state, the chain, and the range.

## 1. Inputs and how they were read

| Input | Value | Label |
|---|---|---|
| `node scripts/separation/ah-c2-verify.mjs` at 2026-12-28T12:41Z, manifest `f2e7030b5e90` | C01 to C03, C05 to C15 `NOT_RUN` / `NO_EVIDENCE`; C04 `BLOCKED` / `BLOCKER_RECORDED`; summary `metOf14` 0, `NOT_RUN` 13, `BLOCKED` 1; `VERDICT: NO_GO` | MEASURED |
| Candidate heads | `candidate.repos.{clinic,marketplace,provider-services,backend-components}.sha` all `null`; any registered record would end `CANDIDATE_HEAD_UNSET` | CODE-READ |
| C4 record | pinned to old head `423f19c9`, expires 2026-12-30T15:31Z | CODE-READ (windows sequence) |
| Open PRs (5 `gh` calls used of 8) | Clinic 11 open (all ready, merge state `UNKNOWN`); Marketplace 7 open (725 ready; 723, 720, 718, 706, 581 drafts; 722 ready `UNSTABLE`); provider-services 1 open (197 ready `UNSTABLE`); backend-components 5 open drafts (240, 235, 234 `CLEAN`; 177, 141 `DIRTY`) | MEASURED |
| Marketplace `main` runs, last 12 | `ip-exposure` **failure** on `1a408582` (11:14Z), `9b1cafb5` (11:44Z), `b2eafeb4` (12:39Z); `security-scan` **failure** on `9b1cafb5` (11:56Z); `ci` success on `9b1cafb5`; `Deploy to kx-test` success | MEASURED |
| Work queue | 257 rows DONE, 108 OPEN, several CLAIMED / PR / REVIEW; rows by criterion are listed in section 3 | MEASURED (count script over `WORK_QUEUE.md`) |
| CI cycle times | Clinic `CI test` run duration median 896 s, p90 1,145 s (n=27); Marketplace `ci` median 1,486 s, p90 2,193 s (n=25); run-level queue 0 s median and p90 in both repos; host does not run CI | MEASURED (D7, still valid after its correction) |
| Review turnaround today | 83 review REQUEST to first ANSWER pairs in `_docs/agent-mailbox` dated 28 Dec: median **8 min**, p75 14 min, tail 89 min (PR 891), 165 min (202), 181 min (713). Basis is the mailbox file-name timestamps, which authors write by hand, so the figures are approximate | MEASURED from file names (approximate) |
| CHANGES_REQUESTED loops today | 3 of the 11 open Clinic PRs carry a CHANGES_REQUESTED round (920, 921, 924; queue rows Q-418, Q-459) | MEASURED (queue) |

Reading of the review figure: a first verdict is fast. The cost is the **loop** (fix, push, CI 15 to 19 min, delta re-review), so one risk-3 or risk-4 PR costs 0.5 to 1 h with no loop and 2 to 3 h with one (ESTIMATE: CI 15 to 19 min per D7 plus review 8 to 14 min plus authoring).

Not usable as evidence (kept honest): no TEST or LIVE fact in this file was re-measured today. Provider-side TEST numbers (restore 17.17 s, P5a 0.27 s, stop at most 300 s) are earlier measurements from the windows sequence and are UNVERIFIED for today's state.

## 2. Per-criterion table

Common to every row: verdict NOT MET (or `BLOCKED` for C4), prerequisite **A1** candidate head freeze, then record, `check`, dry-run `register`, reviewed `--write`, two verifier records bound to the frozen heads, `ah-c2-verify.mjs`. Evidence is valid 72 h. "Par" = can run in parallel with other rows.

| C | Verdict | Blockers (PR, row, founder item) | Owner | Shortest chain and elapsed (ESTIMATE) | Par | Freeze needed |
|---|---|---|---|---|---|---|
| C1 three databases | NOT_RUN | Clinic 928 (Q-421 switch env file, review Q-463), Clinic 924 (converter, Q-459 CHANGES_REQUESTED); Marketplace database does not exist until B1; Q-019 memory read (host-role session, human-started) | cursor (converter), coordinator (windows) | merge 924 and 928 (2 to 4 h) → B1 to B3 (3.5 to 6.5 h window) → read verify views, emit record, review (1 to 2 h) | no, needs B3 | A1 |
| C2 credentials | NOT_RUN | `foreign_secrets` 88 today (32 TRUE, 29 FALSE, 27 UNKNOWN, 14 names unclassified); per-service env rendering and per-domain keys have no PR yet; backend-components 247 (not in open list now: merged or closed, UNVERIFIED); platform role document (CP-23 step 2 and step 3, class D); Clinic 810 is merged (CODE-READ), so step 3 is no longer waiting on it; coordinator owner-map ruling | claude/kimi (secret fixes, not opened), founder (CP-23) | open and merge env-rendering and key PRs (8 to 24 h, size UNVERIFIED) → kernel role window (1 to 1.5 h) → B1 roles → re-run audit and `roles_total` (1 to 2 h) → review | partly | A1 |
| C3 negative permission tests | NOT_RUN | 16 scratch failures: 1 real (jobs `SELECT` on `InboundEventInbox`, Clinic 909 merged) plus `PayWebhookInbox` jobs `SELECT` (Q-436, Q-437), 14 `mt-` probe failures not investigated (Q-466 open); Clinic 922 in review (Q-419); roles on all 3 databases must exist first | deepseek (Q-436, Q-466), kimi (review) | investigate `mt-` probes and fix (4 to 12 h, UNVERIFIED) → roles exist (after B1 and kernel window) → re-measure three views (0.5 to 1 h window) → review | reads yes | A1 |
| C4 non-owned accounted | **BLOCKED** (measured) | record bound to `423f19c9`, expires 2026-12-30T15:31Z; provider-services `2d21d973` changed the schema hash, so pin versus owner-map decision is open (Q-428 CLAIMED cursor); no window | cursor (manifest design), kimi (recompute) | coordinator decides pin or map (0.5 h) → regenerate at frozen head (0.5 h) → `check`, register PR, kimi recompute and `review-head` (1 to 2 h) | yes | A1, produced late |
| C5 zero authoritative copies | NOT_RUN | Marketplace 581 DRAFT `DIRTY` and backend-components 177 DRAFT `DIRTY` (contract step; 581 merges only after P5a passes); real `platform` holds 606 tables so the first real diff is expected to FAIL (UNVERIFIED); `VerticalBooking` owner mismatch; quarantine count 9663 exact; Q-360 to Q-364 doc gaps (deepseek assigned); Clinic 921 (R8 guard, CHANGES_REQUESTED) | deepseek, kimi, coordinator | rebase 581 and 177 (2 to 4 h each, DIRTY) → P5a re-run window (part of Provider gate) → B3 → table lists and 3 diffs (1.5 to 2.5 h window) → P5a second cycle → review | after B3 | A1 |
| C6 one ledger per database | NOT_RUN | Marketplace 718 DRAFT `UNSTABLE` (fail-closed VALIDATE, one open finding `not_valid_constraints = 1`); Marketplace and platform ledgers do not exist until B2 | cursor/kimi | fix CI on 718 and merge (2 to 4 h) → ships with B2 install → ledger read in B4 (part of 1 to 1.5 h) → record | after B2 | A1 |
| C7 fresh install and upgrade | NOT_RUN | founder item F-C7 (threshold option A or B, class G, decision only); Q-425 and Q-446 open (deepseek); 15 documented drift tables; stale scratch record NOT_PASS | deepseek, founder (decision) | founder decision (0.5 h of attention) → re-run tools at frozen heads (1 to 2 h) → record, review | yes, no window | A1 |
| C8 reconciliation | NOT_RUN | needs B1 to B3 and writers frozen; the host or image that carries the script and `pg` is UNVERIFIED; Q-362 to Q-364 doc gaps | kimi/deepseek | after B3: 8 read-only commands (1 to 1.5 h window) → record, review | after B3 | A1 |
| C9 payment ledger | NOT_RUN | converter evidence classes: Clinic 920 in CHANGES_REQUESTED (Q-418), 917 open; manifest acceptance of `TEST_SNAPSHOT_VERIFIED` is a coordinator registration (Q-387); BEFORE snapshot chain Q-381 → Q-382 → Q-384 not started (rows OPEN); AFTER needs B3 | kimi (Q-384, Q-388), deepseek (review) | merge 920 and 917 (2 to 4 h) → restore snapshot to loopback (1 to 2 h, size UNVERIFIED) → BEFORE snapshot (1 h) → [B3] → AFTER and compare (1 to 2 h) → converter, review | BEFORE yes, AFTER after B3 | A1 plus candidate set |
| C10 identity and consent | NOT_RUN | 62 Marketplace-zone call sites and 3 direct kernel writes to classify; T-A8 owned-only boot hit 8 non-owned relations and 3 of 19 probe routes returned 500; Marketplace drafts 720, 707 and others, backend-components 234, 235, 240 drafts; slices S3a to S3c (Q-308, Q-309 CLAIMED kimi, Q-314); Q-385 BEFORE snapshot | kimi, deepseek (foreign review required both) | classification PRs and owner-port code (8 to 24 h, size UNVERIFIED, longest code item) → BEFORE snapshot → [B3, B4] → AFTER and compare with mutation suite 8 of 8 red (1 to 2 h) → review | partly | A1 plus candidate set |
| C11 independent deployment | NOT_RUN | Q-019 memory decision (swap, idle stop; larger host is founder-only spend and is not proposed); Q-426 CLAIMED cursor (plan); deploy merged Provider main to TEST, probe, restarts under load, then revoke test after B3 and B4; Provider 183 and 184 BUILT, not DEPLOYED | cursor, coordinator | release windows (3 to 5 h) → revoke test after B4 (inside the same block) → hashed probe logs, record | release part before B-windows; revoke after B4 | A1 |
| C12 Marketplace-disabled Business E2E | NOT_RUN | founder items: **F2 S04** (privileged MFA), S10 `kiorly.sites` apply (needs a TEST slot), S11 / **Q-440 W104-DSITE steps 2 and 14** (record gate evidence, then revoke; MFA step-up), V8(b)/V12 step-up; Q-440 phase 2 needs G1 to G6 built first (catalogue entries, Marketplace pin, contracts, per-key snapshot, TEST issuer, journey false green); C10 owner ports for the Marketplace-side revoke; after B4 and the C11 revoke | cursor (Q-440, Q-447; Provider 197 UNSTABLE), founder | build G1 to G6 (8 to 24 h, UNVERIFIED) in parallel with everything earlier → after B4: one founder MFA session (S04, S10, W104-DSITE step 2) → `test-window.sh run` 20 of 20 (1.5 to 3 h) → W104-DSITE step 14 revoke → record | no, founder-bound | A1 |
| C13 backup, restore, rollback | NOT_RUN | M6 RTO statement and M7 heads (coordinator); Clinic 926 (Q-378 drill document, review Q-460); first **uploaded daily** dump of `kiorly_marketplace` needed after B2 (an on-demand dump does not count; up to one dump cycle, ESTIMATE up to 24 h, trigger UNVERIFIED); Provider dump never restored; `restore-verify.mjs` md5 follow-up (C13-1) | kimi, deepseek, coordinator | provider and platform restores any time once a read window is granted (1.5 to 3 h) → B2 → **wait for first scheduled Marketplace dump** (≤24 h gap) → restore, rollback rehearsal after B3 (1 to 2 h) → gate, evidence, two verifiers | restores yes, Marketplace after B2 plus dump | A1 (heads file) |
| C14 CI without unjustified bypasses | NOT_RUN | control workflow exists in 1 of 4 repos (Clinic); Marketplace 725 open (ready, merge state `UNKNOWN`); provider-services (Q-452) and backend-components (Q-453) PRs not opened; Q-454 coordinator ruling on declared exclusions and `requiredChecks` waits for those PRs; Q-455 push-hold protocol; after-the-fact review records (C14-3); `workflow_dispatch` writes: unresolved authority (see section 5, risk 5); Marketplace `ip-exposure` and `security-scan` red (metric `required_checks_failing`, required status UNVERIFIED, Q-464) | kimi (Q-452), deepseek (Q-453), claude (Q-454, Q-455), cursor (collect) | 3 control PRs (2 to 4 h each, parallel) → rulings (1 to 2 h) → push hold, `heads.json`, collect (0.5 to 1 h) → dispatches, `check`, register PR, two verifier records (2 to 4 h) | no: must be last | A1 plus Clinic push hold for the sweep |
| C15 verification and signature | PENDING | all of C1 to C14; self-test T15a and independent run T15d by two families; **founder signature** (class G) | deepseek/kimi, founder | after C14 evidence registers: run (0.5 to 1 h) → founder signs (founder availability, UNVERIFIED) | no | none, reads evidence |

## 3. Dependency structure (what actually orders the work)

Hard orderings are in the windows sequence (D1 to D13). The ones that set the clock:

1. **A1 head freeze** is not a one-off. Every record binds to heads; evidence lives 72 h; the candidate-set rule says a diff to `scripts/separation/*`, `ah-c2-manifest.json` or `apps/api/prisma/**` on the listed heads invalidates records. So only **head-independent work** runs before the freeze, and the evidence sweep must be one short block at the end.
2. **Window chain (serial, one apply at a time):** Q-019 host read → Provider gate (V4 case 2, V4 6 to 9, V9 restore half, V7 9b, P5a) → kernel roles (needs CP-23 step 2 and 3) → B1 → B2 → B3 → B4 → C11 revoke → C12.
3. **Non-window gate:** first scheduled daily dump of `kiorly_marketplace` after B2 (C13).
4. **Last block:** C4 and C14 (read heads) → C13 and C14 registration → C15 → signature.

Chain diagram (ESTIMATE hours are window or active time; lead times in section 4):

```
now ── prep merges (11 Clinic + 4 Marketplace + 3 control PRs) ── rulings batch ──┐
 │                                                                                │
 ├─ Q-019 host read ─ CP-23 step 2,3 (founder) ─ kernel roles (1-1.5h) ──────────┤
 ├─ Provider gate (5-7h) ─ P5a ──────────────────────────────────────────────────┤
 ├─ loopback: restore snapshot ─ C9/C10 BEFORE (3-4h) ───────────────────────────┤
 │                                                                                ▼
 │                                          B1 (1-1.5) ─ B2 (1.5-3) ─ B3 (1-2) ─ B4 (1-1.5)
 │                                                          │              │          │
 │                                      first daily dump ◄──┘     C8,C5,C9/10 AFTER   C11 revoke (3-5)
 │                                      (≤24h gap, C13)                                   │
 │                                                                                   C12 founder MFA (1.5-3)
 └─ C12 builds G1..G6 (S10/S11) ────────────────────────────────────────────────────────┘     │
                                                                  freeze heads ─ C4 ─ C14 sweep ─ C13 reg ─ C15 ─ signature
```

## 4. Time model

### 4.1 Lead time that the window sequence does not count (ESTIMATE)

| Block | Basis | Elapsed |
|---|---|---|
| Merge the currently open separation PRs (Clinic 917, 918, 920, 921, 924, 925, 926, 928; Marketplace 725, 722) | each: CI 15 to 19 min (Clinic) or 25 to 37 min (Marketplace) plus review 8 to 14 min overlapped plus rebase; about 3 of 11 Clinic PRs need a loop (+1 to 2 h); Clinic `main` is serial with rebase; admission gate says wait 6 min and retry on `UNKNOWN` | 6 to 12 h for the set if three reviewers work in parallel (UNVERIFIED capacity) |
| New PRs not yet opened (C2 env rendering and keys, C3 `mt-` probe fix, C10 S3a to S3c, C14 control PRs ×2, C12 G1 to G6, C9 converter) | no measurement; sized from analogous PRs today (0.5 to 3 h each with loops) | 12 to 36 h of authoring, parallelisable across agents (UNVERIFIED) |
| Fix-and-repeat after a failed first measurement | expected on C3 (16 known failures), C5 (606 tables expected to FAIL), C10 (3 of 19 routes 500) | +4 to 8 h per failed block, window repeated |
| First scheduled daily dump of `kiorly_marketplace` | up to one dump cycle after B2; trigger availability UNVERIFIED | up to 24 h gap, parallel to B3 to C12 only if B2 is done early |
| Founder MFA session and signature | founder availability UNVERIFIED | 1 session of 1.5 to 3 h plus signature |

### 4.2 Window time (from the windows sequence, ESTIMATE, unchanged)

Critical-path window time about 13 to 20 h (prep 0.5 to 1, Provider gate 5 to 7, kernel roles 1 to 1.5, B1 1 to 1.5, B2 1.5 to 3, B3 1 to 2, B4 1 to 1.5, C11 3 to 5, C12 1.5 to 3, C14 0.5 to 1, C15 0.5 to 1); serial total about 23 to 40 h; parallel read-only windows save about 8 to 12 h.

### 4.3 Scenarios (ESTIMATE; dates are UTC)

| Scenario | Assumptions | Window start (B1) | C11 and C12 done | Sweep and C15 run | Closure (after founder signature) |
|---|---|---|---|---|---|
| **Best case** | every first measurement passes; coordinator grants windows back to back; founder available for CP-23 and one MFA session; first Marketplace dump lands overnight after B2; Marketplace main green | 29 Dec late | 31 Dec | 1 Jan | **1 Jan 2027** |
| **Likely** | one failed-check fix cycle in each of C3, C5 and C10; C2 env and key PRs land 29 to 30 Dec; one window repeat; sweep once | 30 Dec | 2 Jan | 3 to 4 Jan | **3 to 6 Jan 2027** |
| **Slow** | C2 or C10 need two fix cycles or a repeat of B-windows; heads move and a record expires (72 h); one failed negative control must be re-run | 31 Dec to 1 Jan | 5 to 6 Jan | 7 to 9 Jan | **8 to 12 Jan 2027** |

## 5. The critical chain and the earliest feasible closure

### 5.1 Earliest feasible closure under current evidence

**ESTIMATE: 1 Jan 2027 at the earliest; most likely 3 to 6 Jan 2027; slow case 8 to 12 Jan 2027.**

- **31 Dec 2026 (V22.5 target) is not reachable on this evidence** unless C11, C12, the C14 sweep, C15 and the founder signature all fit into the last 24 h, which needs every first measurement to pass, which the known failures contradict (C3 16 failures, C5 expected FAIL, C10 3 of 19 routes 500, C2 88 foreign secrets). Judgement, not a measurement.
- **3 Jan 2027 (contingency) holds only in the likely case's lower half**, with at most one fix cycle per block and no expired record.
- Why the best case is 1 Jan and not earlier: the window chain alone is 13 to 20 h of serial window time, the C12 builds (G1 to G6) and C2/C10 code PRs are not opened, the C13 first-dump gap can add up to 24 h, and the sweep has to be last.

### 5.2 Critical chain (6 lines)

1. Rulings batch and head-independent merges (rulings, 917/920/921/924/926/928, Marketplace 725/722, three control PRs) → **today to 29 Dec**.
2. Q-019 host read and CP-23 steps 2 and 3 (founder or human-started sessions) → Provider gate ending in P5a → kernel roles → **29 Dec**.
3. B1 → B2 → B3 → B4 (4.5 to 8 h of window time), BEFORE snapshots done first on loopback → **30 Dec**; B2 early starts the C13 dump clock.
4. C8, C5 diff and second P5a cycle, C9 and C10 AFTER, C3 re-measure, C1/C2/C6 reads inside and after B4, then C11 load and revoke → **30 Dec to 1 Jan**.
5. C12: founder MFA session (S04, S10, W104-DSITE step 2), 20 of 20 run, W104-DSITE step 14 revoke, after C10 owner ports and G1 to G6 are built → **31 Dec to 2 Jan**.
6. Freeze four heads and Clinic push hold → C4 and C14 sweep → C13 registration → C15 two-family run → founder signature → **1 to 6 Jan**.

## 6. Freezes needed

| Freeze | For | What is held | Duration (ESTIMATE) | Rule source |
|---|---|---|---|---|
| Candidate head set (four mains; Clinic, Marketplace, provider-services, backend-components) | C9, C10 first, then all rows | no merge touching the listed paths; other work continues on branches; `candidate.repos.*.sha` registered by the coordinator | from first BEFORE snapshot to the end of the sweep, about 2 to 4 days | `AH_C9_C10_CANDIDATE_HEAD_SET` section 6 |
| C13 heads file | C13 evidence | `c13-heads.mjs` heads for clinic, marketplace, provider-services | registered at the C13 sweep step | `C13_HEADS_FREEZE_PROCEDURE_Q319` |
| C4 pinned head | C4 recompute and review | head bound into the evidence and the kimi `review-head` | at the sweep | windows sequence C4 row |
| **C14 sweep under push hold** | C14, then C15 | no merge or docs push to any of the four mains from the first `ls-remote` until collect finishes; Clinic main moves with every agent docs push, so a hold is required (Q-455) | about 1 to 2 h hold (ESTIMATE: 60 GET plus one GraphQL, dispatches, `heads.json`) | `C14_NEGATIVE_CONTROL_PREP_Q439` section on freshness |

Open design question, UNVERIFIED and flagged for the coordinator: registering evidence edits `ah-c2-manifest.json` in a reviewed Clinic PR, which moves the Clinic head and which the candidate-set rule lists as invalidating. The runbooks bind records to the head **before** the register commit, but no ruling in the files read says so in one sentence. Settle it in Q-454 and Q-455 before the sweep; otherwise the sweep can end in `MOVED_REMOTE` or `STALE_HEAD` and repeat.

## 7. Top 5 risks

| # | Risk | Evidence | Effect on the chain | Mitigation owner |
|---|---|---|---|---|
| 1 | **CI queue and cycle time** | MEASURED: run-level queue 0 s median and p90; the cost is run duration (Marketplace median 25 min, p90 37 min; Clinic median 15 min, p90 19 min), serial fan-out jobs, and retries (Clinic 5 extra runs on 4 shas); Marketplace cancelled 15 of 100. The TEST host does not run CI (D7 correction), so a host upgrade does not help. The Marketplace "duplicate deploy" finding was a `headSha` artefact (SUPERSEDED) | each PR loop costs about 30 to 40 min of CI per round; about 20 PRs in the chain; ESTIMATE +3 to 8 h of elapsed time at the margin; admission `UNKNOWN` waits (6 min retries) add to docs pushes | coordinator (merge order), Q-456/457 gate job, `gh run rerun --failed` instead of new runs |
| 2 | **Review turnaround and loops** | MEASURED approx.: first verdict median 8 min, p75 14 min, tail 89 to 181 min; 3 of 11 open Clinic PRs in CHANGES_REQUESTED; risk 4 rows (C2, C3, C9, C10) need cross-family review (two foreign families for C2, C3, C10) and the pool is three reviewers plus an independent reviewer | each loop +1 to 3 h; risk 4 PRs queue behind the same people; reviewer is also author of other rows | coordinator: assign reviewers per PR now; cap one open CHANGES_REQUESTED per author |
| 3 | **Marketplace `main` `ip-exposure` red until the canonical engine fix lands** | MEASURED: `ip-exposure` failed on three consecutive `main` runs (11:14Z, 11:44Z, 12:39Z); fix path is Clinic 929 (canonical document-capture engine, review Q-461) → Marketplace 722 (UNSTABLE, review Q-469) → Q-432 private classification → forward remediation Q-433 to Q-435; whether `ip-exposure` is a required check is UNVERIFIED | red `main` in a frozen candidate head makes the C14 `required_checks_failing` metric non-zero (if required) and blocks the founder rule "no merge on red"; also every Marketplace PR in the chain (725, 718, 581) merges onto a red base | cursor/deepseek: merge 929 then 722 first; coordinator: rule on whether red `ip-exposure` on `main` counts for C14 |
| 4 | **`security-scan` recurring red, required-check status UNKNOWN** | MEASURED: `security-scan` failed on Marketplace `9b1cafb5` (11:56Z); red since at least 5 Dec (Q-464: 7 semgrep findings, 21 advisories, 3 high); required or not: UNVERIFIED (Q-464 will read `branches/main/protection/required_status_checks`; 404 means none); fix PRs Q-465 are blocked on Q-464 | if required, C14 `required_checks_failing` ≠ 0 and the fixes (dependency bumps with lockfile regen, tier 3 review) land on the same heads; if not required, still must be declared in `declared.json` | deepseek (Q-464 first, today), cursor (Q-465), coordinator (rule) |
| 5 | **Founder-only items and the dispatch authority gap** | CODE-READ: F1 replacement API key before 2027-01-13 (does not block separation, but the rotation rows Q-412 to Q-415 are held until closure, so a closure slipping past about 8 Jan compresses the build and the independent validation before 13 Jan); F2 S04 (privileged MFA, blocks C12); F3 and F4 conditional (MFA or protected settings only if needed); **C15 signature (class G)**; W104-DSITE steps 2 and 14 of Q-440 (MFA step-up, record then revoke; Q-440 phase 2 still needs G1 to G6 built); CP-23 steps 2 and 3. **Authority conflict:** ruling `20261228T0800Z` item 1 keeps C14 `workflow_dispatch` writes unauthorised and the founder list calls them class G, while V22.5-D8 and Q-439 describe a coordinator-run dispatch (founder step "only if" genuinely required). Which text stands is UNVERIFIED | a missing founder session on 31 Dec to 2 Jan slips C12 and everything behind it by a day or more; an unresolved dispatch authority blocks `negative_controls_not_red` (expected honest first result NOT MET if no run exists) | coordinator: one consolidated founder ask with dates (single MFA session), settle dispatch authority in Q-454 |

Additional risks (not in the top five): evidence expiry (72 h, so a late fix invalidates earlier records); C13 first-dump gap; C2 owner-map ruling on 14 unclassified names; C10 62 call sites; host memory floor (Q-019, 564 to 615 MB available versus a 600 MB floor).

## 8. Five actions that would shorten it most (ordered by days saved, ESTIMATE)

| # | Action | Why it shortens the chain | Saves (ESTIMATE) | Owner |
|---|---|---|---|---|
| 1 | **One rulings batch today:** candidate head registration rule including the register-commit question; RTO statement (M6); C14 declared exclusions and `requiredChecks` names (Q-454); push-hold protocol (Q-455); dispatch authority for C14; C7 option A or B; manifest text for `TEST_SNAPSHOT_VERIFIED` (Q-387); owner map for the 14 names; whether red `ip-exposure` and `security-scan` count | removes about eight waiting rows that otherwise stall behind one coordinator decision each; class A to C, no founder needed except C7 | 1 to 2 days | coordinator |
| 2 | **Open the window chain now:** run the Q-019 host-role read, take CP-23 step 2 and step 3 (Clinic 810 is merged), and grant the Provider gate windows back to back tonight | the serial window chain (13 to 20 h) starts at its head; every later window waits on it | 1 to 1.5 days | coordinator, founder (CP-23) |
| 3 | **Get Marketplace `main` green before the freeze:** merge Clinic 929 then Marketplace 722 and 725; run Q-464 triage first and start Q-465; settle Q-461 and Q-469 reviews now | a red base propagates into C14 and into every Marketplace PR in the chain; fixing it after the freeze would invalidate heads | 0.5 to 1 day | cursor, deepseek, kimi |
| 4 | **Do all head-independent and loopback work off the critical path in parallel today:** restore the snapshot and take C9 and C10 BEFORE snapshots (Q-381 to Q-385), C7 re-run, three C14 control PRs (Q-451 to Q-453), the C14-2 and C14-3 records, provider and platform restores for C13, the C12 builds G1 to G6 | none of these depend on B-windows, but B3 cannot start before BEFORE exists and C12 cannot start before G1 to G6; they are the largest block of unopened PRs | 1 to 2 days | kimi, deepseek, cursor |
| 5 | **Book the founder once, and start the C13 dump clock early:** one MFA session covering S04, S10, W104-DSITE step 2 (and step 14 revoke the same day), plus the C15 signature slot; run B2 as early as possible so the first scheduled `kiorly_marketplace` dump exists before the sweep | removes a founder wait and the up-to-24 h dump gap from the tail | 1 day | coordinator (booking), founder |

## 9. Non-claims

0 of 15 criteria are MET; C15 is PENDING. Every TEST fact is UNVERIFIED until a window runs. Scratch results are FIXTURE_TESTED and never count for TEST-only rows. PR states are one `gh pr list` per repo at about 12:45Z on 28 Dec and move with every merge; re-read before granting a window. All time figures in sections 4 to 8 are ESTIMATES (arithmetic on the stated bases), not commitments. Review-turnaround figures come from hand-written mailbox file-name timestamps. No LIVE action, flag, gate, manifest, script or secret is touched or proposed by this file.
