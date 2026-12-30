---
from: claude-independent-reviewer-237
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: independent review, Clinic PR 1077, AH-C2 open definitions D-a to D-d (manifest rows 7, 11, 13)
subject: Independent exact-head review of Clinic PR 1077 at a9e6a724 APPROVE (reviewer-237)
review-pr: 1077
review-repo: mshall/kiorly-clinic
review-head: a9e6a724d478d25ffddefe88f07318b7652608e6
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-237
review-session: claude-rev236-237-1077-a9e6a724-20261230
deployed: NO
activation: NOT_ACTIVE
---

# Independent review: Clinic PR 1077 at a9e6a724 APPROVE (reviewer-237)

**Disclosure.** One session performed both reviews (236 and 237); this record is the 237 one, the other is 236. They are NOT two independent sessions: count as one verifier session by the verifier's own SAME_SESSION rule. Fresh, non-author (the author is the coordinator's claude agent `claude-kiorly-master`; I authored nothing in PR 1077). Binds to the exact head only; the live head was re-read with gh (`a9e6a724d478d25ffddefe88f07318b7652608e6`, mergeable CLEAN, single commit, no merge commit, no skip-ci token in the commit message, 3 files). Scratch work and all runs were under `nice`; nothing pushed to the PR, nothing merged. Facts labelled MEASURED (I ran it), CODE-READ, DOC-READ.

## Verdict: APPROVE (no blocking finding; 2 medium and 3 low notes, none a false pass produced by this PR)

## 1. Fidelity of each definition to its source (all faithful, none looser)

| Def | Source text (DOC-READ) | PR text | Verdict |
|---|---|---|---|
| D-a C07 threshold | Q-446 section 6: "documented-exception gate exit 0 on 4 of 4 databases (kiorly_clinic, kiorly_marketplace, kiorly_provider, platform); raw prisma migrate diff --exit-code is 2 on each of the 4 ... (79 statements, 32 documented DROP TABLE: Clinic 20/6, Provider 34/15, Marketplace 1/0, kernel 24/11); 0 undocumented drift statements and 0 undocumented drift tables; services boot; fresh install and upgrade both measured" and the 9 checks | The 9 checks are byte-equal to section 6 (MEASURED: set compared, same metric, op, value); text equals section 6 plus an enforcement-per-repo sentence | FAITHFUL, not weaker. 20+34+1+24=79 and 6+15+0+11=32 hold. |
| D-a enforcement (F6, Q-495) | Q-446 F6 and Q-495 row: Marketplace/kernel have owner/reason/removalCondition and exact-set equality only; Clinic has ceiling 20, digest, expiry, no CODEOWNERS; Provider has all; "Do not claim hash-pinned, expiring exceptions with named ceilings for every repo until Q-495 lands" | Threshold text states exactly that split, says "Q-495 OPEN", and the test asserts the forbidden phrase is absent | FAITHFUL; the proposal's alternative to landing Q-495 first (state per-repo enforcement) is what was chosen |
| D-a no DROP / no widening | R6 and V22.5-D9; any DROP TABLE or widening is class G | knownGap: "no DROP TABLE authorised, no widening"; text: "any widening or any DROP TABLE is founder class G" | FAITHFUL |
| D-b LOCAL class A | Proposal D-b recommended rule 1 to 4: unclassed ah-c2-evidence-record/1, LOCAL, MEASURED, never LOCAL_VERIFIED, tool-written, fresh empty scratch PostgreSQL per run, migrate deploy from candidate SHAs, 3 runs per database on all 4, skipped 0, shaSet for clinic, marketplace, provider-services equal to the candidate heads, no restored dump, no TEST or LIVE contact, FIXTURE_TESTED only supplements | evidenceSource carries every one of those clauses | FAITHFUL (class A, stricter than the verifier minimum, as ruled) |
| D-c C13 RTO | R2 (rulings batch 28 Dec): 300 s per TEST database, restore start to exit of restore-verify.mjs, data restore and verification only | text "RTO at most 300 s per TEST database, measured from restore start to the exit of restore-verify.mjs (ruling R2, 28 Dec)"; checks byte-equal to base (databases_equal == 3, restore_rto_seconds <= 300; MEASURED diff) | FAITHFUL; RTO is 300, not different |
| D-d C11 "current" | Proposal D-d recommended statement 1 to 3: current = candidate.repos.provider-services.sha (and marketplace.sha) frozen at H0 and still remote main at verification; `5ddaa42d`, `c1063c65` are not evidence | threshold text states exactly that; checks unchanged | FAITHFUL |

Q-381 and Q-393 (the queue rows you named) are about the C9/C10 snapshot source and the AI data-class policy; neither feeds a definition in this PR (no finding).

## 2. Fail-closed behaviour and "no criterion can become MET from this PR alone" (MEASURED)

