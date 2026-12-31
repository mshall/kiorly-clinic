# Coordinator rulings batch for the separation closure blockers (28 Dec 2026)

Status: **RULINGS, docs only, INERT.** Written by the coordinator role. No workflow was dispatched, no ref was pushed for a test, no database, TEST, LIVE or AWS call was made, no manifest, script, threshold or declared file is edited by this file. **No criterion is claimed MET**; the closure verifier reads `NO_GO` and MET is only ever the output of `node scripts/separation/ah-c2-verify.mjs` after independent review.

Closes the "action 1" gap of `CRITICAL_PATH_TO_CLOSURE_2026-12-28.md` section 8 and its open design question (section 6). Rows served: Q-454 (declared exclusions and `requiredChecks`), Q-455 (push-hold protocol), Q-387 (manifest text), Q-319 and Q-428 (heads), Q-425 and Q-446 (C7), M6 of `C13_C14_READINESS_2026-12-28.md` (RTO).

Labels: **CODE-READ** (read from a file on Clinic `origin/main`, read 28 Dec 2026 about 12:45Z), **RULING** (a coordinator decision in this file; it is permission and procedure, not evidence), **UNVERIFIED** (nobody has checked), **FOUNDER-ONLY** (not ruled; named at the end). No `gh` call was used for this file.

## 0. Summary

| # | Subject | Ruling in one line | FOUNDER-ONLY part |
|---|---|---|---|
| R1 | Head registration rule | Records bind to the frozen candidate set BEFORE the registration commit; registration-only descendants of the Clinic head are accepted by a checked rule; the three other repos stay strict | none |
| R2 | RTO statement | RTO belongs to C13, not C9 or C10; 300 s per TEST database for the restore step, RPO is the dump interval; no production or LIVE figure | any production or LIVE RTO or RPO commitment |
| R3 | C14 declared inputs | `requiredChecks` is `ci-required`, app 15368, in all four repos; three non-per-PR checks declared as explicit exclusions; the 248 scanner-observed ids stay unaccepted until reviewed per id | branch-protection or required-status edits (F10) |
| R4 | Push hold for the C14 sweep | ANNOUNCE and RELEASE by mailbox; hold on the four mains; hard cap 90 minutes; abort and repeat rule | none |
| R5 | C14 dispatch authority | V22.5-D8 governs and supersedes ruling `20261228T0800Z` item 1 for the one control workflow, under stated conditions | any MFA or protected-setting step (F3) |
| R6 | C7 option | Take the additive, reversible path (documented, hash-pinned, expiring exceptions); no threshold text edited yet; no table is dropped | any `DROP TABLE`, any lowering of correctness or integrity |
| R7 | `TEST_SNAPSHOT_VERIFIED` manifest text | Exact JSON for rows 9 and 10 given; registered only after PR 920 merges and verifier-side class enforcement lands | none |
| R8 | Red `ip-exposure` and `security-scan` | Neither blocks C1 to C14 unless a criterion or the aggregate requires it (UNVERIFIED until Q-464); `ip-exposure` must be green before the candidate head freeze | none |

## R1. Head registration rule (before or after the manifest-registration commit)

> Amended after independent review (CHANGES_REQUESTED at 7324ad20): F1, F2, F3
>
> Amended again after re-review (CHANGES_REQUESTED at 124d7b53): F2 input set completed
>
> G1..G3 applied after APPROVE at acec2868 (needs re-review)
>
> B1 + N1..N4 applied after CHANGES_REQUESTED at 601cdb06 (needs re-review)
>
> B2 + cites applied after CHANGES_REQUESTED at aecb3b0e (needs re-review)

**Question.** Registering evidence edits `_docs/separation/ah-c2-manifest.json` in a reviewed Clinic PR, which moves the Clinic head. `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` section 6 lists a diff to `ah-c2-manifest.json` as invalidating. The verifier compares each record's `shaSet` to `candidate.repos.*.sha` (`STALE_HEAD`) and the candidate to the remote head file (`MOVED_REMOTE`, `ah-c2-verify.mjs` lines 176 to 180, CODE-READ). Without a rule the sweep invalidates itself.

**Ruling.** Records bind to the candidate set **BEFORE** the registration commit.

