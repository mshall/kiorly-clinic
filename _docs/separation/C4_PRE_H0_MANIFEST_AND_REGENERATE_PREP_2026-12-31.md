# C4 pre-H0 manifest and regenerate command set (prep, 31 Dec 2026)

> C4 VERIFIER NOTE (31 Dec 2026): C4 verifier of record: see manifest row 4. Mentions of kimi as the C4 verifier below describe row 4 as merged by Clinic PR 1035; Clinic PR 1105 proposes `claude-independent-reviewer` instead (proposed in PR 1105, ruling pending; no approval exists). The session ids and front-matter values quoted below are literals of the PR 1035 state and change only if the ruling lands.

Author: `claude` (docs only). AH-C2 matrix item 6. Nothing here is executed, registered or claimed. **No candidate SHA is chosen or invented**: `candidate.repos.*.sha` stay `null` until the coordinator freezes `H0` (Q-383 runbook F1/F2). C4 stays **NOT MET**; MET is only the output of `node scripts/separation/ah-c2-verify.mjs`. No AWS, no evidence-register write, no manifest edit in this PR.

Labels: CODE-READ (`git show origin/main:`), MEASURED (read-only `git ls-remote`, `gh pr view`, local read of the manifest), UNVERIFIED (everything else). Sources: `AH_C2_MATRIX_2026-12-31.md`, `Q383_REFREEZE_RUNBOOK_2026-12-31.md` (F0 to F12), `LANDING_ORDER_2026-12-31.md`, `Q428_C4_CANDIDATE_HEAD_REGISTRATION_DESIGN_2026-12-28.md`, mailbox `20261230T0838Z` and `20261230T0843Z`, code of `scripts/separation/ah-c2-{verify,registration-chain,closure-run,evidence-record,reviews-from-mailbox,c4-independent}.mjs`.

## 0. Finding: the pre-H0 manifest PR already exists (no second one)

Established practice: the pre-H0 manifest edit (Q-428 design 3a, runbook P7) is a normal reviewed non-draft PR by the agent the coordinator names. It exists: **Clinic PR 1035** `kimi/q428-c4-verifier-manifest`, head `4aa773cf` (MEASURED 2026-12-30T09:34Z: OPEN, not draft, mergeState UNKNOWN), author kimi, worktree `_worktrees/kiorly-clinic/kimi-q428-manifest`. It changes only row 4 `verifiers`, `blocker`, `knownGap` plus two test pins. A second manifest PR from this session would touch the same lines and conflict, so **no draft PR was created**; this file is docs only. Row 4 on `origin/main` today: `verifiers: []`, `blocker` is a string (MEASURED, local read).

What 1035 must satisfy before `H0` (and what `H0` waits for): it merges BEFORE `H0` (any non-excluded manifest edit after `H0` makes the chain refuse), needs two non-author APPROVEs at its exact head and green `ci-required`, coordinator merges via `safe-merge`. Also note P8: this file and every other `_docs/separation/` file must be final BEFORE `H0`, so this file itself must be merged before `H0` too.

## 1. Manifest fields (current known values)

Fetch time: **2026-12-30T09:34Z** (`git ls-remote git@github.com:mshall/<repo>.git refs/heads/main`, MEASURED). Clinic `origin/main` also moved twice during this read (`440caf81` at 09:33Z, `ce1da3c6` at 09:34Z, docs commits), so any value in this table is illustrative only; the coordinator re-reads at F1.