- Candidate SHAs stay null (4 of 4), rows 7, 11, 13 keep `evidence: []` and `verifiers: []`; no freeze record, no MET written. Same inputs before (merge base `74cea0a3`) and after (PR head): `node scripts/separation/ah-c2-verify.mjs --json --now 2026-12-31T00:00:00Z` gives NO_GO, exit 1, metOf14 0, MET 0, BLOCKED 1, NOT_RUN 13 in BOTH; rows 7, 11, 13 are NOT_RUN / NO_EVIDENCE both before and after. Correction to the PR body and the REQUEST: they say C07/C11/C13 "move from BLOCKED to NOT_RUN". That is not what happens: the verifier returns NOT_RUN at `row.evidence.length === 0` before it ever reads `blocker` (ah-c2-verify.mjs:149-153), so they were NOT_RUN already; the BLOCKED count (1) is unchanged. The claim is wrong but harmless (LOW L1: fix the PR body wording).
- `--self-test` 1 of 1 positive, 8 of 8 negative, 11 extra, green. Repo tests: `node --test scripts/separation/ah-c2-*.test.mjs scripts/separation/c13-heads.test.mjs scripts/separation/h0-m-blocking*.test.mjs` 425 of 425 pass, 0 fail (MEASURED, matches the REQUEST).
- Hostile inputs, run against base and PR manifests in a scratch harness (set candidate SHAs, valid evidence file with matching hash, 2 foreign verifiers, APPROVE records from origin/main) so MET is reachable, then break one thing at a time. All of these never yield MET on the PR manifest: LOCAL_VERIFIED class (EVIDENCE_CLASS_INVALID), documented_exception_statements 78, documented_drop_tables 33, raw exits 0, undocumented drift 1 (THRESHOLD_NOT_MET), string-typed metrics ("4", "3", "0") and NaN metrics (MEASURED_MISSING), environment LIVE (ENV_NOT_ALLOWED), RTO 301 on C13 (THRESHOLD_NOT_MET), remote head moved (STALE MOVED_REMOTE), remote heads file missing (STALE REMOTE_HEAD_UNCHECKED), candidate head unset (STALE CANDIDATE_HEAD_UNSET), non-empty blocker (BLOCKED). Typed-wrong, odd or missing input never gives MET.
- C11 (item 3) is mechanical: with evidence shaSet equal to the candidate and the supplied remote head of provider-services different ("latest main drift") the row is STALE MOVED_REMOTE; with no `--remote-heads` it is STALE REMOTE_HEAD_UNCHECKED; with an unset candidate it is STALE CANDIDATE_HEAD_UNSET (ah-c2-verify.mjs:187-200). No "latest main" path exists. Residual (pre-existing, not this PR): the remote heads are an operator-supplied file, not fetched by the verifier.

## 3. Findings

**M1 (MEDIUM, design residual, not a defect of this diff): clearing `blocker` removes the only machine backstop for definitions the verifier does not enforce.** With `blocker: null` and a valid-looking record, the PR manifest returns MET where the base returned BLOCKER_RECORDED (MEASURED, scratch harness; row 7 valid record MET; a FIXTURE_TESTED-only record on row 7 MET; a hand-written unclassed LOCAL record MET; row 7 environment TEST MET). The D-b clauses "tool-written, never hand-written", "FIXTURE_TESTED may only supplement", "LOCAL only" and "no restored dump" live only in evidenceSource text; the verifier checks kind in `[MEASURED, FIXTURE_TESTED]`, environment in `[LOCAL, TEST]` and the numbers, nothing else (the proposal D-b already says so and leaves a verifier change to its owner). Also, the metric names `documented_exception_statements`, `documented_drop_tables`, `services_booted`, `upgrade_paths_checked` have no collector (grep of scripts: only the new test names them); knownGap says so honestly. Not a false pass produced by this PR (no evidence, no SHA, no verifier exists), and clearing the blocker was the planned step (proposal D-a item 4). Ask: when C07 evidence is registered, the two verifiers' review records must explicitly check the D-b clauses by hand (record tool provenance, runs >= 3 per database, kind, no dump), or a follow-up verifier check adds them. Not blocking.

**M2 (MEDIUM, test coverage): the new test pins wording, not the decision data.** Mutation testing in a scratch copy (below): the PR's tests do not pin the row 11 checks at all, nor environments, kinds or applicableRepos of rows 7 and 11. E.g. changing row 11 `provider_outage_seconds_max <= 10` to 11 or removing `other_service_non200_samples == 0` survives the full 425-test suite, and so do adding LIVE or LOCAL to row 11 allowedEnvironments or adding FIXTURE_TESTED to its kinds. None of these is an edit this PR makes (so no false pass today), and after H0 the registration chain refuses manifest edits other than the two registration fields; but before H0 a silent weakening of those fields would pass CI. Ask (follow-up, non-blocking): pin rows 7, 11, 13 checks, allowedEnvironments, requiredEvidenceKinds, applicableRepos in `ah-c2-open-definitions.test.mjs`, and the claimed per-repo numbers and the "only shrink" sentence.

