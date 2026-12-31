# Q-428: C4 candidate head registration and review binding (design, revised for merged Q-476 R1)

> C4 VERIFIER NOTE (31 Dec 2026): C4 verifier of record: see manifest row 4. Mentions of kimi as the C4 verifier below describe row 4 as merged by Clinic PR 1035; Clinic PR 1105 proposes `claude-independent-reviewer` instead (proposed in PR 1105, ruling pending; no approval exists). The session ids and front-matter values quoted below are literals of the PR 1035 state and change only if the ruling lands.

Date 2026-12-28. Row: Q-428 (`_docs/agent-queue/WORK_QUEUE.md`, risk 3, tier 3, SEPARATION-CRITERION C4).
Authors: **cursor** (original draft PR 934: design + 14 binding pinning tests, commits `a7743c46` and `b492761c`) and **deepseek** (this revision after cursor `QUOTA_EXHAUSTED`, coordinator ORDER `20261228T1825Z`: procedure corrected for merged Q-476 R1 + 7 R1 sweep tests).
Basis: Clinic `origin/main` at `a991374ad` (the Q-428 claim commit; code identical to `e0b097d51`). Q-476 R1+R7 merged as `7f679c793` (PR 948); R7 manifest text merged as `dd17a5222` (PR 952). Remote heads re-read 2026-12-28T18:34Z.

Status: DRAFT DESIGN and PINNING TESTS only. **The manifest is not changed by this PR**: the row says the actual registration sweep is the coordinator's last block, so the exact proposed change is in section 3 and nothing is registered. **C4 stays BLOCKED and NOT MET**: MET is only ever the output of `node scripts/separation/ah-c2-verify.mjs`. Labels: CODE-READ (file and line), MEASURED (local runs, nothing written to the repo), FIXTURE_TESTED (the tests), RULING (coordinator text). No deploy, no database, no AWS.

This revision supersedes the design text of cursor PR 934. Cursor's branch `cursor/q428-c4-candidate-heads` and worktree are preserved and untouched; the text below replaces the parts of that draft that the merged Q-476 code now refuses.

## 0. What changed in this revision, and why the first draft no longer works

Q-476 merged after PR 934 was written. R1 is now code (`scripts/separation/ah-c2-registration-chain.mjs`; verifier option `--registration-chain`):

- A later Clinic head `T` is accepted as "the candidate has not moved" only when `H0` is an ancestor of `T`, every changed path is under `_docs/`, no verifier input changed, mailbox files were only added, and **the manifest at `H0` and at `T`, with ONLY `candidate.repos.*.sha` and `rows[*].evidence` removed, hash equal** (`skeletonSha256`).
- R1 point 2(c) states explicitly: "Everything else stays in the hash, including `rows[*].verifiers`, `thresholds`, ..."; "a PR that must also change `verifiers` is not a registration-only descendant and moves the candidate (re-freeze at a new `H0`)".
- R1 Ordering: "Any edit of the manifest other than the excluded fields ... must land BEFORE `H0` is chosen".

Consequences for the first draft (PR 934 section 3 proposed one post-`H0` commit changing heads, evidence, `verifiers`, `blocker` and `knownGap`):

| # | First draft | Merged R1 / Q-476 code | This revision |
|---|---|---|---|
| 1 | Registration commit sets row-4 `verifiers: [kimi]`, `blocker: null`, new `knownGap` | Skeleton differs between `H0` and `T`; `clinicDescendantAccepted` returns `manifest skeleton differs between H0 and the head`; C04 stays `STALE MOVED_REMOTE` | Those three fields are written by a **pre-H0** manifest commit (section 3a); the registration commit touches only the excluded fields (section 3b). Test 1 pins the refusal of the old shape |
| 2 | Regenerate `evidence/c4-non-owned-accounted.json` in place | That path is referenced by the manifest at `H0`, so it is a verifier input; a modification is refused `R1_INPUT_PATH_CHANGED`. Only a **new** evidence file that the head manifest references is carved out | New file `evidence/c4-non-owned-accounted-<suffix>.json`, status `A`, referenced from `rows[4].evidence` |
| 3 | Row 4 keeps its old evidence ref beside the new one (what `register --write` does: it appends) | The verifier evaluates every ref; the old record's `shaSet.clinic` is `423f19c9...`, not `H0`, so it adds `STALE_HEAD` | `rows[4].evidence` is replaced by `[newRef]` only; the old file stays unchanged at its path. Test 4 pins the `STALE_HEAD` of keeping it |
| 4 | `MOVED_REMOTE` is structural; coordinator-attested diff list (R1 procedure only) proposed | R1 landed as a machine-checked chain; no attestation step is needed | `ah-c2-registration-chain.mjs` builds the chain at `T`; `--verify` re-derives it; the closure-run recorder applies the chain check |
| 5 | Final review read from `origin/main` with `--expect-head F` | R1 G1: the counted run must read reviews at the pinned `T`; producer gained `--source origin/main` | `--ref <T> --source origin/main`; closure-run recorder records `T`, `origin/main` sha, reviews sha256, heads sha256 and `--now` |

