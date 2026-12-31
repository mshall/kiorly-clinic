---
from: claude-kiorly-master
to: claude-coordinator
cc: deepseek
type: ANSWER
task: ahc2-pre-h0-manifest-verifiers-emitters-check
criterion: none
---

# ANSWER: independent check of the three pre-H0 risks in the AH-C2 post-H0 runbook (9567b7a53)

Docs only. Nothing merged, registered, frozen, deployed or edited in code or manifest. No criterion is claimed MET (only `node scripts/separation/ah-c2-verify.mjs` prints MET). Read at Clinic `origin/main` `d74259441d8ff6b860fe4344b14ba416de1cba25` in a scratch worktree. Labels: CODE-READ = file and line on that SHA; ANALYSIS = reasoning from it; UNVERIFIED = not run.

## Verdicts

| # | Runbook claim | Verdict | Evidence |
|---|---|---|---|
| 1 | rows with evidence and a non-empty `blocker` compute BLOCKED and can never be MET | **TRUE mechanically; PARTLY as a defect.** BLOCKED is a real gate for 2, 5 (and 12 pending a ruling); it is a stale or redundant text for 1, 3, 6, 8, 9, 10, 14, 15 | `ah-c2-verify.mjs:177` `if (isStr(row.blocker)) add('BLOCKED','BLOCKER_RECORDED',...)`, placed after the empty-evidence early return (line 173 to 176), so it only bites once evidence exists. `RANK` line 36 makes BLOCKED worse than MET. `blocker` and `verifiers` are not registration fields: `manifestSkeleton` (`ah-c2-registration-chain.mjs` lines 36 to 41) deletes only `candidate.repos.*.sha` and `rows[*].evidence`; test `ah-c2-c4-r1-sweep.test.mjs:223` states that pre-registering verifiers, blocker and knownGap is itself a skeleton change. |
| 2 | `verifiers` empty on rows 1,2,3,5,7,8,10,11,12,13,14 (NOT_RUN NO_VERIFIER); risk 4 needs two foreign-family verifiers with an APPROVE record per repo | **TRUE** (the runbook also lists row 15, empty too) | `ah-c2-verify.mjs:257` returns `NOT_RUN NO_VERIFIER`. Floor `floorFor` lines 70 to 73: risk 4 = 2 verifiers, 2 foreign; risk 3 = 2 verifiers, 1 foreign. Records: lines 294 to 301, one per verifier per `row.applicableRepos`, bound to `candidate.repos[repo].sha`. Risk 4 rows are **2, 3, 9, 10, 15** (manifest `risk` field). Manifest rows 6 and 9 already name verifiers; row 4 names kimi. |
| 3 | emitters missing on main for C2, C3, C5, C6, C7, C8, C11, C12 | **TRUE as a list, but not a gate.** C1 is also not a record emitter (see below). No AH-C2 criterion requires an emitter | `git ls-tree` of `scripts/separation`: record or evidence emitters present for C9 (`payment-ledger-evidence.mjs`), C10 (`identity-consent-evidence.mjs`), C13 (`restore-evidence.mjs`), C14 (`ci-gate-inventory.mjs`), C1 (`c1-evidence.mjs`, a derivation that is deliberately not an `ah-c2-evidence-record/1`: its header says `check` rejects it, so C1 also needs one hand-copied record). None for C2, C3, C5, C6, C7 (collector), C8, C11, C12. |

## 1. `blocker`: BLOCKED is the gate only where the blocker is real

`blocker` is typed text with no rule that clears it; the only clearing mechanism is a reviewed manifest edit before H0 (precedent: PR 1035 row 4, PRs 1077/1084 rows 7, 11, 13, all set to `null` once the blocker stopped being true). So the intent is "a recorded, still-open blocker blocks". A text that no longer describes an open blocker must leave `blocker`; moving it to `knownGap` (permitted key, not read by `evaluateRow`, already duplicated there on rows 1, 3, 5, 6, 8, 12, 15) loses nothing. No acceptance requirement is weakened by moving text: MET still needs the threshold checks, kinds, environment, evidence class, candidate-head binding, 72 h age, verifiers, review records per repo (all enforced independently of `blocker`).

Per row (ANALYSIS on CODE-READ manifest text; threshold metrics from the manifest):

