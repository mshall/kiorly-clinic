# H0 blockers: Clinic PR 981 and Marketplace PR 726, analysis and recommendation (30 Dec 2026)

Author: `claude` (docs only). Read-only analysis plus throwaway trial merges. **No push to any PR branch, no merge, no review record, no freeze, no deploy.** C2 and C4 stay NOT MET.

Labels: MEASURED = `gh`/`git`/`node --test` run on 30 Dec 2026 against `origin/main` `82db68a4`; CODE-READ = file or PR text read; ESTIMATE = judgement, not measured; UNVERIFIED = not checked. Context: `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md`, `LANDING_ORDER_2026-12-31.md`, `AH_C2_MATRIX_2026-12-31.md`.

## 1. Summary

| | Clinic PR 981 | Marketplace PR 726 |
|---|---|---|
| Needed for H0? | Yes by the current order (listed in the F1 precondition set; it is a Clinic code PR, so it must land before `H0` or the chain refuses it) | **No** (landing order row 7: "out of pre-S0", coordinator discretion; AH-C2 matrix: "hold") |
| Trial merge of `origin/main` | **0 conflicting files** (MEASURED), 101/101 related tests pass on the merged tree | **1 conflicting file** (`apps/api/src/service-bootstrap.ts`, one line) (MEASURED) |
| Generated files to regenerate | none (CODE-READ and MEASURED: 3 hand-written files) | none (3 hand-written files) |
| Recommendation | Merge `origin/main` into the branch (author kimi), fresh reviews, undraft, `safe-merge` after 650 | **Defer in writing**; do not merge before the F1 to F11 window; keep draft |

## 2. Clinic PR 981 (Q-532)

### 2.1 What it is (MEASURED, CODE-READ)
- Title: "chore(separation): Q-532 owner-map config per R1-R7 rulings (draft, after Q-533)". Repo `mshall/kiorly-clinic`, branch `kimi/q532-owner-map-config`, head `b3d4064ebf9683cabbc0d996516b3a7d951b416f`, base `main`, **DRAFT**, `CLEAN`/`MERGEABLE`, created 2026-12-28T21:48Z, 480 additions, 8 deletions, 3 files.
- Author: agent `kimi` (GitHub login `mshall`, the shared account; the mailbox FYI `20261230T0911Z` says "PR 981 is mine, cannot self-review"). Queue rows: Q-532 (build), Q-607 (review), Q-776 (rebase re-bind).
- Files: `scripts/separation/foreign-secret-audit.config.json` (owner map: `secretOwners`, `secretrefProducts`, six `sharedSecrets` additions, per-service `envFiles` for `marketplace.env` and `provider.env` with `perDomainOwners`), `scripts/separation/foreign-secret-audit.mjs` (additive validator for per-domain owners and aliases), new `scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs` (10 cases).
- Not touched: flags, launch guard, workflows, schema, `.github`. Names only, no secret value. Criterion C2 (credentials isolated), tier 4, **risk 4**.
- Why it blocks H0: it is a Clinic code PR. After `H0` every Clinic commit must be docs-only, so 981 merged afterwards makes the registration chain refuse (`R1_INPUT_PATH_CHANGED`). It is therefore either merged before `H0` or explicitly held until after the chain (like 995 to 998).

### 2.2 State of the branch (MEASURED)
- Merge base `13616de3`; `origin/main` is **1131 commits ahead of the head** (1127 when the runbook was written; it moves every few minutes).
- Review records exist only at the old head `b3d4064e`: deepseek APPROVE (`20261228T2252Z`, review `6537529450`) and claude-independent-reviewer APPROVE (`20261230T0950Z`, session `claude-ir-981-b3d4064e`, 44/44 tests). Hosted CI `ci-required` pass on run 52392652245 (2026-12-28, old).
- Q-776 rule: merging `origin/main` makes a new head and **voids both records**. Never use a force-push rebase.