| Manifest field | Value now | Set when | MOVES? |
|---|---|---|---|
| `candidate.repos.clinic.sha` | `null` (to be `H0`, 40 hex; read now `ce1da3c6f6dfd38f5d2129c2a20edd7af92ad9d2`, 09:34Z) | F7 registration commit (excluded field) | **MOVES**: Clinic 981 (Q-532, OPEN, DRAFT, head `b3d4064e`, needs 649 first), 1035 (this manifest edit), Q-776 rebase, any other code PR (runbook P6), plus every docs commit. After `H0` only `_docs/`-only descendants are accepted (chain) |
| `candidate.repos.marketplace.sha` | `null` (read now `8d9debcecf658800532679e2c144e8432b404a7c`, 09:34Z) | F7 | **MOVES** if marketplace 723 or 726 merge (landing order rows 5 and 7); strict equality, no descendant allowance |
| `candidate.repos.provider-services.sha` | `null` (read now `d236340ccf88ecca2a50195aafc5b9cd0fadc1fa`, 09:34Z) | F7 | stable only while no provider-services merge; strict equality. The 28 Dec value `c1063c65` is gone: it has moved |
| `candidate.repos.backend-components.sha` | `null` (read now `c14e81707d531e4973c5b142d50dc75150857c9b`, 09:34Z) | F7 | **MOVES** if backend-components 271 (Q-718/Q-767, re-review pending) merges; strict equality |
| `rows[id=4].evidence` | one ref `evidence/c4-non-owned-accounted-20261228.json` sha256 `b723007a4c92b5650431ffeb59ff47f61da41ebf34b292d94a77fd6efdfeb4c7` | F7: replaced by `[ {file: evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json, sha256: <from F5 dry run>} ]` | n/a; the old file is never edited. Old record expires 2026-12-31T22:30:11Z, `shaSet.clinic` `df8ea3e5` is not a docs-only ancestor |
| `rows[id=4].verifiers` | `[]` now; after 1035: `[{agent: kimi, session: kimi-c4-verifier-20261230-38d8d88a7ceb}]` | pre-H0 (PR 1035) | no, but must be merged before `H0` |
| `rows[id=4].blocker` | string now; `null` after 1035 | pre-H0 (PR 1035) | same |
| `rows[id=4].knownGap` | text now; final text after 1035 (ends `heads frozen at H0; kimi is the C4 verifier of record`) | pre-H0 (PR 1035) | same |
| `rows[id=4].applicableRepos` | `["clinic"]`: only `shaSet.clinic` and `candidate.repos.clinic.sha` are compared for C4 | fixed | no |
| `rows[id=4].threshold` | 0 unowned, 0 without expiry, 149 transitional, 3 contract, 152 non-owned total; digest `fa0b8bc9...b5b` | fixed (never edit) | no |
| `policy.maxEvidenceAgeHours` | 72 | fixed | no |
| `policy.trustedReviewSource` | `origin/main` | fixed | no |
| Evidence record `shaSet` | `{"clinic": "<H0>"}` | F5 | no |
| Evidence `executedAtUtc` / `validUntilUtc` | placeholders: F4 run time / at most +72 h | F5 | the whole 72 h window must cover F5 to F11 |
| Review record (kimi) | `criterion: 4`, `review-repo: clinic`, `review-session: kimi-c4-verifier-20261230-38d8d88a7ceb`, `review-head`/`bound-head: <H0>`, `review-verdict`, `review-reviewer: kimi` | F6 (post-H0) | review is bound to `H0`, not `T`; not aged by the verifier |

Marked-MOVES summary for the three PRs named in the task: workspace 646 and 649 are in `mshall/kiorly-workspace`, **not one of the four candidate repos**, so their merge moves no manifest SHA; they are runbook preconditions P1/P2 (state now, MEASURED 09:34Z: 646 OPEN, not draft, `CLEAN`, head `a0eaaff1` (was `d4b9e3b0` on 30 Dec: moved, kimi APPROVE at `d4b9e3b0` no longer names the live head); 649 OPEN, not draft, `CLEAN`, head `f596d27d` (was `a95fb503`), base still `deepseek/q370-per-service-env`; 650 OPEN, DRAFT, `DIRTY`, head `2f9f9d3e`). Clinic 981 merging **moves `clinic`** (and voids its review records per Q-776). Re-bind reviews at the new heads before merge (`LANDING_ORDER` rules).

## 2. Ordered regenerate command set (text only, NOT executed)

Run only after `H0` is announced (runbook F2) and P1 to P11 hold. `<scratch>` is the session scratch directory; `<repo>` is a Clinic checkout at `origin/main`. Every step stops on an unexpected result (runbook section 9). Never use `--write` in steps F3 to F5.