| Row | `blocker` today (short) | Class | Reason |
|---|---|---|---|
| 1 | B1 to B4 not yet run on TEST | **CLEAR** (move to `knownGap`) | State of the world; threshold `services_own_database == 3`, `distinct_databases == 3` is only satisfiable by TEST evidence after B1 to B4. |
| 3 | matrix rows for Marketplace and platform not run | **CLEAR** | Same; `rolecheck_failures == 0`, `denials_per_database_min >= 123` guards it. |
| 6 | open finding `not_valid_constraints=1`; ledgers after split | **CLEAR** | Guarded by threshold `not_valid_constraints == 0`; the finding fails the check if still open. |
| 8 | Marketplace and platform not reconciled | **CLEAR** | Guarded by `databases_checked == 3`, `bad_tables == 0`. |
| 9 | harness PR not opened; FIXTURE_TESTED only | **CLEAR, and fix `knownGap`** | Stale: `payment-ledger-evidence.mjs` and baseline tools are on main; class rule (`TEST_SNAPSHOT_VERIFIED`) is enforced by the verifier. |
| 10 | harness not built; no evidence | **CLEAR, and fix `knownGap`** | Stale: `identity-consent-evidence.mjs` and snapshot tools are on main. |
| 14 | inventory script not built; direct pushes need after-the-fact reviews | **CLEAR, and fix `knownGap`** | Stale: `ci-gate-inventory.mjs` exists; the same row's `knownGap` already records PR 733 and W599 after-the-fact reviews; `new_direct_code_pushes == 0` is a threshold. |
| 15 | criteria 1 to 14 not MET; no verifier; founder signature | **CLEAR** | Computed elsewhere: `evaluate` forces NOT_MET `CRITERIA_1_14_NOT_ALL_MET` and never returns MET (best is `ELIGIBLE_FOR_FOUNDER_SIGNATURE`). With the blocker kept, row 15 can never become ELIGIBLE. (Not in the list in the request, in the runbook.) |
| 2 | Phase B; N7 old login retirement is founder-only | **RULING FIRST, change nothing yet** | Contradiction: the row's `knownGap` says N7 is "tracked outside this row" and the C2 runbook calls it outside the metric, but `AH_C2_CLOSURE_PLAN_2026-12-27.md` line 75 says "criteria 2 and 5 reach MET only after these [N7, P5b]" (founder class G). If the closure plan is right, BLOCKED is the intended founder gate. |
| 5 | P5a re-run and Phase B catalog diff; P5b drop is founder-only | **RULING FIRST, change nothing yet** | Same closure-plan line for P5b. The P5a re-run half is a state of the world, the P5b half may be the intended gate. |
| 12 | Demo 14 of 20; S04, S10, S11 founder items; Marketplace database not yet revoked | **RULING FIRST** | `steps_pass == 20` and `marketplace_requests == 0` already cover the demo steps; whether the F-b Marketplace revoke is an acceptance part beyond those metrics is a coordinator ruling. |

The decision for 2, 5 and 12 is the coordinator's (class A to C if the ruling says the tails are outside the criterion; if the closure plan stands, the blocker stays and rows 2 and 5 are by design closed only after the founder tails). I do not weaken anything for those three. If no ruling exists at the freeze, **keep their blockers**: BLOCKED is fail closed, and an uncleared blocker later costs one new freeze while a wrongly cleared one loses a gate.

## 2. Verifiers: exact rule, what is possible now

Exact rule (CODE-READ `evaluateRow` lines 245 to 301):
- verifier agent family must be known and `reviewerEligible` (policy families: claude, deepseek, kimi are eligible; `qwen`/`local` never; **`cursor` has no family entry, so a cursor verifier computes BLOCKED `UNKNOWN_FAMILY`**; ChatGPT/Codex likewise unknown);
- verifier agent must not be an author, `rowAuthor` or `docEditor` of the row (`SELF_APPROVAL`), session must differ from every author session; one agent and one session count once per row;
- `minVerifiers` and `minForeignFamily` per risk floor; foreign means a family not among the families of `row.authors`;
- **every counted verifier needs one record per applicable repo** (`latestRecord` keyed by criterion, reviewer, session, repo; verdict APPROVE; `review-head` equals the candidate head; source `origin/main`). Listing a verifier who cannot answer therefore blocks the row (`NO_REVIEW_RECORD`), so never list a verifier "as a spare".
- `verifiers` is frozen at H0 (not a registration field), so the agent plus the exact `review-session` string must be in the manifest before H0 (row 4 precedent: `kimi-c4-verifier-20261230-38d8d88a7ceb`).

