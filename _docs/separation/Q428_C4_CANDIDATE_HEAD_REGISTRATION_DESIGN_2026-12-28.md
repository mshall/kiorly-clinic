# Q-428: C4 candidate head registration and review binding (design)

Date 2026-12-28. Author: cursor. Row: Q-428 (`_docs/agent-queue/WORK_QUEUE.md`, risk 3, tier 3, SEPARATION-CRITERION C4). Basis: Clinic `origin/main` `346f46612` (branch base); remote heads re-read 2026-12-28T12:07Z.

Status: DESIGN and PINNING TESTS only. **The manifest is not changed by this PR**: the row says the registration sweep is the coordinator's last block, so the exact proposed JSON is in section 3 and nothing is registered. **C4 stays BLOCKED and NOT MET**: MET is only ever the output of `node scripts/separation/ah-c2-verify.mjs`. Labels: CODE-READ (file and line), MEASURED (local scratch runs, nothing written to the repo), FIXTURE_TESTED (the new tests). No deploy, no database, no AWS.

## 1. Current verifier behaviour (CODE-READ, `scripts/separation/ah-c2-verify.mjs` at `346f46612`)

| Concern | Where | Behaviour |
|---|---|---|
| State ranking | `:31` | worst wins: `MET < NOT_RUN < STALE < BLOCKED < NOT_MET` |
| Manifest keys | `:33-35`, `:80` | a row key outside `ROW_KEYS` is `unknown key` and the whole manifest is `INVALID_MANIFEST` (exit 2) |
| Candidate heads | `:67-71` | `candidate.repos.<repo>.sha` must be `null` or 40 lowercase hex |
| Evidence age | `:60`, `:189` | `policy.maxEvidenceAgeHours` (72 in the manifest, `ah-c2-manifest.json:6`); evidence is `STALE EXPIRED` when `validUntilUtc <= now` **or** `now - executedAtUtc > 72 h` |
| Blocker | `:146` | any non-empty `blocker` string makes the row `BLOCKED BLOCKER_RECORDED` |
| Evidence vs candidate head | `:173-178` | per applicable repo: candidate `null` gives `STALE CANDIDATE_HEAD_UNSET`; evidence `shaSet[repo]` missing or different gives `STALE STALE_HEAD` |
| Candidate vs current remote | `:179-180` | no `--remote-heads` entry gives `STALE REMOTE_HEAD_UNCHECKED`; remote different from candidate gives `STALE MOVED_REMOTE` |
| No verifier | `:204` | `NOT_RUN NO_VERIFIER`, and the row returns before review records are read |
| Independence | `:194-237` | verifier must be an eligible family, not an author, row author or doc editor (`SELF_APPROVAL`, `:210`), not in an author session, and at least `minForeignFamily` of a family different from every author |
| Review lookup | `:126-131` | match on `criterion` (integer), `review-reviewer` = manifest verifier `agent`, `review-session` = manifest verifier `session`, `review-repo` = manifest repo key; latest `at` wins |
| Review checks | `:243-247` | none found: `BLOCKED NO_REVIEW_RECORD`; `source` other than `policy.trustedReviewSource` (`origin/main`): `BLOCKED UNTRUSTED_REVIEW_SOURCE`; verdict not `APPROVE`: `NOT_MET`; candidate `null` or `review-head` other than the candidate: `STALE OLD_REVIEW_HEAD` |
| CLI | `:311-319` | `--reviews` reads `[...]` or `{records:[...]}`; `--remote-heads` reads `{repo: sha}` |

Producer (`scripts/separation/ah-c2-reviews-from-mailbox.mjs`): front matter `type: ANSWER`, `review-verdict` `APPROVE` or `CHANGES_REQUESTED`, `bound-head` (else `review-head`) 40 hex, `review-reviewer` (else `from`), `review-session`, `criterion` (`4` or `C4`, normalised to the integer 4, `:38-41`), `review-repo` copied verbatim (`:70`, `:75`), `at` taken from the file name `YYYYMMDDTHHMMZ-...` (`:43`). `source` is the git ref read (`origin/main`).

