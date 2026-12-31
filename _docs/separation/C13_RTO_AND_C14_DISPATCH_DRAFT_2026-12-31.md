# C13 RTO statement and C14 dispatch ruling: DRAFT for the coordinator (31 Dec 2026)

**Status: DRAFT, NOT ADOPTED, NOT A DECISION.** Docs only. Written by `claude` for matrix item 7 of `AH_C2_MATRIX_2026-12-31.md`. It records no decision, edits no register (decision register, evidence register, manifest), marks no criterion MET, dispatches nothing. Labels: CODE-READ (file on Clinic `origin/main` in this worktree), MEASURED (a number in a cited record, not re-run here), ESTIMATE, UNKNOWN, UNVERIFIED.

## 0. Finding that changes the question (read first)

Both items of matrix item 7 already have a written coordinator ruling on `origin/main`, in `COORDINATOR_RULINGS_BATCH_2026-12-28.md` (a RULING, "docs only, INERT"):

| Item | Existing ruling | Independent review | Matrix 31 Dec still says |
|---|---|---|---|
| C13 RTO (M6) | R2 point 2: at most 300 s per database, restore start to `restore-verify.mjs` exit; TEST drill ceiling only (CODE-READ) | `20261228T1254Z-...-review-rulings-batch-7324ad208.md`: R2 PASS (CODE-READ) | "Coordinator states the RTO target (M6)" |
| C14 dispatch | R5: V22.5-D8 governs, coordinator dispatches `c14-negative-control.yml` under conditions 1 to 8 and the R4 hold (CODE-READ) | same file: R5 "PASS with note" (pin refs not named literally in D8) | "dispatch authority is a coordinator/founder class G call"; founder column "Yes: class G dispatch authority" |

The matrix wording looks stale against these rulings. The same review file has an overall verdict of CHANGES_REQUESTED, but only for R1 (R2 to R8 PASS); whether R1 was fixed and the batch counted as adopted was not re-checked here (UNVERIFIED). This draft therefore does two things: restates what each criterion needs, and offers the wording the coordinator can adopt or confirm. If the coordinator confirms R2 and R5 as they stand, item 7 needs a matrix refresh, not a new decision.

## 1. What the criteria literally require, and what M6 asks for

### C13 (manifest row 13, CODE-READ via the reconciliation doc and matrix)

- Wording: "3 of 3 databases equal; RTO at most 300 s (PROPOSAL, coordinator states the target)". Environment TEST. Evidence kind MEASURED.
- Equal means `restore-verify.mjs` on the restored copy of each database: tables, rows, per-table md5, sequences and constraints equal; seven PASS lines per database; `skipped: 0`.
- "3 of 3": `platform`, `kiorly_provider`, `kiorly_marketplace`, each from a **daily-uploaded** dump (`dumpKind: "daily-uploaded"`), not a manual dump.
- **M6** (`C13_C14_READINESS_2026-12-28.md` section 2.1): "RTO target statement. 300 s is a PROPOSAL in the row text; scratch figures 8.98 s, 22.17 s, 9 to 18 s (SIMULATED size). Needs a coordinator statement (class A to C), no build." It asks for one sentence that fixes what is timed and the number, so that `restore-gate.mjs` (`DEFAULT_RTO_MAX_SECONDS = 300`) is checked against a stated target instead of a proposal.

### C14 (manifest row 14, CODE-READ via `AH_C2_CRITERION_14_EVIDENCE_PLAN_2026-12-28.md` section 1)

Four metrics, each `== 0`, over four repos (Clinic, marketplace, provider-services, backend-components), environment LOCAL or CI, risk 3, two verifiers with at least one foreign family:

| Metric | Meaning |
|---|---|
| `required_checks_failing` | `ci-required` (app id 15368, R3) absent or not `success` at the exact candidate head |
| `undeclared_exclusions` | bypass-shaped workflow construct not in the declared file, or declared without exit condition |
| `new_direct_code_pushes` | commits after the start commit that are not the merge of a MERGED PR and not in `acceptedDirectPushes` |
| `negative_controls_not_red` | a declared control run missing, at another sha, wrong workflow or event, or not failed in the declared job |

The dispatch is only metric 4: one `workflow_dispatch` run of `c14-negative-control.yml` per repo, at the candidate head, which must end red (failure in job `c14-negative-control`).

## 2. DRAFT RTO statement for the coordinator

Proposed text (this is the R2 wording, restated so the coordinator can adopt it by reference; changes nothing in code or manifest):