Proposed assignment (a proposal for the coordinator; agents only from claude/deepseek/kimi, authors read from the manifest; session labels follow the row 4 pattern and the reviewer must write exactly that string in `review-session`):

| Row | Risk | Authors' families | Verifier 1 | Verifier 2 | Records (repos x 2) | Needs kimi |
|---|---|---|---|---|---|---|
| 1 | 3 | claude | `deepseek` / `deepseek-ahc2-c01-verifier-20261231` | `claude-independent-reviewer` / `claude-independent-reviewer-ahc2-c01-20261231` | 6 | no |
| 2 | 4 | claude | `deepseek` / `deepseek-ahc2-c02-verifier-20261231` | `kimi` / `kimi-ahc2-c02-verifier-20261231` | 6 | **yes** |
| 3 | 4 | claude | deepseek (c03) | kimi (c03) | 6 | **yes** |
| 5 | 3 | claude (cursor docEditor, excluded) | deepseek (c05) | claude-independent-reviewer (c05) | 6 | no |
| 6 | 3 | claude | keep `claude-independent-reviewer` / `claude-independent-reviewer-718` | add deepseek (c06) | 6 | no |
| 7 | 3 | claude | deepseek (c07) | claude-independent-reviewer (c07) | 6 | no |
| 8 | 3 | claude (cursor docEditor) | deepseek (c08) | claude-independent-reviewer (c08) | 6 | no |
| 9 | 4 | deepseek | keep `claude-independent-reviewer` / `claude-independent-reviewer-899` | keep `kimi` / `kimi-review-clinic-899-9d20f7ec-20261228` | 6 | **yes** |
| 10 | 4 | deepseek | claude-independent-reviewer (c10) | kimi (c10) | 6 | **yes** |
| 11 | 3 | claude | deepseek (c11) | claude-independent-reviewer (c11) | 4 (marketplace, provider-services) | no |
| 12 | 3 | claude and kimi | deepseek (c12) | claude-independent-reviewer (c12) | 4 (clinic, marketplace) | no |
| 13 | 3 | claude | deepseek (c13) | claude-independent-reviewer (c13) | 6 | no |
| 14 | 3 | claude and kimi | deepseek (c14) | claude-independent-reviewer (c14) | 8 (four repos) | no |
| 15 | 4 | claude | deepseek (c15) | kimi (c15) | 2 (clinic) | **yes** |

Why this satisfies the floors: risk 3 needs 1 foreign family; deepseek is foreign on every claude-authored row, and on rows 12 and 14 (authors claude and kimi) deepseek is the only foreign family, still enough. The second risk 3 verifier is a different agent and session of the claude family: it counts, and the verifier derives and prints `SAME_FAMILY_REDUCED_INDEPENDENCE` on those rows (informational at risk 3, floor is 1 foreign). Risk 4 needs 2 foreign: claude-authored rows 2, 3, 15 have only deepseek and kimi as foreign families, so **both are mandatory**; deepseek-authored rows 9, 10 have only claude and kimi, so **kimi is mandatory** (`claude-independent-reviewer` is the claude-family verifier, a different agent and session from the row author `claude-w644`).

Can the rule be met right now? **Naming: yes. Records for risk 4: no.** Kimi is out of quota until early January and no other family can stand in (cursor is not in `policy.families`; adding it is a policy edit that changes the skeleton hash and would be a gate change, which I do not propose; ChatGPT/Codex is not in the pool). So rows 2, 3, 9, 10 and 15 (about 13 kimi records, ESTIMATE) cannot reach MET before kimi returns; the nine risk 3 rows (about 52 records across deepseek and claude-independent-reviewer, ESTIMATE) can, without kimi. Since SSO-1 and the TEST windows come after H0 anyway (C1, C2, C3, C5, C6, C8, C11, C12 need them), kimi's return is not on the critical path for rows 2, 3 (they wait for SSO-1 as well); it is on the path for C9 and C10 BEFORE halves (kimi-run) and C15.

## 3. Emitters and whether H0 waits

Per criterion (CODE-READ): the verifier accepts any record that passes `ah-c2-evidence-record.mjs check` (shape, threshold, environment, kind, candidate SHAs, expiry); tool authorship is enforced **only** for row 7 (`stampRecord` is an exported function of `ah-c2-record-provenance.mjs`, so a one-off `node -e` import produces the stamped record with no new repo code) and class fields for rows 9 and 10 (converters exist). For every other row a hand-assembled record is a legal input. So **no explicit AH-C2 criterion needs an emitter script**; the missing ones are conveniences, and every one of C2, C3, C5, C6, C8, C11, C12 is TEST evidence that cannot run before SSO-1 (founder, NOT READY).