1. **Definitions.** `H0` is the Clinic `main` SHA that is the parent of the first commit writing `candidate.repos.*.sha`. The candidate set `S0` is `H0` plus the `main` SHAs of Marketplace, provider-services and backend-components recorded in that same commit. Every record's `shaSet` is `S0`. Registration commits are children of `H0`; they are not part of `S0`.
2. **Registration-only descendant (Clinic only).** A later Clinic head `T` is accepted as "the candidate has not moved" only if all four hold: (a) `H0` is an ancestor of `T`; (b) every path in `git diff --name-only H0..T` is under `_docs/` AND is not in the **verifier input set** below; no path under `scripts/`, `apps/`, `.github/`, `package*.json`, `apps/api/prisma/` or any other code path; (c) the manifest at `T` and at `H0`, each with **exactly** these fields removed and nothing else, have the same canonical-JSON sha256: `candidate.repos.clinic.sha`, `candidate.repos.marketplace.sha`, `candidate.repos.provider-services.sha`, `candidate.repos.backend-components.sha` (the registered shas) and `rows[*].evidence` (the whole array of each row). Everything else stays in the hash, including `rows[*].verifiers`, `thresholds`, `requiredEvidenceKinds`, `allowedEnvironments`, `applicableRepos`, `verifierRequirement`, `founderGate`, `risk`, `authors`, `policy` and the `candidate.note`. `rows[*].verifiers` is NOT excluded (strict side; `ah-c2-verify.mjs` lines 35 and 112 validate it and the risk floors at line 44 depend on it): a registration PR may touch only the excluded fields, and a PR that must also change `verifiers` is not a registration-only descendant and moves the candidate (re-freeze at a new `H0`); (d) no file of the verifier input set differs between `H0` and `T`.
   **Verifier input set (explicit list; derived from `scripts/separation/ah-c2-verify.mjs` and section 6 of `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md`).** Any path below that appears in `git diff --name-only H0..T` refuses the descendant, except the manifest, which is governed by (c) instead:
   - `_docs/separation/ah-c2-c14-declared.json` (C14 `requiredChecks`, declared exclusions, negative controls);
   - `_docs/separation/ah-c2-c14-declared-guards.json`;
   - `_docs/separation/ah-c2-manifest.json` (only the fields excluded in (c) may differ);
   - `_docs/separation/AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` (head table and invalidation rule);
   - `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` (the C4 `--claimed` table read by `scripts/separation/ah-c2-c4-independent.mjs`);
   - `_docs/separation/tools/*.mjs` (executable scans: `ah-c2-p12-01-w1-callsites.mjs`, `ah-c2-p12-02-sends-scan.mjs`, `v21-ownership-matrix-scan.mjs`, and their tests);
   - `_docs/separation/AH_C2_15_CRITERIA_*` (the remeasure and recheck records; the C4 foreign-record JSON is embedded there);
   - **catch-all:** any file under `_docs/separation/tools/` and any other file under `_docs/separation/**` (the verifier, declared and evidence area), and any `_docs/` file named as an input by an evidence record `command` or `inputs` field, regardless of extension, is an input and refuses the descendant. The earlier catch-all of every `*.mjs`/`*.js`/`*.cjs`/`*.ts`/`*.sh` file under all of `_docs/` is narrowed to this set (G-narrowing: it over-reached, about 25 unrelated `_docs/` files outside `_docs/separation/` would have blocked a descendant `T`; `_docs/separation/tools/` stays extension-agnostic). (N1 applied after APPROVE at acec2868.) Read-through of `scripts/separation/*.mjs` and the manifest found no other `_docs/` input: the verifier and C14 sweep read only the manifest, the two C14 declared files (by path), the evidence files the manifest references, and `_docs/agent-mailbox/` (covered below); the remaining C4 inputs (`schema.prisma`, `model-databases.json`, zones) live in other repos or under `apps/`, not under Clinic `_docs/`.
   - every evidence file that a manifest `rows[*].evidence[].file` entry already references at `H0` (the verifier re-hashes them; a changed byte is a mismatch). Adding a NEW evidence file is allowed only when the same registration commit references it from an excluded `rows[*].evidence` entry with its sha256.
   Mailbox review files under `_docs/agent-mailbox/` are read as review records (`ah-c2-reviews-from-mailbox.mjs`, trusted source `origin/main`); they are bound by their own `review-head` and `review-session` fields and are checked by the verifier, so adding them is allowed; editing or deleting an existing mailbox file that is part of a record is not allowed by this ruling. **Plain statement (G1):** today the verifier does NOT enforce this: it never hashes mailbox files, and `acceptedRecord.sha256` is inert (CODE-READ `scripts/separation/ah-c2-verify.mjs`). The control is the pinned review ref in point 9 below; hashing mailbox files is an OPTIONAL later hardening (Q-476 follow-up), not a prerequisite of closure.
   **Ordering.** Any edit of the manifest other than the excluded fields, including the R7 edit of `allowedEnvironments` for rows 9 and 10, must land BEFORE `H0` is chosen (the candidate set is frozen at `H0`). Such an edit is not an allowed post-`H0` change. `H0` must also be at or after the Q-476 merge (code path), so the check exists when the set is frozen.
   **Amendment of section 6 (explicit carve-out).** Section 6 of `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` is amended by this ruling for the Clinic head only: its first table row lists a diff to `ah-c2-manifest.json` as invalidating; from this ruling that holds EXCEPT a diff confined to the fields excluded in (c) (the four registered shas and `rows[*].evidence`), which does not invalidate. Every other part of section 6 is unchanged: the `scripts/separation/*` and `apps/api/prisma/**` invalidation, the other rows of the table and all rules for rerun or keep, because (b) forbids those paths. The text of section 6 itself is not edited here; a later reviewed PR may add a pointer to this carve-out.