Consequences for row 4 (`applicableRepos` = `clinic` only, risk 2, author `deepseek`, row author `claude-w644`, `minVerifiers` 1, `minForeignFamily` 1):

- `review-repo` must be the literal manifest key `clinic`. `mshall/kiorly-clinic` gives `NO_REVIEW_RECORD` (pinned by a test).
- Only `candidate.repos.clinic.sha` and `shaSet.clinic` are compared for C4. The provider-services and backend-components SHAs that the C4 measurement reads are recorded in the evidence `command`, not in `shaSet`, so the verifier does not compare them (relevant to section 7).
- Review records are **not aged** by the verifier: `at` is used only to pick the latest record. Only the evidence record expires at 72 h (pinned by a test; see section 5).

Verifier output before this PR (MEASURED, `--now 2026-12-28T12:00:00Z`, real manifest): C04 `BLOCKED BLOCKER_RECORDED`, 13 rows `NOT_RUN NO_EVIDENCE`, summary MET 0, BLOCKED 1, NOT_RUN 13, `VERDICT: NO_GO`, exit 1. Same output after (section 10).

## 2. Why C4 is BLOCKED today (MEASURED on the real manifest)

`candidate.repos.*.sha` are all `null`; row 4 `verifiers` is `[]`; row 4 `blocker` is set; evidence `shaSet.clinic` is `423f19c9...` and the record expires 2026-12-30T15:31:37Z. With the blocker cleared the row would still be `STALE CANDIDATE_HEAD_UNSET` and then `NOT_RUN NO_VERIFIER`.

New finding (MEASURED): the current record would be refused by the registration tool. `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c4-non-owned-accounted.json` exits 2 with `unknown key "inputs"`, `"recomputedDigest"`, `"toolOutput"`, `"acceptedRecord"` (allowed keys: `criterion, kind, environment, command, expected, actual, skipped, measured, shaSet, executedAtUtc, validUntilUtc, mockOnly, runId, notes`). The regenerated record must carry the input pins (provider-services SHA, backend-components SHA, V3.1 table SHA and their sha256) inside `command` and `notes` only. This needs no tool change.

## 3. Exact proposed manifest change (NOT applied in this PR)

Only existing keys change. No threshold, risk, `verifierRequirement`, `authors`, `founderGate`, family, `trustedReviewSource` or `maxEvidenceAgeHours` change. A pinning test shows an added row key (for example `reviewHead`) or a short SHA makes the manifest `INVALID_MANIFEST`.

```json
{
  "candidate": {
    "repos": {
      "clinic":             { "sha": "<F: frozen Clinic head, full 40 hex, read at sweep time>" },
      "marketplace":        { "sha": "9b1cafb5767eb8974754856ba3e277c292e5925d" },
      "provider-services":  { "sha": "c1063c65bc7c768447a2b4a626d62176a2cecfae" },
      "backend-components": { "sha": "<4a3a3a095c5a61144e478123e9387636a9a637ef, or the mapping head if option B in section 7 is chosen>" }
    }
  },
  "rows[id=4]": {
    "knownGap": "<coordinator text at sweep time>",
    "evidence": [ { "file": "evidence/c4-non-owned-accounted.json", "sha256": "<printed by ah-c2-evidence-record.mjs register for the regenerated record>" } ],
    "verifiers": [ { "agent": "kimi", "session": "<the review-session string of the kimi C4 ANSWER, verbatim>" } ],
    "blocker": null
  }
}
```

Value sources (CODE-READ, `git ls-remote ... refs/heads/main` at 2026-12-28T12:07Z):