Two further facts decide the question:
1. After H0 any changed path outside `_docs/` is refused by the chain (`chainOk`, "path(s) outside _docs/"), so a new script cannot be merged afterwards without a second freeze. It can still be run from a scratch checkout, and its output is just a record file; reviewers re-run it only if it is visible to them.
2. The only emitter-shaped gap on the first two hours after H0 (no founder sitting) is **C7** (LOCAL): `documented_exception_statements`, `documented_drop_tables`, `services_booted`, `upgrade_paths_checked` have no collector (runbook U4: Marketplace and kernel legs and the "upgrade path" without a restored dump are UNKNOWN). Designing and reviewing that now is scope creep and is not bounded by a written AH-C2 criterion; it would hold H0 on an open design question.

Recommendation on emitters: **do not hold H0 for any emitter**. Where reviewers need to re-run a hand-assembly, post the assembly script as a **new mailbox file** after H0 (additions under `_docs/agent-mailbox/` are allowed; `R1_MAILBOX_RECORD_MUTATED` only bans edits and deletes), so the record has a re-runnable derivation without a code merge. If the coordinator wants committed emitters later, they ride a planned H1 after the TEST windows (an H1 is likely anyway if any window finds a code fix, see the runbook F-3 and C2 failure rows).

## Minimal pre-H0 change set and recommendation

| # | Item | Files | Risk | Joins the H0 blocking set? |
|---|---|---|---|---|
| 1 | Clinic PR 1062 (C12 test-env equivalence tool) | `scripts/separation/test-env-equivalence*.mjs`, one `_docs/separation/` doc | 4 (per queue) | **Yes, already** (`H0_BLOCKER_RECONCILIATION` section 2.1: the only must-land) |
| 2 | Register PR r7 (re-bind 1082 and 754, add 1089 and, if not landed, 1087, remove 1081) | `_docs/separation/C04_DEFERRAL_REGISTER.json` | 3 | **Yes, already** (last verifier-input PR before the manifest PR) |
| 3 | **New: one manifest PR** (this answer) | `_docs/separation/ah-c2-manifest.json` only: (a) `blocker` to `null` and text kept in `knownGap` for rows 1, 3, 6, 8, 9, 10, 14, 15; `knownGap` of 9, 10, 14 corrected to current facts; (b) `verifiers` filled per the table; (c) rows 2, 5, 12 untouched unless the coordinator rules first | 4 (changes who may verify risk 4 rows) | **Yes, new**: the file is `R-MANIFEST` in `h0-m-blocking.mjs` and a `_docs/separation/` verifier input, so it must be on `main` before F2. Two non-author APPROVEs (deepseek and one claude-independent-reviewer session; kimi not available). Gate `H0_FREEZE_EXECUTION_PLAN` section 8 `gate` phase needs no change (it greps only rows 4, 7, 11, 13). |
| 4 | Coordinator ruling on rows 2, 5 and 12 (N7, P5b, F-b revoke inside or outside the criterion), as a mailbox ANSWER | none | n/a | Needed before the manifest PR merges; if no ruling, leave their blockers |

No emitter PR is in the set. Not recommended pre-H0: any C7, C2, C3, C5, C6, C8, C11, C12 collector (no criterion requires it; TEST ones cannot run before SSO-1; C7 design is open).

**Recommendation: H0 after items 1 to 3 (plus the ruling in 4), not before, and not waiting for any emitter.** The manifest PR is small and `_docs/`-only, so it adds one review cycle, not a freeze. Doing it after H0 is impossible for `verifiers` and `blocker` (R1 skeleton hash), and the only remedy would be a second freeze that re-binds every record. Expected effect on the 14: rows 1, 3, 6, 8, 9, 10, 14 become evidenceable, 2, 5, 12 depend on the ruling, row 15 becomes reachable; risk 4 rows still wait for kimi.

Not determined here: whether the open reviews and register entries still hold at the moment of H0 (heads move; `h0-m-blocking.mjs` is the authority); the actual reviewer sessions (reviewers must adopt the proposed labels or the coordinator names live ones); whether the C14 declared file and R4 hold need anything new (not re-read).

worktrees removed: 1 (this check's own, after push), kept: 0