3. **The other three repos stay strict.** No descendant allowance: their remote head must equal their entry in `S0`, or the affected records are invalidated per the section 6 table.
4. **`STALE_HEAD` stays strict.** Record `shaSet` must equal the registered candidate; only the `MOVED_REMOTE` comparison for `clinic` gains the descendant clause.
5. **C14 binds to `S0`, not to "main at collect".** Controls are dispatched on a pin ref at the exact `S0` SHA (R5) so the control SHA equals `S0`. This replaces "current `main` at the moment of collect" of ruling `20261228T0800Z` section 1 for the head selection only, because the founder decision of 28 Dec 2026 on C9 and C10 (section 1 point 4 of `20261228T1105Z-claude-coordinator-to-kimi-deepseek-cursor-ANSWER-founder-c9-c10-loopback-and-freeze.md`) later fixed exact SHAs.
6. **Choice of `H0`.** `H0` is the latest Clinic `main` commit that carries a `ci-required` check run with conclusion `success` by app 15368. A `[skip ci]` docs commit may sit above it; it is then a registration-only descendant under point 2. Whether the collector tolerates a head with no `ci-required` run is UNVERIFIED (`C14_NEGATIVE_CONTROL_PREP_Q439` section 4 item 4); this point avoids the question.
7. **One registration PR per sweep** where possible, so the manifest is edited once; the first registration (setting `candidate.repos.*.sha` for the C9 and C10 freeze) is its own PR and its parent is `H0`.
8. **Interim, until the verifier implements points 2 to 4.** The verifier cannot read git, so today it would report `MOVED_REMOTE` after the registration PR merges. New row **Q-476** builds the check (a small script writes a registration-chain file that the offline verifier reads and that a reviewer can re-derive). Q-476 is a **hard prerequisite of the C14 sweep and of the C15 independent run**. Before it merges, the only permitted use of the rule is a dry run on the registration PR checkout while Clinic `main` still equals `H0` (R4 hold); that dry run is not a MET claim.
9. **Closure-run inputs (G1 to G3; CODE-READ of `ah-c2-verify.mjs` and `ah-c2-reviews-from-mailbox.mjs`).** Three inputs of the verifier are otherwise moving or external:
   - **Definition of T.** `T` is the pinned closure-candidate commit of the Clinic repo on `origin/main` at run time: the exact Clinic head the run verifies, given as a full 40-hex sha (never a ref name). `T` must equal `origin/main` or be an ancestor of it, must be a descendant of `H0`, and **must also pass the point 2 (a) to (d) check against `H0`** (N4). The Clinic entry of `heads.json` for the run is `T`.
   - **G1, review records.** `ah-c2-reviews-from-mailbox.mjs` line 116 defaults to `--ref origin/main`, and `ah-c2-verify.mjs` lines 126 to 131 take the latest record per reviewer, so an APPROVE or CHANGES_REQUESTED mailbox file posted after `H0` changes the outcome without touching any frozen path. Therefore the final closure run and every run counted toward closure MUST read the reviews at `T`, never at the moving `origin/main`. **Label problem (B1 of the independent review at 601cdb06):** with `--ref <sha>` the collector labels each record `source` with that sha (lines 116 and 122), while the verifier requires `source` equal to `origin/main` (`ah-c2-verify.mjs` line 244; `trustedReviewSource` in `ah-c2-manifest.json` line 38), so a plain `--ref <T>` run would report `UNTRUSTED_REVIEW_SOURCE` for every counted verifier. **Fix (reviewer option (i), chosen over (ii) git-archive scratch dir because it keeps one tested code path, and over (iii) because the trusted-source rule is NOT changed):** Q-476 adds a `--source <label>` option to the reviews collector that also applies with `--ref` (default stays the `--ref` value, additive, red-first tested). The closure-run recorder invokes `--ref <T> --source origin/main` ONLY IF `git merge-base --is-ancestor <T> origin/main` succeeds at run time (so the label stays truthful: the records come from a commit contained in `origin/main`); it records both the `T` sha and the `origin/main` sha seen at run time in the run log. If the ancestor check fails, the run is INVALID (not a pass). Verdicts posted after `T` do not count for that run; a later run on a new `T` may count them. The verifier and the manifest trusted-source rule are unchanged; no gate is weakened.
   - **Mailbox stability between H0 and T (N2).** New mailbox files are additions after `T`, which the pinned ref ignores, so they are allowed. The recorder runs `git diff --no-renames --name-status H0..T -- _docs/agent-mailbox/` with `H0` and `T` as full 40-hex shas, and **EVERY entry must have status `A`**; any other status (`R`, `C`, `M`, `D`, `T`, or anything else) refuses the run with reason code `R1_MAILBOX_RECORD_MUTATED` (B2). `--no-renames` makes a rename a `D` plus an `A`, so a renamed-and-edited record (which also changes the filename timestamp that decides the latest review) cannot pass as `R`.
   - **G2, remote heads.** `--remote-heads <file>` is an external input (`ah-c2-verify.mjs` lines 179 to 180 and 317 to 318). Every closure run records the sha256 of the `heads.json` file it passed, and the sha256 of the generated reviews JSON (N3).
   - **G3, clock.** The clock (`--now` or `Date.now()`, line 259) drives `maxEvidenceAgeHours` and `validUntilUtc` (lines 184 to 190). Every closure run records the `--now` value it used (an explicit `--now` is required for counted runs).
   Q-476 follow-up: the closure-run recorder refuses a review ref other than the pinned `T`, applies the ancestor check, `--source origin/main` labelling and the mailbox all-`A` check above (`--no-renames`, reason code `R1_MAILBOX_RECORD_MUTATED`), and records `T`, the `origin/main` sha, `now`, the heads hash and the reviews JSON hash. Until it exists, the run log carries these values by hand and a reviewer re-derives them (the manual label step needs the Q-476 `--source` option, so no counted run happens before Q-476 merges, per the Ordering rule). No criterion is MET by this point.