| Key | Q-383 candidate set | Now | Note |
|---|---|---|---|
| `clinic` | `d0c10223cac6c82e0f6a1470fcfff3d99f45a201` | `48eb74821afa7a402b9ed2b8b388ff53304c8ca0` | 76 commits later. The diff touches `scripts/separation/identity-consent-evidence.mjs` and its test (C10 tooling); no C4 input changed (generator, verifier, producer, V3.1 table, C4 record, any `apps/api/prisma`). Re-read at the sweep |
| `marketplace` | `1a40858258c774111e0068ef988e828cb57c6342` | `9b1cafb5767eb8974754856ba3e277c292e5925d` | moved when PR 721 merged (Q-390 FYI `20261228T1152Z`); not used by C4 |
| `provider-services` | `c1063c65bc7c768447a2b4a626d62176a2cecfae` | same | not compared by C4, but it is the schema C4 measures (section 7) |
| `backend-components` | `4a3a3a095c5a61144e478123e9387636a9a637ef` | same | owner map `src/model-databases.json` sha256 `9c2a06bd...` is identical to the `5d2df9c4` pin (MEASURED) |

C4 needs only `clinic`. The other three are part of the same single freeze for rows 1 to 14 and must still be re-read immediately before registration.

## 4. Review record binding procedure

Who writes what:

| Item | Writer | Rule |
|---|---|---|
| C4 evidence record (regenerated) | deepseek (author of the C4 tool, so it produces evidence only and is never the verifier) | `shaSet.clinic` = F; `executedAtUtc` = run time; `validUntilUtc` at most +72 h; input pins in `command` and `notes`; `check` exits 0 |
| C4 verifier review record | kimi (foreign to the author family deepseek; not `claude-w644`; never `local` or `qwen`). Alternate: a claude reviewer session other than `claude-w644` | recompute from its own checkouts at F and the pinned inputs, then file the ANSWER below on `origin/main` |
| Manifest edit | coordinator, or the agent the coordinator names in the sweep ANSWER | one commit, section 3 keys only |

Required front matter of the verifier record (every field is read by the producer or the verifier):

```
---
from: kimi
to: claude-coordinator
type: ANSWER
criterion: 4
review-repo: clinic
review-verdict: APPROVE
bound-head: <F, full 40 hex>
review-reviewer: kimi
review-session: <session id; copied verbatim into rows[id=4].verifiers[0].session>
task: C4 verifier record
---
```

File name `YYYYMMDDTHHMMZ-kimi-to-claude-coordinator-ANSWER-c4-verifier-<F short8>.md`, committed to Clinic `main` (the trusted source is `origin/main`, a local directory read is `UNTRUSTED_REVIEW_SOURCE`). `review-head` must equal F exactly; the producer can be run with `--expect-head F` to drop any other head. The latest record of that reviewer and session decides, so a later `CHANGES_REQUESTED` or a later record at another head unbinds an earlier match (pinned).

Producer and evaluation:

```
node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref origin/main --expect-head <F> > reviews.json
node scripts/separation/ah-c2-verify.mjs --reviews reviews.json --remote-heads heads.json --now <UTC>
```

## 5. 72 h window and expiry

- Evidence record: expires at `min(validUntilUtc, executedAtUtc + 72 h)` (`:189`). Every step from regeneration to evaluation must fit in that window.
- Review record: **not aged** by the verifier. A kimi APPROVE bound to F stays valid for as long as F is the candidate, even if the evidence is regenerated at the same F. This is current behaviour and is pinned by a test (`PINNING (current behaviour) ...`). Proposal, for the coordinator to decide: either accept it (the review attests the head, and the evidence carries the time limit), or require a fresh review per regenerated record. The second option would be a gate change, so it is not made in this PR.
- Q-383 rule 1 asks every review to state the evidence sha256 as well as the head. The verifier does not check that today. The ANSWER body should state it anyway, so a human reviewer can see which record was approved.

## 6. What a moved head does (all pinned by tests)