> **DRAFT, not adopted.** For each of the three TEST databases `platform`, `kiorly_provider` and `kiorly_marketplace`, restoring the newest daily-uploaded dump into a private scratch PostgreSQL container takes **at most 300 seconds**, measured from the start of the restore to the exit of `restore-verify.mjs` (container start included, so the figure is an upper bound of the restore itself). The target covers data restore and verification only, not application start, migration, cutover or rollback. It is a TEST drill ceiling. RPO for the backup-only path is the dump interval (one day today) and is reported as a number, never claimed zero. Any RTO or RPO for LIVE or production, and any change to the SC-08 pilot targets, is founder-only and not stated here.

Basis table (what is measured, what is estimated, what is unknown):

| Item | Figure | Label | Source |
|---|---|---|---|
| Restore of two TEST databases on the TEST host (Provider 293 tables, 26,460 rows; `platform` 606 tables, 206,446 rows) | 8.98 s and 22.17 s; second run 9.08 s and 21.58 s | MEASURED on scratch restore, not the uploaded dumps | `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` lines 125 and 130 |
| Host restore of `platform` | 17.17 s | MEASURED (W565, as cited in `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md`) | same |
| Synthetic restore, 5 M rows, 409 MB gzip | 31.2 s median of 3; one loaded-host run 60.3 s | MEASURED on synthetic data | `AH-C2-WS4-RESTORE-TIMING-SYNTHETIC-2026-12-26.md` |
| Failed restore from a missing role | 43.7 s | MEASURED, synthetic | same |
| Headroom of 300 s over the worst figure above (60.3 s) | about 5 times | ESTIMATE (arithmetic on a synthetic worst case; says nothing about the real dumps) | derived |
| Real uploaded dump size and restore time of `kiorly_provider` and `platform` | none | UNKNOWN (UNVERIFIED that the dumps are restorable alone) | reconciliation doc C13 "Missing" |
| `kiorly_marketplace` dump | does not exist until B2 has run | UNKNOWN | matrix row 13 |
| Context targets: pilot RTO at most 8 h (SC-08); Provider Sites proposal 15 min | CODE-READ; 300 s is stricter than both | CODE-READ | synthetic record, "Targets for context" |

What the coordinator decides: accept 300 s or give another number (a different number means a reviewed PR editing the gate constant and the manifest text; this draft edits neither); keep the RPO sentence; one equal target for all three databases. If the first real restore exceeds 300 s, the criterion is NOT_MET with the real number recorded; the target is not raised to fit (that would be a weakening and goes to the founder per governance section 2).

## 3. C14 dispatch ruling: the decision, its class, options, recommendation

### 3.1 Exact decision needed

"Who may run the four `workflow_dispatch` negative-control runs of `c14-negative-control.yml`, on what conditions, and does that need a founder yes."

### 3.2 Class per the delegation matrix

- Delegation matrix section 2 (founder required) lists material weakening of controls, irreversible deletion, launch authorisation. A dispatch of a read-only workflow (`permissions: contents: read`, no secret, no environment, no deploy) creates one run per repo and changes no setting. By substance it is routine and reversible: delegation matrix section 1 (engineering coordinator) fits.
- It was first classed **G** in `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` (F9) and in the 0800Z ruling item 1 ("no `workflow_dispatch` writes until the founder or a later ruling authorises"). Class G (governance section 10) reaches the founder because it is a strategic or irreversible exception; the cautious reason for G was that a write to four repos, with a push hold (R4), was not yet covered by any founder text.
- The founder then decided **V22.5-D8**, classified **C** (CONDITIONALLY_APPROVED, execute when the conditions are evidenced, no repeated approval) in `FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md` line 20. Under section 10, a C row does not reach the founder. So the standing classification is C, and G applies only to a part D8 does not cover.
- What would still be G or D (founder): a protected-setting or MFA step, a branch-protection or required-check edit, a dispatch of any other workflow (`security-scan`, `ip-exposure`, deploy, release, infra), or a control that needs a secret. R5 condition 1 and F3 already keep these out.

### 3.3 Options

