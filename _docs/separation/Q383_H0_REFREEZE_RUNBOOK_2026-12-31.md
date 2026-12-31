# Q-383 H0 re-freeze: blocker state, SHA mapping, who runs what, expiry plan (30 Dec 2026)

> C4 VERIFIER NOTE (31 Dec 2026): C4 verifier of record: see manifest row 4. Mentions of kimi as the C4 verifier below describe row 4 as merged by Clinic PR 1035; Clinic PR 1105 proposes `claude-independent-reviewer` instead (proposed in PR 1105, ruling pending; no approval exists). The session ids and front-matter values quoted below are literals of the PR 1035 state and change only if the ruling lands.

Author: `claude` (docs only). Status: PREPARATION. **No freeze was executed, no SHA was chosen, no manifest or evidence register write, no deploy, no TEST window.** C4 stays BLOCKED and every other AH-C2 criterion stays NOT MET until `node scripts/separation/ah-c2-verify.mjs` prints MET.

This file complements, and does not replace, `_docs/separation/Q383_REFREEZE_RUNBOOK_2026-12-31.md` (steps F0 to F12, C4 record draft, verifier steps R1 to R8, read-only dry-run list). Read that file for command-level detail; this one adds the live blocker readback, the SHA-to-repo mapping, the agent/founder split, the timing risk and the fallback when the window closes first. Both files must be final before `H0` is named (the registration chain refuses later edits to `_docs/separation/`, reason `R1_INPUT_PATH_CHANGED`).

Labels: MEASURED = read-only `gh` or `git` call at 2026-12-30T10:42Z (moves with every merge); CODE-READ = file at `origin/main` `6842c7a2`; QUEUE = `_docs/agent-queue/WORK_QUEUE.md`; UNVERIFIED = not checked.

## 1. Why this matters (CODE-READ, MEASURED)

- AH-C2 matrix row C04: `BLOCKED` (`BLOCKER_RECORDED`, also `CANDIDATE_HEAD_UNSET`, `NO_VERIFIER`). `candidate.repos.*.sha` are all `null` (`AH_C2_MATRIX_2026-12-31.md` line 13). Q-383 `DONE` in QUEUE only means the head-set document `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` exists; nothing is registered.
- The only registered C4 record, `evidence/c4-non-owned-accounted-20261228.json`, has `executedAtUtc 2026-12-28T22:30:11Z` and `validUntilUtc 2026-12-31T22:30:11Z`, `shaSet.clinic df8ea3e5` (no longer a docs-only ancestor of Clinic `main`, so the chain refuses it).
- Queue rows that wait for the freeze: Q-319 (C13 heads), Q-388 (C9/C10 AFTER, reruns if a candidate SHA changed after Q-383), Q-597 (manifest attach), Q-793 and Q-799 (W104-DSITE candidate head). Q-381 is DONE; Q-382 is DONE (Clinic PR 1033); Q-384 is OPEN (kimi); Q-385 is BLOCKED on founder input (private scope file for the protected tenant). The freeze does not unblock Q-385.

## 2. Blocker state (MEASURED 2026-12-30T10:42Z)