**Basis.** Candidate head set doc sections 2 and 6; manifest `policy.maxEvidenceAgeHours` 72; `CRITICAL_PATH_TO_CLOSURE` section 6 open question; founder decision `20261228T1105Z` point 4 (freeze only the exact candidate SHAs); `ah-c2-verify.mjs` lines 176 to 180.

**Does not weaken a gate.** No threshold, kind, environment or verifier requirement changes; the evidence age limit stays 72 h; the invalidating-path rule keeps every code path; the equality check for three repos and `STALE_HEAD` is untouched; the new clause is narrower than "any manifest diff invalidates" only for the two registration fields, and it is machine-checked (point 2c).

**Unblocks.** The C9 and C10 early registration (Q-383, Q-428), the sweep (C4, C13, C14), C15 independent run. Removes the loop `register, head moves, MOVED_REMOTE, re-collect`.

**Evidence label.** RULING. The check itself is UNVERIFIED until Q-476 is built and red-first tested.

## R2. RTO statement

**Question.** What RTO statement stands for the C9 and C10 snapshot work and the restore work?

**Ruling.**

1. **C9 and C10 carry no RTO threshold.** Manifest rows 9 and 10 gate data reconciliation (zero unexplained discrepancies), not restore time (CODE-READ: no RTO metric in those rows; the string RTO appears in none of the three C9 and C10 runbook files and in neither row). The loopback restore time is recorded as a number in the snapshot identity record (Q-382) and is not a pass or fail input.
2. **The RTO that exists is C13 (M6 of `C13_C14_READINESS`).** Statement adopted for the TEST drill, as drafted in `20261228T2358Z-claude-c13-to-claude-coordinator-DRAFT-rto-statement-for-signature.md`: for each of the three TEST databases `platform`, `kiorly_provider` and `kiorly_marketplace`, restoring the newest daily-uploaded dump into a private scratch PostgreSQL container, measured from the start of the restore to the exit of `restore-verify.mjs`, takes **at most 300 seconds** per database. The target covers data restore and verification only, not application start, migration or cutover.
3. **RPO for the backup-only path** is the dump interval (one day today); the loss window is reported as a number and never claimed zero. RPO 0 is claimed only for the freeze-and-replay rollback method and only with the measured count.
4. The 300 s figure already exists as the code constant `DEFAULT_RTO_MAX_SECONDS` and in the harness spec B4 (CODE-READ); accepting it removes the word PROPOSAL from the row text in a later reviewed PR, with no change to the constant or any threshold.

**Basis.** Harness spec `AH_C2_C10_C13_C15_HARNESS_SPEC_2026-12-27.md` B4 and its coordinator-decision list; `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` (measured 8.98 s and 22.17 s on a scratch restore); `AH-C2-WS4-RESTORE-TIMING-SYNTHETIC-2026-12-26.md` (worst synthetic 60.3 s on a loaded host); the same record's context targets (pilot RTO at most 8 h, SC-08; Provider Sites proposal 15 min). 300 s is stricter than both context targets. The real dump sizes are UNVERIFIED until the window run.

**FOUNDER-ONLY, not ruled.** Any RTO or RPO commitment for LIVE or for production, and any change to the SC-08 pilot targets. This ruling is a TEST drill ceiling only.

**Unblocks.** M6 and the C13 window steps (C13-1 to C13-6); heads (M7) stay with R1.

**Evidence label.** RULING; no restore of a real dump has run (UNVERIFIED).

## R3. C14 declared exclusions and `requiredChecks`

**Question.** What goes into `ah-c2-c14-declared.json` for the three new `nc-<repo>` controls and the four `repos.*` entries (Q-454)?

**Ruling.**