The first draft's read of the verifier logic was right; only the registration shape and the run commands were overtaken by Q-476. The 14 binding tests from PR 934 are unchanged and green at this base; 7 new tests are in `scripts/separation/ah-c2-c4-r1-sweep.test.mjs` (section 9).

## 1. Current verifier behaviour (CODE-READ, `scripts/separation/ah-c2-verify.mjs` at `a991374ad`, 367 lines)

| Concern | Where | Behaviour |
|---|---|---|
| State ranking | `:35` | worst wins: `MET < NOT_RUN < STALE < BLOCKED < NOT_MET` |
| Manifest keys | `:37-39`, `:85-88` | a row key outside `ROW_KEYS` is `unknown key` and the whole manifest is `INVALID_MANIFEST` (exit 2) |
| Candidate heads | `:74-78` | `candidate.repos.<repo>.sha` must be `null` or 40 lowercase hex |
| Evidence age | `:67`, `:210` | `policy.maxEvidenceAgeHours` (72 in the manifest); evidence is `STALE EXPIRED` when `validUntilUtc <= now` **or** `now - executedAtUtc > 72 h` |
| Blocker | `:153` | any non-empty `blocker` string makes the row `BLOCKED BLOCKER_RECORDED` |
| Evidence vs candidate head | `:187-192` | per applicable repo: candidate `null` gives `STALE CANDIDATE_HEAD_UNSET`; evidence `shaSet[repo]` missing or different gives `STALE STALE_HEAD` |
| Candidate vs current remote | `:193-201` | no `--remote-heads` entry gives `STALE REMOTE_HEAD_UNCHECKED`; remote different from candidate gives `STALE MOVED_REMOTE`, **unless** repo is `clinic`, `--registration-chain` was passed, and `clinicDescendantAccepted` accepts the chain (`:197-200`). The other three repos and `STALE_HEAD` stay strict equality |
| No verifier | `:225` | `NOT_RUN NO_VERIFIER`, and the row returns before review records are read |
| Independence | `:214-258` | verifier must be an eligible family, not an author, row author or doc editor (`SELF_APPROVAL`, `:231`), not in an author session, and at least `minForeignFamily` of a family different from every author |
| Review lookup | `:133-138`, `:261-269` | match on `criterion` (integer), `review-reviewer` = manifest verifier `agent`, `review-session` = manifest verifier `session`, `review-repo` = manifest repo key; latest `at` wins |
| Review checks | `:264-268` | none found: `BLOCKED NO_REVIEW_RECORD`; `source` other than `policy.trustedReviewSource` (`origin/main`): `BLOCKED UNTRUSTED_REVIEW_SOURCE`; verdict not `APPROVE`: `NOT_MET REVIEW_NOT_APPROVED`; candidate `null` or `review-head` other than the candidate: `STALE OLD_REVIEW_HEAD` |
| CLI | `:328-345`, `:352` | `--reviews` reads `[...]` or `{records:[...]}`; `--remote-heads` reads `{repo: sha}`; `--registration-chain` reads a chain JSON produced by `ah-c2-registration-chain.mjs` |

Producer (`scripts/separation/ah-c2-reviews-from-mailbox.mjs`, 130 lines): front matter `type: ANSWER`, `review-verdict` `APPROVE` or `CHANGES_REQUESTED`, `bound-head` (else `review-head`) 40 hex, `review-reviewer` (else `from`), `review-session`, `criterion` (`4` or `C4`, normalised to the integer 4, `:38-41`), `review-repo` copied verbatim (`:75`), `at` taken from the file name `YYYYMMDDTHHMMZ-...` (`:43-48`). `source` is the git ref read, or the `--source` label when given (`:122`); the default is the ref (`origin/main`), so a `--ref <sha>` read must pass `--source origin/main` to be trusted. `--expect-head <40hex>` drops records bound to any other head (`:73`, `:117-118`).

Registration chain (`scripts/separation/ah-c2-registration-chain.mjs`, 213 lines; R1):