| Step | Who | Command | Expected exit and output |
|---|---|---|---|
| R0 | coordinator | `for r in kiorly-clinic kiorly-marketplace kiorly-provider-services kiorly-backend-components; do echo -n "$r "; gh api repos/mshall/$r/commits/main --jq .sha; done` | rc 0, four 40-hex SHAs; `H0` = clinic, `MP`, `PS`, `BC` |
| R1 | deepseek | `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-provider-services/contents/apps/api/prisma/schema.prisma?ref=<PS>" > <scratch>/schema.prisma` | rc 0, non-empty file |
| R2 | deepseek | `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-backend-components/contents/src/model-databases.json?ref=<BC>" > <scratch>/model-databases.json` | rc 0, valid JSON |
| R3 | deepseek | `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-clinic/contents/_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md?ref=<H0>" > <scratch>/claim.md` | rc 0, non-empty file |
| R4 | deepseek | `shasum -a 256 <scratch>/schema.prisma <scratch>/model-databases.json <scratch>/claim.md` | rc 0, three digests recorded into `command`/`notes` of the record (the 28 Dec pins `9941ec24`, `5679e34e`, `8504b459` may differ) |
| R5 | deepseek | `node scripts/separation/ah-c2-c4-independent.mjs --schema <scratch>/schema.prisma --owners <scratch>/model-databases.json --claimed <scratch>/claim.md --claimed-count 152 --names --json <scratch>/c4.json` | rc 0 (rc 1 only if `criterion4` is `NOT_MET`); `nonOwned 152`, `unmapped 0`, diff `152/0/0`, `names.unmapped []`, `criterion4: AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD`. Anything else: STOP, do not register |
| R6 | deepseek | write NEW `_docs/separation/evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json` (shape in runbook section 4; suffix never `20261228`; `shaSet.clinic = <H0>`) in a worktree | file exists; old record untouched |
| R7 | deepseek | `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json` | rc 0, `... OK <file> sha256=<hex>`; rc 2 on any refused key, expected/actual mismatch, credential-looking value |
| R8 | deepseek | `node scripts/separation/ah-c2-evidence-record.mjs register _docs/separation/evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json` (no `--write`) | rc 0, prints sha256 line and `dry run (no --write): manifest not modified` |
| R9 | kimi | independent recompute (runbook section 7 R1 to R7), then push ANSWER (`type: ANSWER`, `criterion: 4`, `review-repo: clinic`, `review-session: kimi-c4-verifier-20261230-38d8d88a7ceb`, `bound-head: <H0>`, `review-reviewer: kimi`, `review-verdict`) to `origin/main`, then `scripts/mailbox-notify.sh <file>` | file readable by the producer with `source origin/main` |
| R10 | coordinator | ONE registration commit (excluded fields only): four `candidate.repos.<repo>.sha` = `H0`, `MP`, `PS`, `BC`; `rows[id=4].evidence` = `[newRef]`; plus the new evidence file | `git diff --name-status <H0>..HEAD` shows manifest `M`, new evidence `A`, mailbox `A` only |
| R11 | coordinator | `T` = Clinic `origin/main` after R10; `node scripts/separation/ah-c2-registration-chain.mjs --repo-dir <repo> --h0 <H0> --head <T> > <scratch>/chain.json; echo rc=$?` then `node scripts/separation/ah-c2-registration-chain.mjs --repo-dir <repo> --verify <scratch>/chain.json; echo rc=$?` | rc 0 and rc 0 (`OK: ...`); rc 1 = `REFUSED` (restart at a new `H0`); rc 2 = error |
| R12 | coordinator | write `<scratch>/heads.json` = `{"clinic":"<T>","marketplace":"<MP>","provider-services":"<PS>","backend-components":"<BC>"}`; `node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main > <scratch>/reviews.json; echo rc=$?` (no `--expect-head` on the counted run) | rc 0; `source origin/main`; contains the R9 record |
| R13 | coordinator | `node scripts/separation/ah-c2-closure-run.mjs --repo-dir <repo> --h0 <H0> --ref <T> --source origin/main --reviews <scratch>/reviews.json --heads <scratch>/heads.json --now <UTC now>` | rc 0, `"valid": true`; rc 1 and `INVALID: <reason>` otherwise; rc 2 on missing args |
| R14 | coordinator | `node scripts/separation/ah-c2-verify.mjs --reviews <scratch>/reviews.json --remote-heads <scratch>/heads.json --registration-chain <scratch>/chain.json --now <same UTC now>` | C04 line printed as is. `VERDICT: NO_GO`, rc 1 is expected while `metOf14` is below 14; rc 2 = `INVALID_MANIFEST`. MET only if the verifier prints it |
| R15 | coordinator | `node scripts/separation/ah-c2-verify.mjs --self-test` | rc 0, `1 of 1 positive green, 8 of 8 negative red, 11 extra` (30 Dec figures; re-read) |
| R16 | coordinator | freeze ANSWER file (`H0`, `T`, four SHAs, R11/R13/R14 outputs, new evidence sha256, expiry) then `scripts/mailbox-notify.sh <file>` | one ANSWER file |

Constraints: the three non-Clinic SHAs must equal live heads at R14 (no merge in marketplace, provider-services or backend-components between R0 and R14; otherwise redo from R0 and reuse R5 only if the three input digests are byte-identical). Evidence must be fresh at R14 (72 h from R5's `executedAtUtc`).

## 3. Open items for the coordinator (not done here)

- Merge PR 1035 (two non-author APPROVEs at head `4aa773cf`, green `ci-required`) and this file BEFORE `H0`.
- Re-bind reviews for workspace 646 and 649: heads moved since the kimi APPROVEs (`d4b9e3b0`, `a95fb503`). 650 is DRAFT and `DIRTY`.
- Decide whether backend-components 271 and marketplace 723/726 land before `H0` (each moves a candidate SHA).
- No SHA, `H0`, `T`, sha256 of a new record, or review exists yet. All `<...>` above are placeholders.

## 4. Non-claims

C4 and every other criterion stay NOT MET. No manifest, evidence-register or claims-board write, no deploy, no AWS, no flag. The values in section 1 are a point-in-time read at 2026-12-30T09:34Z and move with every merge. Commands in section 2 were read from the code and the runbook, not executed for this file.