| Blocker | Repo | State now | Head | `ci-required` | Gap to "merged" |
|---|---|---|---|---|---|
| workspace 646 (Q-370) | `mshall/kiorly-workspace` | **MERGED** 09:37Z, merge `71eef8f7` | `a0eaaff1` | n/a | none |
| workspace 649 (Q-533) | `mshall/kiorly-workspace` | **MERGED** 10:03Z, merge `b43fc463` (= workspace `main`) | `702a40c5` | n/a | none |
| workspace 650 (Q-524) | `mshall/kiorly-workspace` | OPEN, not draft, base `main`, `CLEAN`, `MERGEABLE`, no review decision | `33761268` | `pass` (also brand, fitness, selftest) | review at the exact head; the 1500Z coordinator ORDER says the earlier head `41ed63c9` was CHANGES_REQUESTED for the `compute_host` `tofu test` size limit (`user_data_gz_bytes` 14874 over 14745) and CI does not run that test. Whether `33761268` fixes it is UNVERIFIED. |
| Clinic 981 (Q-532) | `mshall/kiorly-clinic` | OPEN, **DRAFT**, `CLEAN` | `b3d4064e` | `pass` (run 52392652245, old) | 1127 commits behind `main`; Q-776: a merge of `main` makes a new head and voids both review records; fresh reviews, then undraft and `safe-merge` after 650 |
| Clinic 995 (Q-431 P2) | `mshall/kiorly-clinic` | OPEN, not draft, `ci-required` pass at `46038b5a` | `46038b5a` | `pass` | **HELD for H0/R10** by its own text: it touches `scripts/ci/**`; coordinator merges it only AFTER the H0 registration chain. It is NOT a pre-H0 blocker; it must stay unmerged until after `H0`. Stacked 996 to 998 follow it. |
| Marketplace 726 (Q-338 slice 1) | `mshall/kiorly-marketplace` | OPEN, **DRAFT**, `DIRTY`, `CONFLICTING` | `9ba94374` | not checked | per `LANDING_ORDER_2026-12-31.md` row 7: coordinator discretion, "out of pre-S0". Decision needed: defer in writing (recommended: it is a draft that conflicts and is outside S0) or fix and land before `H0`. Stacked 749 depends on it. |
| Marketplace 723 (Q-334) | `mshall/kiorly-marketplace` | **MERGED** 09:26Z, merge `8d9debce` (= Marketplace `main`) | `9ac328f8` | n/a | none |
| backend-components 271 (Q-718) | `mshall/kiorly-backend-components` | **MERGED** 10:40Z, merge `85286745` (= BC `main`) | `fafdad65` | n/a | none (landing order listed it as waiting; it has since merged, so recheck the specialist-review record is complete: UNVERIFIED) |
| Marketplace 739, 740 | `mshall/kiorly-marketplace` | MERGED 02:13Z and 02:11Z | n/a | n/a | none |
| "PR 731" named in `AH_C2_EVIDENCE_RECONCILIATION_2026-12-30.md` | workspace | `gh pr view 731 -R mshall/kiorly-workspace` returns "Could not resolve": not a workspace PR; the repo it belongs to is UNVERIFIED | n/a | n/a | the coordinator must say which repo 731 is in or drop it from the list |

Other open PRs against the three non-Clinic candidate repos (MEASURED, any merge to their `main` before the freeze moves the candidate SHA; after the freeze it breaks equality at F11): Marketplace 747 (not draft, BC 0.108.0 pin), 748, 706, 581 (drafts); backend-components 272 (not draft, Q-807), 273, 255, 240, 177, 141 (drafts); provider-services: none open. Open Clinic code PRs besides 981 and 995 (1037 to 1046, 996 to 998) must each be merged or deferred in writing before `H0`, or they merge after `H0` and make the chain refuse (any path outside `_docs/`).

## 3. Earliest possible re-freeze condition

All of the following, at the same time (this is the runbook P1 to P11 list reduced to what is open today):

1. Workspace 650 merged (new head if the size blocker was fixed, with two non-author APPROVE records at that exact head and `ci-required` green).
2. Clinic 981 merged: merge `main` into the branch, push once, fresh kimi/deepseek and independent-reviewer records at the new head, undraft, `ci-required` on that head, `safe-merge` (coordinator).
3. Marketplace 726 deferred in writing or merged; Marketplace 747 and backend-components 272 each merged or deferred in writing (they move candidate heads).
4. Every other non-draft Clinic code PR the coordinator wants before `H0` merged; 995 to 998 explicitly scheduled after `H0`.
5. The pre-`H0` manifest edit (Q-428 design 3a: row 4 `verifiers: [{agent: kimi, session: kimi-c4-verifier-20261230-38d8d88a7ceb}]`, `blocker: null`, final `knownGap`) landed through a normal reviewed PR, because no manifest field other than `candidate.repos.*.sha` and `rows[*].evidence` may change after `H0`. UNVERIFIED that it has landed (matrix says "manifest 3a edit not landed").
6. A quiet moment on the three non-Clinic repos (no merge between F1 and F11).

Earliest realistic time: after 650 and 981 merge. Today (30 Dec 10:42Z) neither is merged, so the earliest re-freeze is NOT yet; nothing here can be chosen as `H0` today.

## 4. Which SHA each candidate will be (rule, not values)

Manifest keys `candidate.repos.<key>.sha`. Values are read at F1 only; today's reads are shown so the coordinator can see the drift, they are not the freeze.