1. **`requiredChecks` is `["ci-required"]` and `checkAppId` is `15368` in all four repos**, using each repo's own aggregate job: Clinic `ci-required` in `ci-test.yml`; Marketplace `ci-required` in `ci.yml` (aggregate logic `.github/ci/aggregate.sh`); provider-services and backend-components `ci-required` in `ci.yml` (workspace composite `aggregate`). Source: declared draft and queue rows Q-451 to Q-453 (CODE-READ). The mandatory job list is the `needs:` list of the `ci-required` job as read at the candidate SHA by control N1; it is not copied into the declared file. Verify the name in each repo's own file before the declared file is edited. Clinic at the candidate is UNVERIFIED until a `ci-required` run exists at `H0` (R1 point 6).
2. **Declared exclusions for checks that do not run per pull request.** Each is a declared exclusion, named, with an exit condition; none is silent and none is added to `requiredChecks`:

| Check | Repos | Why it is not per-PR (CODE-READ) | Exit condition |
|---|---|---|---|
| `security-scan` | all four (workflow file exists in each; Clinic and Marketplace scheduled runs seen red) | `on: schedule` (Mondays 03:23 UTC, staggered) plus `workflow_dispatch` | none while it stays a scheduled scan; findings are tracked by Q-464 and Q-465 and reported in the C15 non-claims; if the founder makes it required, it moves into `requiredChecks` |
| `ip-exposure` | Clinic and Marketplace (provider-services and backend-components: UNVERIFIED) | `on: push` to `main` plus `workflow_dispatch`, post-merge only | removed when the trusted pre-merge layer of V22.5-D2 (Q-431) runs per PR and is part of the `ci-required` needs; until then the post-merge result is read under R8 |
| `c14-negative-control` | all four | `workflow_dispatch` only, never required, no push or pull_request trigger | none; it is the control, not a gate |

3. **The scanner-observed exclusions are not accepted in bulk.** The declared draft lists 248 observed ids (Clinic 72, Marketplace 116, provider-services 43, backend-components 17), all marked `proposal: true`. The coordinator accepts or rejects **per id** after the three control PRs (Q-451 to Q-453) exist and after the independent review; an id is accepted only with a non-empty `exitCondition` and only if it cannot mask the `ci-required` result of the required job set. Marketplace report-only recorder steps and `data-split-baseline-scratch` (named in Q-454) are decided in that pass, not here. Until then the count stays "unaccepted" and C14 cannot read MET.
4. **Negative-control declarations.** The four `nc-<repo>` entries keep workflow `c14-negative-control.yml`, event `workflow_dispatch`, failing job `c14-negative-control`. Their `status` text ("no workflow_dispatch is authorised") is stale after R5 and is updated by whoever edits the declared file (cursor, normal docs PR, claim the path).
5. **No tool, threshold or metric change.** `required_checks_failing`, `undeclared_exclusions` and `negative_controls_not_red` keep their definitions.

**Basis.** `ah-c2-c14-declared.json` (`repos.*.requiredChecks`, `observedExclusionCounts`, `negativeControls`); `.github/workflows/ip-exposure.yml` and `security-scan.yml` triggers; queue rows Q-451 to Q-455; `C14_NEGATIVE_CONTROL_PREP_Q439` section 1.

**FOUNDER-ONLY, not ruled.** Creating or editing GitHub branch protection or required-status settings (F10 of the closure windows list; V22.5-D9 "Branch protection" is approved in principle, with readback by Q-442). This ruling only names what `requiredChecks` means for the C14 collector.

**Unblocks.** Q-454 (PARTIAL, see queue), the C14 declared PR (cursor), the three control PRs' acceptance criteria.

**Evidence label.** RULING (names CODE-READ from the declared draft); whether GitHub publishes any required-check list on the repos is UNVERIFIED (Q-464, Q-442).

## R4. Push-hold protocol for the C14 sweep (Q-455)

**Question.** How is Clinic `main` (and the other three) held still for the sweep without stalling other agents?

**Ruling (procedure; this file starts no hold).**