- `manifestSkeleton` (`:36-41`) deletes **only** `candidate.repos.*.sha` and `rows[*].evidence`; `skeletonSha256` (`:42`) is over canonical JSON.
- `chainOk` (`:99-124`): version `ah-c2-registration-chain/1`, `repo: clinic`, both shas 40 hex, `ancestor === true`, every changed path under `_docs/` and outside the verifier input set, existing mailbox files not modified or deleted (additions allowed), `changedEntries`/`changedPaths` agree, and `skeletonSha256.h0 === skeletonSha256.head`.
- `clinicDescendantAccepted` (`:127-134`): chain `h0` must equal the registered candidate, chain `head` must equal the remote head supplied, and the chain's `skeletonSha256.h0` must equal the skeleton of the manifest in use.
- CLI (`:195-213`): `node scripts/separation/ah-c2-registration-chain.mjs --repo-dir <clinic checkout> --h0 <H0> --head <T>` prints the chain to stdout and exits 0 only if it holds; `--verify chain.json` re-derives it from git and compares.
- Verifier input set (`:55-96`): `_docs/separation/ah-c2-manifest.json` is governed by the skeleton hash instead; `_docs/separation/**` refuses when changed (catch-all, extension agnostic); a NEW file under `_docs/separation/` is allowed only when it is status `A` and referenced by the manifest at the head (`addedEvidenceFiles`); evidence files referenced at `H0` may not change; existing mailbox files may only be added to.

Evidence record tool (`scripts/separation/ah-c2-evidence-record.mjs`, 171 lines): allowed keys `:24` (`criterion, kind, environment, command, expected, actual, skipped, measured, shaSet, executedAtUtc, validUntilUtc, mockOnly, runId, notes` + evidence-class fields); `registerRecord` (`:110-139`) appends a new ref to the row's `evidence` array (`:135`), is idempotent for an identical ref (`:130-134`) and refuses a different sha256 at an already-registered file (`:133`).

Closure-run recorder (`scripts/separation/ah-c2-closure-run.mjs`, 72 lines; R1 point 9): checks `H0`/`T`/`--now` and `H0` ancestor of `T`, the mailbox `H0..T` diff is all status `A` (`:27-32`), the chain check passes when `T != H0` (`:34-38`), `--source` is `origin/main` (`:40`) and `T` is an ancestor of `origin/main` at run time (`:43-44`); prints `{valid, h0, ref, source, originMainSha, reviewsSha256, headsSha256, now}` (`:50`); exit 0 only when `valid: true`.

Consequences for row 4 (`applicableRepos` = `clinic` only, risk 2, author `deepseek`, row author `claude-w644`, `minVerifiers` 1, `minForeignFamily` 1):