| Event | Verifier result for row 4 |
|---|---|
| Heads still `null` (today) | `BLOCKED` (blocker) with `CANDIDATE_HEAD_UNSET`; with the blocker cleared, `STALE CANDIDATE_HEAD_UNSET` and the review gives `OLD_REVIEW_HEAD` (a review cannot bind to a null head) |
| Coordinator re-registers `clinic` to a new head, old evidence and review kept | `STALE STALE_HEAD` + `OLD_REVIEW_HEAD`; binds again only after a regenerated record and a new review at the new head |
| Candidate unchanged, Clinic `main` moves | `STALE MOVED_REMOTE` |
| No `--remote-heads` file | `STALE REMOTE_HEAD_UNCHECKED` |
| Review bound to another head | `STALE OLD_REVIEW_HEAD` |
| Evidence older than 72 h | `STALE EXPIRED` |

Structural issue, decision needed (CODE-READ): the sweep's own commits land on Clinic `main` after F. These are the manifest edit, the regenerated evidence record and the kimi ANSWER, because the trusted review source is `origin/main`. A truthful `--remote-heads` with `clinic` = current `main` therefore can **never** equal F, so the result is always `MOVED_REMOTE`, not only when timing slips. Clinic `main` also moves every few minutes from queue and mailbox commits (76 commits between `d0c10223` and `48eb7482`). The existing plans (`C4_NON_OWNED_MODELS_PLAN_2026-12-28.md` section 5, `C4_READINESS_CHECK_2026-12-28.md` S6) assume `main` can be caught standing still. Options for the coordinator:

- R1 (procedure only, no code; this is the proposal): the coordinator writes `heads.json` with `clinic` = F only after saving `git diff --name-only F origin/main` and showing that no listed path is a C4 input. C4 inputs are `scripts/separation/ah-c2-c4-independent*.mjs`, `ah-c2-verify.mjs`, `ah-c2-reviews-from-mailbox.mjs`, `ah-c2-evidence-record.mjs`, the V3.1 table, and any `apps/api/prisma/**`. Paths that are not C4 inputs are mailbox, queue, other docs, and the sweep's own manifest and evidence commit. The list and its sha256 go into the sweep ANSWER, and a reviewer checks it. This is an attested check, weaker than the tool check. It must be labelled as such.
- R2 (later, additive tool change, separate PR and review, gate-adjacent): `--remote-heads` entries carry a path-scoped equivalence (`{sha, equivalentTo, changedPaths}`) that the verifier checks against a declared input list. Not proposed for this PR.

The same applies to the Q-383 invalidation rule: its first line ("Clinic head moves and the diff touches ... `ah-c2-manifest.json`") would invalidate evidence through the registration commit itself. Proposed carve-out: a manifest edit that changes only `candidate.repos.*.sha`, `evidence` refs, `verifiers`, `blocker` or `knownGap` does not invalidate measurement records, because the manifest is not an input of any measurement tool.

## 7. Provider-services `2d21d973`: pin versus owner mapping (PROPOSAL, coordinator chooses)

Facts (MEASURED, scratch files only):

| Input | `2d21d973` (record pin) | `c1063c65` (current main, Q-383 candidate) |
|---|---|---|
| PS `apps/api/prisma/schema.prisma` sha256 | `ebe0d0c6...1aef` | `9941ec24...e665` (one commit `f30ce41`, PR 66, adds `CommercialOffer`, `CommercialOfferDecision`, `CommercialOfferException`, `CommercialOfferIdempotency`) |
| BC `src/model-databases.json` at `4a3a3a09` | sha256 `9c2a06bd...8945`, identical to the `5d2df9c4` pin; maps none of the 4 | same |
| `ah-c2-c4-independent.mjs --service PROVIDER` | `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD` (152 non-owned, 0 unmapped) | `NOT_MET` (4 schema models missing from the owner map) |

The verifier compares only `shaSet.clinic` for C4, so both options are verifier-compatible. The choice decides what C4 claims:

- Option A, pin `2d21d973` as the schema input. No new work. C4 then states that every non-owned model is accounted at provider-services `2d21d973`. It does not describe the provider-services candidate head, which has 4 models that no owner map lists. Under Q-383 rule 2 this needs a written equivalence argument that names the 4 models, and an explicit coordinator acceptance of the narrower scope.
- Option B, owner mapping. A backend-components PR maps the 4 models in `model-databases.json`. The owner decision belongs to the backend-components owner; this doc does not guess it. If all 4 map to the provider database, owned moves from 126 to 130 and non-owned stays 152 with the same digest `fa0b8bc9...`, so the threshold is untouched and the record is regenerated at the provider-services candidate head and the new backend-components head. If any of the 4 is non-owned, the V3.1 table, the digest and the row 4 threshold change. That is a class A or B ruling outside this row (this row changes no threshold).

Proposal: B when the owner confirms all 4 as provider-owned, because C4 then holds for the candidate set it is registered with. Use A only as an explicitly scoped interim if B cannot merge before the sweep window. Either way, the record's `command` and `notes` must state the provider-services and backend-components SHAs used.

## 8. Registration sweep order (the coordinator's last block, one 72 h window)

| # | Step | Owner | Done when |
|---|---|---|---|
| 0 | Decide section 7 (A or B) and section 6 (R1 or wait for R2); merge any open `scripts/separation/*` PR first, including this one, so the C4 inputs do not move inside the window | coordinator | ANSWER on `main` |
| 1 | `git ls-remote` the four heads; fix F (full 40 hex) and the other three; post the freeze ANSWER | coordinator | ANSWER on `main` |
| 2 | Regenerate the C4 record at F with the chosen PS and BC inputs; `ah-c2-evidence-record.mjs check` exit 0 | deepseek | record ready, not committed alone |
| 3 | Independent recompute at F from its own checkouts; file the ANSWER in section 4 | kimi | ANSWER on `main` |
| 4 | One commit: section 3 keys, `register --write` for the record | coordinator or named agent | `validateManifest` returns no error |
| 5 | Producer with `--expect-head F`; R1 diff list; `ah-c2-verify.mjs --reviews --remote-heads --now` | coordinator | C04 line reported as printed; MET only if the tool prints MET |

If F changes after step 2, redo 2, 3 and 4. If the evidence passes 72 h, redo 2 and 4 (and 3, if the coordinator chooses the fresh-review option in section 5).

## 9. Tests (`scripts/separation/ah-c2-c4-candidate-binding.test.mjs`)

Hermetic: the manifest, the C4 evidence record and the mailbox ANSWER files are built inside the test with synthetic SHAs. The test never reads `_docs/separation/ah-c2-manifest.json`, so the real manifest's transient state cannot change the result (the PR 920 B1 lesson). Review records go through the real producer (`buildRecords`) and the real verifier (`evaluate`, plus one CLI run with `--reviews` and `--remote-heads`).

14 tests, committed before any other change. All are green on the **unchanged** verifier, so they are **pinning tests**: no verifier gap was proven and no verifier code is changed. To show they are not vacuous, seven verifier mutants were run on a temporary copy (the worktree was untouched), and each one turned the suite red:

| Mutant (check disabled) | Failing tests |
|---|---|
| `CANDIDATE_HEAD_UNSET` (`:176`) | 2 |
| `staleHead` | 1 |
| `oldReviewHead` | 5 |
| `expired` | 1 |
| `movedRemote` | 1 |
| `noReview` | 2 |
| `selfApproval` | 1 |

Unmutated: 14 of 14 green.

## 10. Before and after

`node scripts/separation/ah-c2-verify.mjs --now 2026-12-28T12:00:00Z` gives identical output before and after this PR: C04 `BLOCKED BLOCKER_RECORDED`, MET 0, BLOCKED 1, NOT_RUN 13, `VERDICT: NO_GO`, exit 1. The manifest sha256 prefix `274e3954bd9d` is the same, because neither the manifest nor the verifier changed. `node --test "scripts/separation/*.test.mjs"`: 0 failures before and after; the count rises by 14 from the new file.

## 11. Not claimed

No MET claim; C4 stays BLOCKED, NOT MET. No manifest, verifier, producer, threshold, gate, allowlist or `founderGate` change. No SHA registered. No review record written for C4. The pin-versus-mapping choice and the R1 or R2 choice belong to the coordinator.