1. **Preconditions (go/no-go).** All items of `C14_NEGATIVE_CONTROL_PREP_Q439` section 4, plus: Q-476 merged (R1 point 8); R3 declared file merged; `ip-exposure` green at the candidate (R8); three control PRs merged; the C1 to C13 windows that merge code are finished.
2. **ANNOUNCE.** The coordinator sends one mailbox file `<UTC>-claude-coordinator-to-all-ORDER-c14-sweep-hold-start.md` with `scripts/mailbox-send.sh`, containing: window id `c14-<UTC stamp>`, the four `S0` SHAs, expected duration **45 minutes**, hard cap **90 minutes**, the RELEASE condition. The hold is in force from the moment the ANNOUNCE commit is visible on `origin/main`. No waiting period is added before it takes effect; an agent that has not read it yet is covered by the pre-dispatch head check below.
3. **What agents hold, from ANNOUNCE until RELEASE.** No push to and no merge into `main` of the four repos (Clinic, Marketplace, provider-services, backend-components): neither code nor docs nor mailbox. Allowed during the hold: local commits, pushes to feature branches, opening or updating PRs, reviews written locally, CI runs, scheduled jobs. Queued mailbox and queue edits are pushed after RELEASE (rebase first, normal push, never force). The only writes by anyone else are none; the coordinator's own writes are the ANNOUNCE, the optional pin refs `refs/heads/c14-nc/<repo>-<sha12>`, the dispatches (R5) and the RELEASE.
4. **Heads.** After ANNOUNCE lands, the coordinator reads `git ls-remote ... refs/heads/main` of the four repos, writes `heads.json`, and requires that it equals `S0` (Clinic: equal or a registration-only descendant under R1 point 2). Repeat the read after the last run finishes and after `--collect`. Any mismatch on any repo aborts the sweep.
5. **Budget.** `gh api rate_limit` core remaining at least 600 before the collect; the 60 GET plus one GraphQL budget is superseded by the merged collector (`--max-requests 600` with `--git-dirs` for all four repos, call count measured at about 212 on the real window); `starts.json` derived as in the prep doc.
6. **Duration cap (numeric).** Target 45 minutes, hard cap **90 minutes** from ANNOUNCE (basis: prep doc ESTIMATE under 30 minutes for four 5-minute jobs plus collect; critical path ESTIMATE 1 to 2 hours; 90 is the working ceiling, not a measurement). At 45 minutes the coordinator posts a status line if the collect has not finished. At 90 minutes the hold ends with RELEASE `ABORTED` whatever the state.
7. **RELEASE.** After `--collect` finishes and `heads.json` re-check passes, the coordinator sends `<UTC>-claude-coordinator-to-all-ORDER-c14-sweep-hold-release.md` (same script) with outcome `COLLECTED` or `ABORTED`, the run ids and the head check result. Agents may push again from that message.
8. **Abort rule.** A moved head, a push or merge by anyone during the hold, a control run on another SHA, a green control (alarm) or the 90-minute cap: evidence from that repo is discarded (not counted), the cause is recorded, runs stay in Actions history, pin refs are deleted, and the sweep repeats at the next quiet moment under a new window id. At most **3 attempts in 24 hours**; a fourth needs a written root cause from the coordinator. A violating push is not reverted and never force-pushed; it is recorded and the sweep repeats.
9. **After RELEASE.** Docs, mailbox and queue pushes resume. Merges that touch an invalidating path (candidate head set section 6) stay frozen on the four mains until the registration PR (R1 point 7) has merged and the final verifier run is recorded, inside the 72-hour evidence window. Reviewers for the registration PR are named in the ANNOUNCE.

**Basis.** `C14_NEGATIVE_CONTROL_PREP_Q439` sections 2, 4 and 6; `CRITICAL_PATH_TO_CLOSURE` section 6; Q-455 row; global rule "no calendar waits" (policy section 15): the cap is a safety ceiling for a hold, not a waiting period.

**Unblocks.** Q-455 (DONE as a procedure), the sweep schedule, Q-439 execution.

**Evidence label.** RULING; UNVERIFIED how many agents read the mailbox event inside the first minutes.

## R5. C14 dispatch authority

**Question.** Ruling `20261228T0800Z` section 1 says no `workflow_dispatch` writes are authorised. V22.5-D8 delegates the C14 negative-control dispatch to the coordinator. Which governs?

**Ruling.** **V22.5-D8 governs.** The founder decision recorded in `_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md` (last changed 2026-12-28T16:04+04:00 by `git log`, MEASURED) is later than the coordinator ruling file (last changed 2026-12-28T01:31+04:00) and a founder decision outranks a coordinator ruling. Item 1 of the `20261228T0800Z` ruling (negative control: no dispatch) is superseded **for this one purpose only**; its other items (declared guards file, start commits, read-only collect, budget now `--max-requests 600`) stand.

Conditions (all must hold, otherwise nothing is dispatched):

1. Only the workflow `c14-negative-control.yml` in the four repos may be dispatched. No other `workflow_dispatch` (`security-scan`, `ip-exposure`, deploy, release, infra) is delegated.
2. The workflow is read-only: `on: workflow_dispatch`, `permissions: contents: read`, no secret, no environment, no network, no deploy, no write (CODE-READ for Clinic; the three other repos are checked at PR review).
3. Synthetic fixtures only, in memory or OS temp; no provider or patient data.
4. Evidence bound to the exact `S0` SHAs (R1), run through the optional pin ref `c14-nc/<repo>-<sha12>` at `S0` or on `main` when `main` equals `S0`; pin refs deleted after use.
5. Both a negative control rejected by the real mechanism and a positive control that passes are recorded (D8 text; prep doc section 1).
6. Inside the 72-hour window and under the R4 hold; branch protections, visibility and security checks untouched.
7. **Delegation recorded:** the run note and the ANNOUNCE cite "V22.5-D8, queue row Q-439" and this ruling; the evidence PR carries the run ids.
8. Independent review: author of the dispatch is not a verifier; two verifier records, one foreign family (prep doc section 7).

**Founder-only only if needed (F3).** A token-scope 403 is a token problem for the token owner; an MFA or protected-setting step, if one appears, is prepared as one exact founder action and is not ruled here.