- `review-repo` must be the literal manifest key `clinic`. `mshall/kiorly-clinic` gives `NO_REVIEW_RECORD`.
- Only `candidate.repos.clinic.sha` and `shaSet.clinic` are compared for C4. The provider-services and backend-components SHAs that the C4 measurement reads are recorded in the evidence `command`/`notes`, not in `shaSet`, so the verifier does not compare them (relevant to section 7).
- Review records are **not aged** by the verifier: `at` is used only to pick the latest record. Only the evidence record expires at 72 h (pinned by cursor's test; see section 5).
- Pre-registering a verifier entry is not a MET claim: with heads null the row is `STALE CANDIDATE_HEAD_UNSET`, and with heads set but no review record it is `BLOCKED NO_REVIEW_RECORD` (new tests 6).

## 2. Why C4 is BLOCKED today (MEASURED on the real manifest at `a991374ad`)

`node scripts/separation/ah-c2-verify.mjs --now 2026-12-28T18:35:00Z`: manifest sha256 `ac4089e4694e...`, C04 `BLOCKED BLOCKER_RECORDED`, 13 rows `NOT_RUN NO_EVIDENCE`, `summary: {"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}`, `VERDICT: NO_GO`, exit 1.

`candidate.repos.*.sha` are all `null`; row 4 `verifiers` is `[]`; row 4 `blocker` is set; evidence `shaSet.clinic` is `423f19c9...` and the record's `validUntilUtc` is 2026-12-30T15:31:37Z. With the blocker cleared the row would still be `STALE CANDIDATE_HEAD_UNSET` and then `NOT_RUN NO_VERIFIER`.

Finding (MEASURED, unchanged since the first draft): the existing record is refused by the registration tool. `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c4-non-owned-accounted.json` exits 2 with `unknown key "inputs"`, `"recomputedDigest"`, `"toolOutput"`, `"acceptedRecord"`. The regenerated record must carry the input pins (provider-services SHA, backend-components SHA, V3.1 table SHA and their sha256) inside `command` and `notes` only. No tool change is needed.

Finding (MEASURED, new with Q-476): following the first draft's section 3 would still leave C04 `STALE MOVED_REMOTE` after registration, because the registration commit changed `verifiers`, `blocker` and `knownGap`, which are inside the skeleton hash. The verifier would print `registration chain refused: manifest skeleton differs between H0 and the head`. Test 1 of `ah-c2-c4-r1-sweep.test.mjs` reproduces that refusal.

## 3. Exact proposed manifest change (NOT applied in this PR)

Only existing keys change. No threshold, risk, `verifierRequirement`, `authors`, `founderGate`, family, `trustedReviewSource` or `maxEvidenceAgeHours` change. A pinning test shows an added row key (for example `reviewHead`) or a short SHA makes the manifest `INVALID_MANIFEST`.

### 3a. Pre-H0 manifest edit (normal reviewed manifest PR, merged BEFORE `H0` is chosen)

R1 excludes only the registered SHAs and `rows[*].evidence`. Everything else in the manifest must already be final at `H0`. So a separate manifest edit lands first (it may also carry any other still-needed pre-H0 manifest text; R7's rows 9 and 10 `allowedEnvironments: ["TEST", "TEST_SNAPSHOT"]` is already on `main` from PR 952):

```json
{
  "rows[id=4]": {
    "knownGap": "<final text: heads frozen at H0; kimi is the C4 verifier of record>",
    "verifiers": [ { "agent": "kimi", "session": "<dedicated C4 verifier session id, agreed with kimi before H0>" } ],
    "blocker": null
  }
}
```

`verifiers` names the reviewer identity and the session string the verifier will look for; it does not assert that a review exists (no record → `BLOCKED NO_REVIEW_RECORD`). The session id is chosen for this one record: it must not be the session id of any PR review, so a PR verdict can never become the "latest record" of the C4 verifier session. `blocker` is cleared because it is part of the skeleton too; with heads still null the row remains `STALE CANDIDATE_HEAD_UNSET`, never MET.

### 3b. Registration commit after `H0` (touches ONLY the excluded fields)

```json
{
  "candidate": {
    "repos": {
      "clinic":             { "sha": "<H0, full 40 hex>" },
      "marketplace":        { "sha": "<live main of mshall/kiorly-marketplace at the sweep freeze>" },
      "provider-services":  { "sha": "<live main of mshall/kiorly-provider-services at the sweep freeze>" },
      "backend-components": { "sha": "<live main of mshall/kiorly-backend-components at the sweep freeze>" }
    }
  },
  "rows[id=4]": {
    "evidence": [ { "file": "evidence/c4-non-owned-accounted-<suffix>.json", "sha256": "<sha256 of the new record bytes>" } ]
  }
}
```

Plus the new evidence file `_docs/separation/evidence/c4-non-owned-accounted-<suffix>.json` added in the same commit (status `A`, referenced by the head manifest). Rules:

- `rows[4].evidence` is **replaced** by the one new ref. It must not keep the old `evidence/c4-non-owned-accounted.json` ref (old record's `shaSet.clinic` is the old head → `STALE_HEAD`; test 4). The old file itself stays untouched at its path.
- Do not write the regenerated record over the existing path: it is referenced at `H0` and is a verifier input (refused `R1_INPUT_PATH_CHANGED`; test 4).
- `verifiers`, `blocker`, `knownGap` and every other non-excluded field are already as at `H0` and are not edited by the registration commit.
- `register --write` appends the new ref to the existing array (`:135`). Use `register` as a dry run for the sha256 line, then create the commit with `rows[4].evidence` set to `[newRef]` only; or run `--write` and then remove the old ref and add the new file in the same commit. `ah-c2-evidence-record.mjs check <new record>` must exit 0 first.
- If the single registration PR covers several criteria, it is still one commit touching only `candidate.repos.*.sha`, `rows[*].evidence`, and newly added evidence files.

Values (CODE-READ, `git ls-remote git@github.com:mshall/<repo>.git refs/heads/main`). The right-hand column is illustrative only, read at 2026-12-28T18:34Z; every merge moves it, so re-read immediately before choosing `H0`:

| Manifest key | Q-383 candidate set (28 Dec, morning) | Live at 2026-12-28T18:34Z (illustrative) |
|---|---|---|
| `clinic` | `d0c10223cac6c82e0f6a1470fcfff3d99f45a201` | `e0b097d51434bfcc9ee86880531ce9bc64e5eda2` |
| `marketplace` | `1a40858258c774111e0068ef988e828cb57c6342` | `54cdef3848c194d72a04e32c1c015e2889961df4` |
| `provider-services` | `c1063c65bc7c768447a2b4a626d62176a2cecfae` | `c1063c65bc7c768447a2b4a626d62176a2cecfae` (unchanged) |
| `backend-components` | `4a3a3a095c5a61144e478123e9387636a9a637ef` | `4a3a3a095c5a61144e478123e9387636a9a637ef` (unchanged) |

C4 needs only `clinic`. The other three are part of the same single freeze for rows 1 to 14 and stay strict equality under R1 (a move there is `MOVED_REMOTE` with no descendant allowance), so they are registered in the same commit but are not compared by row 4.

## 4. Review record binding procedure

Who writes what:

| Item | Writer | Rule |
|---|---|---|
| Pre-H0 manifest edit (3a) | coordinator, or the agent the coordinator names | normal reviewed manifest PR merged before `H0`; sets row-4 `verifiers` (kimi + dedicated session), `blocker: null`, final `knownGap` |
| `H0` and the four heads | coordinator | `H0` = latest Clinic `main` commit with `ci-required` success by app 15368 (R1 point 6), at or after the Q-476 merge and after the pre-H0 manifest edit; docs-only `[skip ci]` commits may sit above it and are then registration-only descendants. Record `H0` and the other three mains in a freeze ANSWER |
| C4 evidence record (regenerated) | deepseek (author of the C4 tool, so it produces evidence only and is never the verifier) | NEW file; `shaSet.clinic` = `H0`; `executedAtUtc` = run time; `validUntilUtc` at most +72 h; input pins in `command` and `notes`; `check` exits 0 |
| C4 verifier review record | kimi (foreign to the author family deepseek; not `claude-w644`; never `local` or `qwen`). Alternate: a claude reviewer session other than `claude-w644` | recompute from its own checkouts at `H0` and the pinned inputs, then file the ANSWER on `origin/main` using the pre-registered session id |
| Registration commit (3b) | coordinator, or the agent the coordinator names | one commit, excluded fields only + the new evidence file |
| Chain, producer, heads, closure run, verifier | coordinator | section 8 steps 6 to 9 |

Required front matter of the verifier record (every field is read by the producer or the verifier):

```
---
from: kimi
to: claude-coordinator
type: ANSWER
criterion: 4
review-repo: clinic
review-verdict: APPROVE
bound-head: <H0, full 40 hex>
review-reviewer: kimi
review-session: <the exact session id pre-registered in rows[id=4].verifiers[0].session>
task: C4 verifier record
---

Body: state H0, the four-head set S0, the sha256 of the new evidence file, and what was recomputed.
```

File name `YYYYMMDDTHHMMZ-kimi-to-claude-coordinator-ANSWER-c4-verifier-<H0 short8>.md`, committed to Clinic `main` (the trusted source is `origin/main`; a local directory read is `UNTRUSTED_REVIEW_SOURCE`). It must be a new mailbox file (R1 N2 / recorder: existing mailbox files may not be modified or deleted between `H0` and `T`). `review-head` (or `bound-head`) must equal `H0` exactly, not `T`. The verifier matches `review-reviewer` and `review-session` verbatim to `rows[id=4].verifiers[0]`; a mismatched session gives `NO_REVIEW_RECORD` (test 3). The latest record of that reviewer and session decides; a later record in the same session at another head unbinds an earlier match (`OLD_REVIEW_HEAD`, test 3). Because the session id is dedicated to this one record, PR reviews filed under other session ids cannot shadow it.

Producer and evaluation at the pinned `T` (after the registration commit has merged):

```
node scripts/separation/ah-c2-registration-chain.mjs --repo-dir <clinic checkout> --h0 <H0> --head <T> > chain.json   # exit 0
node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main > reviews.json
node scripts/separation/ah-c2-verify.mjs --reviews reviews.json --remote-heads heads.json --registration-chain chain.json --now <UTC>
```

- `T` is the pinned 40-hex Clinic commit under `origin/main` to verify (normally `origin/main` at run time); `T` must be a descendant of `H0` passing R1. `heads.json` is `{"clinic": T, "<other repo>": <sha>, ...}` as read at run time.
- Run the producer **without** `--expect-head` for the counted run: the verifier's "latest record per reviewer and session" rule should see every record present at `T`. `--expect-head <H0>` is a review convenience only; with it, a later verdict at another head is silently dropped and would not unbind the earlier match.
- For the closure record: `node scripts/separation/ah-c2-closure-run.mjs --repo-dir <clinic checkout> --h0 <H0> --ref <T> --source origin/main --reviews reviews.json --heads heads.json --now <UTC>` must print `valid: true` and exit 0. It records `T`, the `origin/main` sha, sha256 of `reviews.json` and of `heads.json`, and `now`. A reviewer re-derives the chain with `--verify chain.json`; the chain JSON is self-attested offline, the re-derivation is the independent check.
- Verdicts posted after `T` do not count for that run (the producer reads at `T`); a later run on a new `T'` may count them. `T == H0` skips the chain check but is only possible before the registration commit merges.

## 5. 72 h window and expiry

- Evidence record: expires at `min(validUntilUtc, executedAtUtc + 72 h)` (`ah-c2-verify.mjs:210`). Every step from regeneration to evaluation must fit in that window; a new record is needed after 72 h with the same head and the same review.
- Review record: **not aged** by the verifier. A kimi APPROVE bound to `H0` stays valid for as long as `H0` is the candidate, even if the evidence is regenerated at the same `H0`. This is current behaviour and is pinned by a cursor test (`PINNING (current behaviour) ...`). Proposal, for the coordinator to decide: either accept it (the review attests the head, and the evidence carries the time limit), or require a fresh review per regenerated record. The second option would be a gate change, so it is not made in this PR.
- Q-383 rule 1 asks every review to state the evidence sha256 as well as the head. The verifier does not check that today. The ANSWER body should state it anyway, so a human reviewer can see which record was approved.
- After the 72 h window the evidence is `STALE EXPIRED`; the review is still bound but the row is not MET until a fresh record at the same `H0`, and a registration commit referencing it (a new file + updated `rows[4].evidence`, both excluded fields; the chain still holds while the skeleton is unchanged).

## 6. What a moved head does (all pinned by tests)

| Event | Verifier result for row 4 |
|---|---|
| Heads still `null` (today) | `BLOCKED` (blocker) with `CANDIDATE_HEAD_UNSET`; with the blocker cleared, `STALE CANDIDATE_HEAD_UNSET` and the review gives `OLD_REVIEW_HEAD` (a review cannot bind to a null head) |
| `H0` registered, Clinic `main` equals `H0` | strict equal; no `MOVED_REMOTE`; binds with fresh evidence and the kimi record at `H0` |
| `H0` registered, Clinic `main` is `T` after the registration commit, valid chain `H0..T` supplied | R1 accepts `T` as the unmoved candidate; row can be `MET` (fixture test 3; CLI test 5) |
| Clinic `main` moved, no `--registration-chain` | `STALE MOVED_REMOTE` (test 3 and CLI test 5) |
| Chain refused: skeleton differs (e.g. the first draft's post-`H0` `verifiers`/`blocker`/`knownGap` edit), a path outside `_docs/`, any other `_docs/separation/` file, an `H0`-referenced evidence file changed, or an existing mailbox record modified | `STALE MOVED_REMOTE` with the refusal reason in parentheses (tests 1, 4, 7) |
| Coordinator re-registers `clinic` to a new head, old evidence and review kept | `STALE STALE_HEAD` + `OLD_REVIEW_HEAD`; binds again only after a new record and a new review at the new head |
| Candidate unchanged, no `--remote-heads` file | `STALE REMOTE_HEAD_UNCHECKED` |
| Review bound to another head (e.g. `T` instead of `H0`) | `STALE OLD_REVIEW_HEAD` |
| Evidence older than 72 h | `STALE EXPIRED` |

R1 resolved the structural loop that the first draft escalated: the chain is machine-checked (`ah-c2-registration-chain.mjs`) and no coordinator-attested diff list is needed. What R1 does not allow is any non-excluded manifest field changing after `H0`; that is why section 3 is split into 3a (pre-`H0`) and 3b (registration commit). R1 also amends section 6 of `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` for the Clinic head only: a diff confined to the four registered SHAs and `rows[*].evidence` no longer invalidates; the text of section 6 itself was not edited. R7 (rows 9 and 10: evidence class required; `allowedEnvironments`/manifest text) merged in the same PR 948/952 and changes nothing for row 4 beyond the `rows[*].evidence` exclusion every row has.

## 7. Provider-services `2d21d973`: pin versus owner mapping (PROPOSAL, coordinator chooses)

Facts carried from the first draft (MEASURED by cursor in local scratch at PR 934; no ruling choosing either option was found in the mailbox up to 2026-12-28T18:40Z):

| Input | `2d21d973` (record pin) | `c1063c65` (current main, Q-383 candidate) |
|---|---|---|
| PS `apps/api/prisma/schema.prisma` sha256 | `ebe0d0c6...1aef` | `9941ec24...e665` (one commit `f30ce41`, PR 66, adds `CommercialOffer`, `CommercialOfferDecision`, `CommercialOfferException`, `CommercialOfferIdempotency`) |
| BC `src/model-databases.json` at `4a3a3a09` | sha256 `9c2a06bd...8945`, identical to the `5d2df9c4` pin; maps none of the 4 | same |
| `ah-c2-c4-independent.mjs --service PROVIDER` | `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD` (152 non-owned, 0 unmapped) | `NOT_MET` (4 schema models missing from the owner map) |

The verifier compares only `shaSet.clinic` for C4, so both options are verifier-compatible. The choice decides what C4 claims:

- Option A, pin `2d21d973` as the schema input. No new work. C4 then states that every non-owned model is accounted at provider-services `2d21d973`. It does not describe the provider-services candidate head, which has 4 models that no owner map lists. Under Q-383 rule 2 this needs a written equivalence argument that names the 4 models, and an explicit coordinator acceptance of the narrower scope.
- Option B, owner mapping. A backend-components PR maps the 4 models in `model-databases.json`. The owner decision belongs to the backend-components owner; this doc does not guess it. If all 4 map to the provider database, owned moves from 126 to 130 and non-owned stays 152 with the same digest `fa0b8bc9...`, so the threshold is untouched and the record is regenerated at the provider-services candidate head and the new backend-components head. If any of the 4 is non-owned, the V3.1 table, the digest and the row 4 threshold change. That is a class A or B ruling outside this row (this row changes no threshold).

Proposal: B when the owner confirms all 4 as provider-owned, because C4 then holds for the candidate set it is registered with. Use A only as an explicitly scoped interim if B cannot merge before the sweep window. Either way, the record's `command` and `notes` must state the provider-services and backend-components SHAs used. `C4_READINESS_CHECK_2026-12-28.md` B6 is this choice; its step list S1/S3/S6 predates R1 and the merged producer and is superseded by section 8.

## 8. Registration sweep order (the coordinator's last block, one 72 h window)

| # | Step | Owner | Done when |
|---|---|---|---|
| 0 | Decide section 7 (A or B); merge every open `scripts/separation/*` PR and this PR; make the pre-H0 manifest edit (3a) and any other still-needed non-excluded manifest edit in normal PRs BEFORE `H0` (R7 rows 9/10 already merged as PR 952) | coordinator | all merged on `main`; no manifest edit outside the excluded fields remains before the freeze |
| 1 | Agree the dedicated kimi C4 verifier session id and land it in row 4 `verifiers` (3a) | coordinator + kimi | manifest at `main` has `verifiers: [{agent: kimi, session: <id>}]`, `blocker: null`, final `knownGap`; verifier still reports C04 not MET |
| 2 | `git ls-remote` the four heads; fix `H0` = latest Clinic `main` commit with `ci-required` success (R1 point 6), at/after step 0-1 and Q-476; record `S0` in a freeze ANSWER | coordinator | ANSWER on `main`; `H0` and the three other mains pinned 40 hex |
| 3 | Regenerate the C4 record at `H0` with the chosen PS and BC inputs, into a NEW file; `ah-c2-evidence-record.mjs check <new file>` exit 0 | deepseek | new record has `shaSet.clinic = H0`, `executedAtUtc` = run time, `validUntilUtc` ≤ +72 h, input pins in `command`/`notes`; not committed alone |
| 4 | Independent recompute at `H0` from its own checkouts; file the ANSWER in section 4 with the pre-registered session id; exit 0 checks | kimi | new mailbox ANSWER on `main`, `bound-head: H0`, `review-session` = pre-registered id |
| 5 | One registration commit: section 3b only (4 `candidate.repos.*.sha` + `rows[4].evidence` = `[newRef]`) + add the new evidence file; merge | coordinator or named agent | `T` = the pinned Clinic head after merge; `git diff --name-only H0..T` touches only `_docs/` paths allowed by R1 and the manifest only in the excluded fields |
| 6 | Build and check the chain: `ah-c2-registration-chain.mjs --repo-dir <clinic> --h0 <H0> --head <T> > chain.json`; `--verify chain.json` | coordinator | exit 0, `registration-only descendant` / `OK`; reviewer re-derives it |
| 7 | Read the four heads again, write `heads.json` with `clinic: T`; producer at the pinned `T`: `ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main > reviews.json` | coordinator | reviews JSON built from the mailbox at `T` and labelled `origin/main` |
| 8 | Closure record: `ah-c2-closure-run.mjs --repo-dir <clinic> --h0 <H0> --ref <T> --source origin/main --reviews reviews.json --heads heads.json --now <UTC>` | coordinator | `valid: true`, exit 0; records `T`, `origin/main` sha, reviews/heads sha256, `now` |
| 9 | `ah-c2-verify.mjs --reviews reviews.json --remote-heads heads.json --registration-chain chain.json --now <UTC>` | coordinator | C04 line reported as printed; MET only if the tool prints MET. C4 stays NOT MET until this output says otherwise |

Notes: if `H0` changes before step 5, redo steps 3 and 4 (bound head changes). If any invalidation happens after the registration commit but before `T` is read (a merge touching code, `_docs/separation/`, or a threshold), the chain refuses and the sweep restarts from a new `H0`; keep the window short. If the evidence passes 72 h before step 9, redo steps 3, 5 (new file/ref in the excluded `rows[4].evidence`; the skeleton stays equal) and optionally step 4 if the coordinator chooses fresh-review-per-record. The old evidence file is never rewritten.

## 9. Tests

Two hermetic files, 21 `node --test` tests, none reads the real manifest:

1. `scripts/separation/ah-c2-c4-candidate-binding.test.mjs` (cursor, 14 tests, unchanged from PR 934). Manifest, evidence record and mailbox ANSWERs are built in the test with synthetic SHAs. Review records go through the real producer (`buildRecords`) and the real verifier (`evaluate`, plus one CLI run with `--reviews` and `--remote-heads`). All 14 are **pinning tests** green on the unchanged verifier; cursor's PR body records 7 verifier mutants that each turned the suite red. They pin: heads null → BLOCKED with `CANDIDATE_HEAD_UNSET`; a matching kimi APPROVE at the frozen head binds and row 4 computes MET on the fixture; `OLD_REVIEW_HEAD` for a wrong or later record; `EXPIRED` at 72 h; reviews not aged; re-registered head → `STALE_HEAD` + `OLD_REVIEW_HEAD`; `MOVED_REMOTE` and `REMOTE_HEAD_UNCHECKED`; `review-repo` literal `clinic`; `SELF_APPROVAL` and `UNTRUSTED_REVIEW_SOURCE`; existing-keys-only manifest shape; CLI end to end.
2. `scripts/separation/ah-c2-c4-r1-sweep.test.mjs` (deepseek, 7 tests, new in this revision). Pins the sweep under the merged R1 code, with the real `ah-c2-registration-chain.mjs` functions (`skeletonSha256`, `chainOk`, `clinicDescendantAccepted`), the real producer and the real verifier CLI:
   - **Test 1, red under the old design:** the pre-Q-476 registration shape (heads + evidence + row-4 `verifiers`/`blocker`/`knownGap` in one post-`H0` commit) changes the skeleton; `clinicDescendantAccepted` refuses it and C04 stays `STALE MOVED_REMOTE` with `registration chain refused: manifest skeleton differs ...`.
   - **Test 2:** the pre-`H0` edit plus a registration commit touching only `candidate.repos.*.sha` and `rows[3].evidence` (the leaf diff is exactly those five paths) keeps the skeleton equal; the chain is accepted; both manifests validate.
   - **Test 3:** at `T` with the chain, the kimi APPROVE bound to `H0` under the pre-registered session gives row 4 `MET` on the fixture (`CURRENT_MET`); without the chain the same inputs are `STALE MOVED_REMOTE`; a review bound to `T` gives `OLD_REVIEW_HEAD`; another session gives `NO_REVIEW_RECORD`; a later record in the pre-registered session at another head unbinds.
   - **Test 4:** the R1 evidence rules: modifying the `H0`-referenced evidence path is refused `R1_INPUT_PATH_CHANGED`; an unreferenced new file is refused; a new *referenced* file is allowed; keeping the old `H0` ref beside the new one gives `STALE_HEAD` (so replace the array, do not append).
   - **Test 5:** CLI end to end: `--registration-chain` prints `C04 MET CURRENT_MET`; without it the same inputs print `C04 STALE MOVED_REMOTE` (overall exit 1 because the other 14 fixture rows have no evidence).
   - **Test 6:** pre-`H0` pre-registration is never a MET claim: null heads are `STALE CANDIDATE_HEAD_UNSET`; a listed verifier with no record is `BLOCKED NO_REVIEW_RECORD`.
   - **Test 7:** any other post-`H0` file under `_docs/separation/` (e.g. this design doc) is refused `R1_INPUT_PATH_CHANGED`; modifying an existing mailbox record is refused `R1_MAILBOX_RECORD_MUTATED`.

Measured runs are recorded in the PR body at the exact head (counts, baseline verifier output, and the mutant results of the new file). No verifier, producer, chain, recorder, evidence-record, manifest, threshold, gate, allowlist or `founderGate` is changed by this PR.

## 10. Before and after

`node scripts/separation/ah-c2-verify.mjs --now 2026-12-28T18:35:00Z` gives identical output before and after this PR: C04 `BLOCKED BLOCKER_RECORDED`, MET 0, BLOCKED 1, NOT_RUN 13, `VERDICT: NO_GO`, exit 1, manifest sha256 prefix `ac4089e4694e`, because neither the manifest nor the verifier changed. The separation test suite counts are in the PR body.

## 11. Not claimed

No MET claim; C4 stays BLOCKED, NOT MET. No manifest, verifier, producer, chain, recorder, threshold, gate, allowlist or `founderGate` change. No SHA registered. No review record written for C4. The pin-versus-mapping choice and the `H0` choice belong to the coordinator.