| Option | What it means | Consequence | Founder needed |
|---|---|---|---|
| A. Confirm R5 as ruled (D8, class C) | Coordinator states that R5 stands; matrix item 7 and rows 14 are refreshed to say so | No wait; dispatch happens in the R4 hold after the freeze and the three control PRs (already merged per matrix). Gaps: pin refs `c14-nc/<repo>-<sha12>` are ref pushes that D8 does not name | No |
| A+. Option A plus the pin-ref note | As A, and the ANNOUNCE says that either dispatch is on `main` at `S0`, or pin refs are used and deleted after, as the review suggested | Closes the review note; no extra approval | No |
| B. Re-escalate as class G | Ask the founder to confirm explicitly | Adds a founder round trip on the last step before C15 (longest chain `... C12 -> C14 -> C15`); founder already approved this in D8 | Yes |
| C. No dispatch, C14 stays NOT MET | Keep the 0800Z item 1 literally | `negative_controls_not_red` can never reach 0; C14 and C15 can never be MET | n/a |

### 3.4 Recommendation

**Option A+.** D8 is the founder's own later, more specific text and is classed C; R5 applies its conditions, and the independent review passed it. Escalating again (B) would ask the founder for something already decided. The only real gap is the pin-ref wording, which the ANNOUNCE can close without a decision. Ask the founder only if the coordinator reads D8 as not covering ref pushes and wants them anyway.

### 3.5 Exact wording for the founder (only if option B is chosen; DRAFT, not sent, not approved)

> I confirm V22.5-D8 for the following scope only. The coordinator may run `workflow_dispatch` on `c14-negative-control.yml` in `clinic`, `marketplace`, `provider-services` and `backend-components`, once per repository per attempt, at the exact candidate SHA (`S0`) held by the push hold (R4), either on `main` when `main` equals `S0` or through a temporary ref `c14-nc/<repo>-<sha12>` at exactly `S0` that is deleted after use. At most 3 attempts in 24 hours. The workflow stays read-only (`contents: read`, no secret, no environment, no deploy). No other workflow may be dispatched. No branch protection, required-check, visibility or security setting changes. Evidence goes to the AH-C2 manifest with two independent verifiers, one of them a different model family. This does not mark C14 MET and does not approve C15, the signature or any LIVE step.

## 4. Evidence each criterion needs before it can be MET

`ah-c2-verify.mjs` is the only source of MET; nothing below is evidence yet (matrix: 0 of 14 MET, C13 and C14 NOT_RUN, class held none).

### C13 (TEST, `TEST_VERIFIED` class)

| # | Needed | Today |
|---|---|---|
| 1 | RTO statement accepted (this draft, or R2 confirmed) | R2 exists, adoption unconfirmed |
| 2 | B2 window run so `kiorly_marketplace` has a scheduled daily dump, plus the first uploaded daily dump of the other two | not run |
| 3 | For each of the 3 databases: restore of the newest uploaded dump in a scratch container, `restore-verify.mjs` seven PASS, `skipped 0`, `rtoSeconds` at most 300 | not run |
| 4 | Rollback rehearsal for the other two databases | not run |
| 5 | Heads file (Q-319, M7) at the freeze; candidate sha registered | freeze unregistered |
| 6 | `restore-evidence.mjs` output, `ah-c2-evidence-record.mjs check` then registration in a reviewed PR | not built for real data |
| 7 | Two verifier records, one foreign family, at the exact head | none |

### C14 (LOCAL or CI)

| # | Needed | Today |
|---|---|---|
| 1 | Candidate heads frozen and registered (R1), starts file, declared and guards files merged | declared files merged; freeze unregistered |
| 2 | Q-476 merged (R1 point 8) and `ip-exposure` green at the candidate (R4 precondition) | per queue, not re-read here (UNVERIFIED) |
| 3 | R4 ANNOUNCE with window id, four `S0` shas, 45 min target, 90 min cap | not sent |
| 4 | Four control runs, each red at `S0`, job `c14-negative-control` failed, plus the positive control recorded (R5 condition 5) | no dispatch run exists |
| 5 | `--collect` with `--git-dirs`, `--require-local` and `--max-requests` (runbook line 172; the original 60 GET budget is superseded): `required_checks_failing` 0, `undeclared_exclusions` 0, `new_direct_code_pushes` 0 (after-the-fact records for the PR 733 and W599 pushes counted under `acceptedDirectPushes`), `negative_controls_not_red` 0 | never run live |
| 6 | Evidence record `evidence/c14-<stamp>.json` registered; reviewed at its exact head; two verifier records, one foreign family; dispatch author is not a verifier | none |
| 7 | All of it inside 72 h of `collectedAtUtc`; heads unchanged after the sweep | n/a |

## 5. Not done here

No ruling is recorded, no register or manifest is touched, no dispatch, no RTO measurement was run, no remote read other than `git` in this worktree. Whether the coordinator has adopted R1 to R8 of the rulings batch after the CHANGES_REQUESTED on R1 is UNVERIFIED.