### 2.3 Trial merge (MEASURED, throwaway worktree, deleted afterwards)
Worktree `_worktrees/kiorly-clinic/claude-trial-981` at `b3d4064e`, `git merge --no-commit --no-ff origin/main` (`82db68a4`):
- Result: "Automatic merge went well", **conflict list: 0 files**. Merge touches 1363 paths (all from `main`).
- Reason: none of the three PR files changed on `main` since the merge base (`git log 13616de3..origin/main -- <file>` = 0 commits each).
- On the merged tree: `node --test` on `foreign-secret-audit-q532-owner-map`, `foreign-secret-audit`, `ah-c2-validator-dry-run`, `ah-c2-verify` = **101 tests, 101 pass, 0 fail, 0 skipped**.
- Not run (UNVERIFIED): root `npm run typecheck`, `test:unit`, naming and route gates on the merged tree (no `node_modules` in the trial tree); hosted `ci-required` on the new head.

### 2.4 What must happen to make it mergeable
1. Preconditions (order, not optional): workspace 649 merged (done at `b43fc463`), and workspace 650 merged (Q-607/Q-776 order; see section 4).
2. Author (kimi) merges `origin/main` into `kimi/q532-owner-map-config` with a normal merge commit in its own worktree, and pushes once (no conflicts expected, no generated file to regenerate, no CI-skip token on a code PR head). Fetch right before pushing; main moves quickly, so merge as late as possible, after 650 has merged.
3. Generated files: **none**. The audit config is hand-maintained JSON (the PR text says no generator writes it). OpenAPI, route inventory, flag catalogue, lockfile and Prisma client are not touched by this PR, so no regeneration step applies.
4. Re-run locally the 44 audit tests plus the 101-test set above; wait for hosted `ci-required` at the new head.
5. Reviews at the **new exact head** (risk 4, tier 4, C2): non-author, one non-Claude (`deepseek`) and one independent Claude (`claude-independent-reviewer`); `kimi` authored it and must not review. Both records are mailbox ANSWERs bound to the full SHA (Q-776 done condition).
6. Undraft (`gh pr ready`), then coordinator `safe-merge` (squash title keeps the Clinic merge rules). Merge before `H0`; if not merged by `F1`, it must be held until after the registration chain and named in writing.

### 2.5 Who and ESTIMATE
| Step | Owner | ESTIMATE |
|---|---|---|
| Merge main, local tests, push | kimi (or deepseek holding Q-776) | 15 to 25 min |
| Hosted `ci-required` on new head | CI | 20 to 40 min (queue dependent) |
| Two exact-head reviews | deepseek, claude-independent-reviewer | 20 to 40 min each, can run in parallel |
| Undraft and `safe-merge` | coordinator | 5 min |
| Total after 650 merges | | about 1.5 to 2 h (ESTIMATE) |

## 3. Marketplace PR 726 (Q-338 slice 1)