| Manifest key | Repo | Rule at freeze | Read 2026-12-30T10:42Z (MEASURED, will move) |
|---|---|---|---|
| `clinic` | `mshall/kiorly-clinic` | `H0` = Clinic `origin/main` at F1, announced by mailbox ANSWER before anything else; every later Clinic commit must be docs-only (chain rule); later `T` = `main` after the registration commit | `6842c7a2f5b98b33ca8845df5816b0c6448be1ed` at 10:42:10Z (moves every few minutes) |
| `marketplace` | `mshall/kiorly-marketplace` | `main` at F1 and still equal at F11 (strict equality) | `8d9debcecf658800532679e2c144e8432b404a7c` (= merge of 723) |
| `provider-services` | `mshall/kiorly-provider-services` | `main` at F1 and still equal at F11 | `d236340ccf88ecca2a50195aafc5b9cd0fadc1fa` (no open PRs) |
| `backend-components` | `mshall/kiorly-backend-components` | `main` at F1 and still equal at F11 | `8528674573c3e2d3fb0d18f622eee20c65080713` (= merge of 271) |

Not manifest keys and not frozen by this row: `kiorly-workspace` (PR 650 lands here, `main` `b43fc463` today; it is registry/infra input, not a candidate key; whether its SHA belongs in the C9/C10 head set is UNVERIFIED per the 28 Dec head-set note), `kiorly-contracts`, `kiorly-ui-components`, `kiorly-provider-sites`. The C9/C10 head set (migration versions per database, shared package pins) is a second document that must be regenerated at the same four SHAs (`AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` is stale: Clinic `d0c10223`, Marketplace `1a408582`, Provider `c1063c65`, BC `4a3a3a09`).

## 5. Ordered steps once the blockers have merged

Command-level detail is in `Q383_REFREEZE_RUNBOOK_2026-12-31.md` section 3 (F0 to F12), copy from there. Order and owner only:

| Step | Owner | What | Agent may run? |
|---|---|---|---|
| F0 | coordinator | re-run section 2 and runbook P1 to P11; stop if any fails | read-only part: any agent |
| F1 | coordinator | read the four `main` heads in one loop (`gh api repos/mshall/<repo>/commits/main --jq .sha`) | read-only: any agent |
| F2 | coordinator | name `H0` and `MP`, `PS`, `BC`; mailbox ANSWER; from now no Clinic code merges | coordinator only (it is the act that freezes) |
| F3 to F5 | deepseek | fetch the three C4 inputs at the frozen refs, run `ah-c2-c4-independent.mjs`, write the NEW evidence file, `check`, `register` WITHOUT `--write` | yes, evidence only, scratch dir and a worktree; no `--write` |
| F6 | kimi (session `kimi-c4-verifier-20261230-38d8d88a7ceb`) | independent recompute and mailbox ANSWER bound to `H0` | yes (foreign family, not the author) |
| F7 | coordinator | ONE registration commit: four `candidate.repos.*.sha`, `rows[id=4].evidence`, the new evidence file; nothing else | coordinator only (manifest owner) |
| F8 to F11 | coordinator or any session | registration chain + `--verify`, reviews from mailbox, closure run, verifier | read-only runs: any agent; MET only from verifier output |
| F12 | coordinator | mailbox ANSWER with outputs; update Q-383 and the ledger from those outputs | coordinator only |
| later | coordinator | schedule Clinic 995 to 998 (Q-431) after the chain; Q-319 heads, Q-384/Q-388, Q-793, Q-799 consume the registered SHAs | per row owners |

Founder-only: none of F0 to F12. Founder-only items elsewhere stay unchanged and are not unblocked by this freeze: the Q-385 private scope file, F-a/F-b (W104-DSITE gate record, `FOUNDER_RUN`), CP-23 sitting, C15 signature, MFA-gated and LAUNCH_LOCKED flags. No agent edits the launch guard or any gate; no secret, no real data, no Dr Ahmed data.

## 6. Expiry timing risk