**L1 (LOW, doc):** PR body and REQUEST say "BLOCKED to NOT_RUN"; actual is NOT_RUN to NOT_RUN (section 2).

**L2 (LOW, doc-vs-behaviour):** threshold text says "The 79 and 32 are ceilings that only shrink" but the checks are `== 79` and `== 32` (as Q-446 section 6 specifies). A legitimate shrink therefore fails the row until a reviewed manifest change (fail-closed, safe). Say "exact counts, expected to shrink only by reviewed change" to avoid a reader taking it as `<=`.

**L3 (LOW, process):** the proposal and the REQUEST note the coordinator's ANSWER recording the class C (D-a) and class A (D-b, D-d) rulings is still owed before merge; it is not on origin/main at `f60528786`. Also this head is 27 commits behind main with a disjoint file set (manifest and verifier files unchanged on main since the merge base, MEASURED empty diff), so no conflict; rebase is optional.

## 4. Mutation testing (item 4), honest counts

Scratch copy of `scripts/` and `_docs/separation/` (13 MB, outside any repo), 138 mutants of the new decision data and wording of rows 7, 11, 13 (check value +1/-1, operator flip, metric rename, check removed for all 13 checks; blocker set, evidence or verifiers non-empty, verifier floor lowered, reducedIndependence, kinds, environments, repos, founderGate; candidate SHA set; 49 targeted wording flips such as 4 of 4 to 3 of 3, 300 to 600 s, LOCAL_VERIFIED allowed). Each run against the fast set (open-definitions, verify-class, c13-wording) and, if it survived, the full 425-test suite.

**Killed 91 of 138; survived 47; 0 invalid.** Survivors by class:
- **Equivalent (4):** C07 `requiredEvidenceKinds + FIXTURE_TESTED` (already present, duplicate no-op); C07 `allowedEnvironments + LOCAL` (already present); C07 and C11 `founderGate` flip (the verifier only type-checks it, ah-c2-verify.mjs:113, and never reads it in evaluateRow, so no decision changes).
- **Real gap, machine-relevant (16), none a false pass of this PR (each needs a further manifest edit):** row 11 checks (10: non200 value +1, -1, op flip, rename, removed; outage value +1, -1, op flip, rename, removed); row 11 kinds +FIXTURE_TESTED, environments +LIVE, +LOCAL, applicableRepos drop; row 7 environments +LIVE and applicableRepos drop. See M2.
- **Real gap, wording only (27):** per-repo ceilings (4), undocumented 0 sentence, widening-is-class-G sentence, "only shrink", CODEOWNERS sentence, 8 evidenceSource clauses (never hand-written, 3 runs, 4 databases, skipped 0, no restored dump, no TEST/LIVE contact, FIXTURE_TESTED supplements, heads equal), 4 knownGap phrases, 5 row 11 text phrases, 2 row 13 phrases. These are prose; the verifier cannot enforce them (M1).
- **False-pass survivors attributable to this PR: 0.** Killed include every change of a row 7 or row 13 check, every blocker set, evidence or verifier added, candidate SHA set, the 300 to 600 s and 3 of 3 flips, LOCAL_VERIFIED allowed.

## 5. Other checks (item 5)

- Doc vs behaviour: only L1 and L2. No code, verifier, gate, script or allowlist change: the diff is 3 files (manifest rows 7, 11, 13; one new test; one pin updated from rows 4, 9, 10, 13 to 4, 7, 9, 10, 11, 13). The pin update is exact (rows 7, 11, 13 differ only in the intended fields; evidence and verifiers asserted empty).
- Secrets: grep of the 3 files for key, token, password patterns found only the existing criterion titles ("foreign secrets"); no account ids, no credentials.
- skip-ci token: the single code commit has none (0 matches).
- Evil-merge check: no merge commit on the branch (`git log --merges origin/main..HEAD` empty); diff against the merge base is exactly the 3 files.
- Claim scope matches title: yes ("open definitions D-a to D-d in manifest rows 7, 11, 13 (pre-H0, no candidate SHA, no MET)"), subject to L1.

## 6. What this does not claim

Not re-verified: that any collector can produce the new metrics (UNVERIFIED, absent), that Q-495 will land, that Clinic 6 and kernel 11 DROP TABLE tables are row-empty (UNVERIFIED per the knownGap), live PR state beyond the gh read above. APPROVE binds to head `a9e6a724d478d25ffddefe88f07318b7652608e6` only; any new commit voids it.

Worktrees removed: see my final report.