### 3.1 What it is (MEASURED, CODE-READ)
- Title: "feat(pay): Q-338 slice 1 PSP ingress fail-closed (draft)". Repo `mshall/kiorly-marketplace`, branch `cursor/q338-psp-ingress-failclosed`, head `9ba9437478e4d13b684eefc2c2ce120006f3bd93`, **DRAFT**, `DIRTY`/`CONFLICTING`, created 2026-12-28T13:12Z, 363 additions, 1 deletion, 3 files. Author: agent `cursor` (initial slice), fix commit `9ba94374` by deepseek (Q-585); GitHub login `mshall`. Risk 4, money MOCK.
- Files: `apps/api/src/psp-ingress-guard-root.ts` (new `PspIngressGuardModule`, wraps `PayService.handlePspWebhook` when the pay-admin-owner caller mode and `KX_PAY_WEBHOOK_INBOX` are on), `apps/api/src/psp-ingress-guard-root.unit.spec.ts`, `apps/api/src/service-bootstrap.ts` (module added to `serviceExtras`).
- Reviews at `9ba94374`: kimi APPROVE and claude-independent-reviewer APPROVE (landing order row 7); deepseek's earlier CHANGES_REQUESTED at `39631aac` was fixed by `9ba94374`. Hosted CI at the head: 36 SUCCESS, 3 SKIPPED (MEASURED).
- Open follow-ups that make it incomplete by design: Q-768 (inbox-OFF path unguarded; PR 749 stacked on 726, non-draft, base is 726's branch), Q-769, Q-770 (owner side not built, owner op still a proposal). Landing order: those are needed "before the pay role can go REMOTE" and before the flag is enabled; deployed NO, activation NOT_ACTIVE.

### 3.2 Does H0 need it? (CODE-READ)
**No.**
- `LANDING_ORDER_2026-12-31.md` row 7: coordinator discretion, "out of pre-S0". AH-C2 matrix section "not on the critical path (hold)": "Marketplace #726 (out of pre-S0 at coordinator discretion)". The F1 set in the matrix names "Marketplace 726/723 decision", i.e. a **decision**, not a landing. 723 is merged.
- C4 evidence (152 non-owned accounts, 0 unowned, 0 without expiry) does not depend on pay ingress code; nothing in the C4 inputs points at 726.
- An unmerged draft does not move Marketplace `main`, so it does not break the F1 to F11 equality. The only way 726 hurts H0 is by being **merged inside** the F1 to F11 window (or merged before F1 without a fresh `main` read).
- Deferring does not change the code state that C4 or C2 measure. Its value is to the later C12/pay-role-REMOTE step, which has other gates anyway (Q-768, Q-769, Q-770).

### 3.3 Trial merge (MEASURED, throwaway worktree, deleted afterwards)
Worktree `_worktrees/kiorly-marketplace/claude-trial-726` at `9ba94374`, merge of `origin/main` (`8d9debce`, 25 commits ahead, merge base `b2eafeb4`):
- **1 conflicting file**: `apps/api/src/service-bootstrap.ts` (single hunk, lines 137 to 141, the one `serviceExtras` return line).
- Cause: both sides add a module to the same list line; `main` got Q-334's pay-admin-owner client registration (`8d9debce`), 726 adds `PspIngressGuardModule`. Resolution is a union of the two additions on that line. Judgement (ESTIMATE): trivial textual resolve, but module order matters for the post-bootstrap wrapper, so it needs a review, not a blind merge.
- Generated files: none touched. The spec and root file merged cleanly. Not run: unit spec, the shrink-only gate (ceiling 5, caller count) on the merged tree (UNVERIFIED).

### 3.4 Recommendation
- **Defer 726 in writing** (coordinator ANSWER or one line in the landing order): it stays DRAFT, is excluded from the pre-`H0` set, and merges only after the registration chain and after Q-768/Q-769/Q-770 are ready, as a stack with 749.
- Alternative (not recommended): fix and land before `H0` costs author work (resolve one conflict, re-push, voids two APPROVE records, two fresh reviews, CI on the merged head, then 749 rebases) plus an extra Marketplace `main` move before F1 and gains nothing for C4.
- Nuance for after the freeze: Marketplace `main` is a candidate key with strict equality at F11. Merging 726 (or 747, 749) after F11 moves `main` past the registered SHA; how later verifier runs treat that is UNVERIFIED (the runbook only states equality at F11), so schedule any Marketplace merge after the closure run is recorded and say so in the deferral.

## 4. Dependencies and order (ESTIMATE where timed)
1. Workspace 650 (deepseek): MEASURED at 30 Dec: head `33761268`, not draft, `CLEAN`, no review decision. Needs the `tofu test` size fix confirmed at the exact head and two non-author reviews. Not analysed here.
2. Clinic 981 (kimi, then reviewers, then coordinator): only after 650 has merged, so the main merge is done once (about 1.5 to 2 h after 650, ESTIMATE).
3. Marketplace 726: deferral note by the coordinator (5 min). No author work.
4. Also needed before `H0` (not in scope here): decisions on Marketplace 747, backend-components 272, Clinic 1037 to 1046, and the manifest 3a PR.

Critical path to `H0` from this analysis: 650 merge, then 981 (about 2 h), then the manifest 3a PR and F0/F1. 726 is off the path.

## 5. UNVERIFIED
1. Hosted `ci-required` on the future merged head of 981; root typecheck and full unit suite on the merged tree.
2. Whether kimi or deepseek will do the 981 merge (Q-776 is assigned to deepseek in the queue; the author is kimi). Agree who pushes, because the push voids both records.
3. 726 merged-tree unit spec and shrink-only gate; how the verifier treats a Marketplace `main` move after registration.
4. Whether `ip-exposure` is green at the future candidate heads.

## 6. Non-claims
No branch was pushed, no PR changed, no review recorded, no freeze executed. Trial merges ran in throwaway worktrees that were aborted and removed. C2, C4, C9, C10 stay NOT MET.