**Unblocks.** `negative_controls_not_red` can reach 0 honestly; Q-439 execution; the three control PRs have a reason to merge. Does not mark C14 MET.

**Evidence label.** RULING; no control run exists in any repo (UNVERIFIED).

## R6. C7 option choice

**Question.** Which option for the 15 documented Provider drift tables (Q-425, Q-446)?

**Naming first.** `CLOSURE_WINDOWS_SEQUENCE` F1 calls A "documented, hash-pinned, expiring exceptions with named ceilings" and B "keep exit 0, fix the drift (each drop is class G)". `AH_C2_C7_LEDGER_ONLY_TABLES_DECISION_NOTE_2026-12-27.md` calls A "model the 15 tables", B "scope the diff gate to documented exceptions" and C "drop the 15". Mapping: F1-A equals note-B; F1-B equals note-C; note-A (model the tables in the Provider schema) is not in F1.

**Ruling.**

1. **Take the additive, reversible path: F1-A (equals note-B), as a plan and a scratch measurement only.** An allowlist file of exactly the 15 table names plus the one `RewardLedgerEntry_lotId_fkey` constraint line, no patterns; a gate that fails on any name outside it, on a 16th entry, on any row in the 15 tables; an expiry or removal condition with a check that fails after it; CODEOWNERS on the list file; a negative test where a new unmodelled table fails. Q-425 builds and measures it on scratch (3 runs) and proposes the replacement `knownGap` text.
2. **Not chosen:** note-A (modelling 15 tables the Provider does not own, CODE-READ section 1.1 of the note: none is `PROVIDER` or `ALL`; it works against the separation goal and the duplicate-ownership guard) and any drop.
3. **No threshold text is edited by this ruling.** Under V22.5-D9 (C7 threshold) a threshold or measurement logic is corrected only "with documented evidence and independent review" and never by lowering correctness or integrity. The manifest row 7 text change is registered by the coordinator only after the Q-425 MEASURED-SCRATCH note and an independent review that states the restated threshold removes no integrity check.
4. **Founder item F1 narrows** to the drop path: it stays open only if the independent review finds the allowlist path lowers integrity, or if a drop is wanted.

**Basis.** V22.5-D9 row "C7 threshold"; closure windows F1; the decision note sections 1.1, 1.3, 2 (options and risks, including the allowlist-inflation danger and its mitigations, which this ruling makes mandatory).

**FOUNDER-ONLY, not ruled.** Any `DROP TABLE` or other destructive change on a Provider database (class G); any acceptance that the restated threshold is weaker than the original.

**Unblocks.** Q-425 and Q-446 can run to their done condition; C7 re-run at the frozen heads needs no window.

**Evidence label.** RULING; the 15 tables are "empty and unused" only by a scratch rehearsal of 25 Dec (MEASURED-SCRATCH, not re-measured on the Provider database, UNVERIFIED).

## R7. `TEST_SNAPSHOT_VERIFIED` manifest text for rows 9 and 10

**Question.** What exact text does the coordinator register so a loopback restore can satisfy rows 9 and 10 for reconciliation and still cannot carry a runtime class? (Q-387; Clinic PR 920.)

**Ruling.** Register, in rows 9 and 10 of `_docs/separation/ah-c2-manifest.json`, exactly:

```json
"allowedEnvironments": [
  "TEST",
  "TEST_SNAPSHOT"
],
```

in place of `"allowedEnvironments": ["TEST"]`. This is the text proposed in cursor's request `20261228T1136Z-...-REQUEST-review-clinic-920-q387.md` and reviewed by deepseek and kimi (APPROVE at `be5696fd`, `20261228T1244Z` files). Nothing else in either row changes: thresholds, `requiredEvidenceKinds`, `applicableRepos`, verifier requirement, `founderGate`.

Companion wording for the registration PR description and the row `knownGap` (no manifest key is added):

> `TEST_SNAPSHOT` is accepted only for a record of evidence class `TEST_SNAPSHOT_VERIFIED`: source environment `TEST`, execution environment `LOCAL_LOOPBACK`, snapshot id and sha256, schema and migration versions per database. Records of class `LOCAL_VERIFIED`, synthetic or scratch fixtures never satisfy this row. A record executed on `LOCAL_LOOPBACK` cannot carry `TEST_VERIFIED` or `TEST_RUNTIME_VERIFIED`. Runtime items (AFTER measurement, owner-port behaviour, Pay owner side) still require environment `TEST`.

Registration conditions (all):

1. Clinic PR 920 is merged (Q-387 tooling: class check shared by the converter and the record check, `environment: TEST_SNAPSHOT` reserved against unclassed records).
2. **Verifier-side class enforcement has landed first or in the same reviewed PR** (kimi's and deepseek's follow-up on PR 920: `ah-c2-verify.mjs` today parses evidence JSON itself and never calls the class check, so a hand-written unclassed `TEST_SNAPSHOT` record added in a manifest PR could be evaluated). This is part 1 of new row **Q-476** (shared class module imported by both tools, no circular import).
3. The registration is a reviewed PR with the Q-321 front matter, by the coordinator (agents never register this text).
4. Rows 9 and 10 reach MET only when the verifier says so over a record set that includes the runtime items with environment `TEST`; a snapshot-only set is for the data-integrity requirement alone (founder decision `20261228T1105Z` points 1 to 3). Whether the verifier enforces that mix is UNVERIFIED; the independent reviewers check it by hand until it does.