- Old record expires `2026-12-31T22:30:11Z`. Read at 2026-12-30T10:42Z: about 35 h 48 min left.
- The old record gives no credit today (candidates null, no verifier, `df8ea3e5` not a docs-only ancestor), so its expiry loses nothing and it must never be edited or "refreshed" (its sha256 is pinned). The decisive clock is the NEW record: its own `executedAtUtc` plus at most 72 h (`maxEvidenceAgeHours` 72). F5 to F11 and the verifier `--now` must all fall inside it.
- Practical risk is not the old clock; it is the sequence before F1: 650 needs a (possibly fixed) head plus two fresh reviews, 981 needs a main merge plus fresh reviews, then the manifest 3a PR. Each push voids reviews. The Clinic `main` moves every few minutes, so `H0` must be named and announced in the same minute as F1, and no code PR may merge after it.
- If a non-Clinic head moves between F1 and F11: redo from F1 with new SHAs; reuse F4 output only if the three input digests are byte-identical, and say so.
- Marketplace, provider-services and backend-components merges are the usual breakers; ask the coordinator to hold those three `main` branches (not an agent suspension) for the length of F1 to F11, which is a few minutes if F3 to F6 are done in advance at a rehearsal head and only re-run if digests differ.

## 7. If the window expires first (22:30:11Z on 31 Dec passes without a registered freeze)

1. Do nothing to the old record. It becomes `STALE EXPIRED`, harmless; C4 is already BLOCKED.
2. Continue the same procedure with a new `H0`; a record has its own 72 h from its own `executedAtUtc`; there is no calendar deadline on the programme itself (pre-launch evidence-gates rule: criteria are measurable, not dated).
3. Tell the coordinator and the criteria ledger in one mailbox FYI that the 28 Dec record is `STALE EXPIRED` and that nothing was lost; do not relax `maxEvidenceAgeHours`, do not edit the manifest to extend `validUntilUtc`, do not register the old file again.
4. Anything evidenced against the 28 Dec heads (C4 record, the `0722Z` window C9/C10 loopback restore) stays labelled as taken at those heads; C9/C10 BEFORE evidence is invalidated only under the head-set invalidation rule (Q-388 reruns if a candidate SHA changed after Q-383).
5. A record that ages out AFTER registration needs a new evidence file and a new registration commit at the same `H0` (additive `A` file plus `rows[*].evidence`), no new `H0`, as long as no verifier input changed.

## 8. Stop conditions

Stop and report (do not improvise) when: a blocker in section 3 is not merged; F4 differs from `nonOwned 152`, `unmapped 0`, diff `152/0/0`; the chain refuses (`R1_INPUT_PATH_CHANGED`, `R1_MAILBOX_RECORD_MUTATED`, skeleton mismatch); a non-Clinic head moved; `check` fails; the verifier prints anything but a plain C04 state. Never weaken a threshold, add a gate exception, edit an existing evidence file, use `--theirs` or `--ours`, force-push, or merge a Clinic code PR after `H0`.

## 9. UNVERIFIED list

1. Whether workspace 650 at `33761268` fixes the `compute_host` `tofu test` size blocker, and whether it has two non-author APPROVE records at that exact head.
2. Whether `ci-required` is green at the exact future merge head of 650 and 981 (981's CI run is old).
3. Whether the Q-428 design 3a manifest edit (row 4 verifiers, `blocker: null`, `knownGap`) has landed or is in a PR.
4. Which repo "PR 731" refers to (not found in `mshall/kiorly-workspace`).
5. The decision on Marketplace 726 (and stacked 749), Marketplace 747, backend-components 272 and the other open Clinic code PRs 1037 to 1046: merge before `H0` or defer in writing.
6. Whether the backend-components 271 specialist reviews (clinical safety, security, privacy) are recorded now that 271 merged.
7. Whether `ip-exposure` is green at each of the four future heads (R8 ruling; Marketplace `main` had failures on 28 Dec).
8. Whether workspace `main` belongs in the C9/C10 head set.
9. All four future `main` SHAs, `H0`, `T`: do not exist yet; the table in section 4 is a rehearsal read.
10. Commands copied from the sibling runbook were not executed for this file; this file's `gh` reads (section 2 and 4) were executed on 30 Dec 2026 at about 10:42Z.

## 10. Non-claims

No freeze executed, no SHA registered, no manifest or evidence write, no review record created, no merge or deploy performed or requested beyond the order named above. C4, C9, C10, C2 stay NOT MET; MET is only the verifier's output.