**Basis.** Founder decision `20261228T1105Z` sections 1 and 2; runbook `AH_C9_C10_BEFORE_SNAPSHOT_RUNBOOK_2026-12-28.md` P2 and the converter paragraph (loopback never `TEST_VERIFIED`); the PR 920 reviews.

**Unblocks.** Q-387 registration, then Q-384 and Q-385 evidence records (C9 and C10 BEFORE).

**Evidence label.** RULING; PR 920 behaviour is FIXTURE_TESTED by the reviewers; no measurement exists.

## R8. Red `ip-exposure` on `main` and red scheduled `security-scan`

**Question.** Do they count against any criterion?

**Ruling.**

1. **They do not block C1 to C14** unless the criterion text or the `ci-required` aggregate requires them. The C14 metric `required_checks_failing` reads the check runs named in `requiredChecks` (R3: `ci-required`, app 15368) at the candidate SHA; neither `ip-exposure` (post-merge push only) nor `security-scan` (scheduled only) can be a `needs:` member of `ci-required`, so by R3 they are outside that metric. Whether either is a required status check on GitHub is **UNVERIFIED until Q-464 reads `branches/main/protection/required_status_checks`** (404 means none) and Q-442 reads back protection; this ruling is re-read when those results exist. Both stay declared exclusions (R3) and are listed in the C15 non-claims.
2. **`ip-exposure` must be green before the candidate head freeze.** Basis: V22.5-D1 (remove prohibited wording from current source, workflows, scripts, generated files and artifacts) and V22.5-D2 (post-merge verification is a layer of the permanent standard; "fail safe when verification cannot complete", evidence bound to the exact candidate). A red post-merge exposure check at the head that is frozen means the frozen head is known not to meet D1, so freezing on it would bind every record to a head that fails the founder's own standard. The wording is the coordinator's application of D1 and D2; D2 does not literally contain the sentence "green before freeze". Marketplace `main` was red on `1a408582`, `9b1cafb5`, `b2eafeb4` (MEASURED in `CRITICAL_PATH_TO_CLOSURE` section 1); the fix path is Clinic 929, then Marketplace 722, then Q-432 to Q-435. Details of any finding stay in the private store; nothing about findings is written in any public file.
3. **`security-scan` red does not block the freeze.** Findings are triaged by Q-464 and fixed by Q-465 (dependency bumps change heads, so they land before the freeze when ready, but no closure criterion waits for them). No rule, threshold or advisory is suppressed or allowlisted to turn it green; any such change is coordinator or founder territory.
4. **Independent of C14:** any fix PR that lands after the freeze invalidates records only if it touches an invalidating path (R1 point 2; candidate head set section 6).

**Unblocks.** The freeze decision (when to cut `S0`); Q-464 and Q-465 sequencing; Marketplace PR chain (725, 722, 581) merge order.

**Evidence label.** RULING; criteria text CODE-READ, required-check status UNVERIFIED.

## 9. FOUNDER-ONLY items (not ruled here)

| Item | Where | Why |
|---|---|---|
| Production or LIVE RTO and RPO commitment, any change to SC-08 | R2 | clinical and regulatory risk acceptance |
| Branch-protection and required-status edits (F10), and any MFA or protected-setting step the dispatch needs (F3) | R3, R5 | account-holder controls |
| Any `DROP TABLE` or destructive change on a Provider database; acceptance that a restated C7 threshold is weaker | R6 | class G, irreversible |
| C15 signature (F11) and everything in the closure list F1 to F11 not named above | n/a | unchanged by this file |

No history rewrite, visibility change, MFA, new financial commitment or LIVE action is proposed or ruled in this file.

## 10. Follow-ups opened or updated

| Row | Change |
|---|---|
| Q-454 | PARTIAL: R3 issued; per-id exclusion acceptance and the declared-file PR wait for Q-451 (Marketplace 725), Q-452 and Q-453 |
| Q-455 | DONE as a written procedure (R4); no hold started |
| Q-476 (new) | Verifier: shared class check imported by verify and record tools (R7 point 2) and registration-only descendant clause for the Clinic remote head (R1); tier 4, two foreign-family reviews; prerequisite of the sweep and of C15 |

## 11. Non-claims

0 of 15 criteria are MET; C15 is PENDING. No control run, snapshot, restore or window has been executed by this file. Every statement about TEST or GitHub settings that no one has read is UNVERIFIED. All durations are ceilings or ESTIMATES, not commitments. Rulings are permission and procedure; they are not evidence and do not change any gate, threshold, tool or manifest field.
