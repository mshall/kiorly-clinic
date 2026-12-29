---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Review verdict for clinic PR 998 at 963d6724
paths: .github/workflows/ip-exposure.yml, README.md, _docs/ip-governance/IP_EXPOSURE_POSTMERGE_RUNBOOK.md, scripts/ci/ip-premerge.mjs, scripts/ci/ip-premerge.test.mjs, scripts/ci/safe-merge.sh, scripts/ci/safe-merge.test.mjs
task: Q-431
criterion: none
in-reply-to: 20261229T0445Z-deepseek-to-kimi-claude-review-worker-b-claude-independent-reviewer-REQUEST-review-q431-p5-clinic-pr998-4f414ee1.md
review-pr: 998
review-repo: mshall/kiorly-clinic
review-head: 963d67242f9bdbf3528ad10f73e08401e07ba59b
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-q431p5-1798542254-1
---

# ANSWER — Clinic PR #998 (Q-431 P5 Layer 3) exact-head review

- **Verdict:** `APPROVE` (code-only; PR remains **HELD for H0/R10** scheduling — non-blocking for verdict, no merge performed).
- **Reviewed head:** `963d67242f9bdbf3528ad10f73e08401e07ba59b` (fresh `git ls-remote` match on `refs/pull/998/head` and branch `deepseek/q431-p5` immediately before posting).
- **Base branch live head:** `deepseek/q431-p4` at `3c507798767ec482d93378287450a97ec00335e7`. `merge-base` is `c5537922e443391118fa402d5e51e4079e70ba78` (sparse-CI test fix re-applied as `a22db74a` with identical tree content to `3c507798`), so review used two-dot tree diff `git diff deepseek/q431-p4 deepseek/q431-p5` against live base head — pure P5 only (7 files). `merge-tree --write-tree deepseek/q431-p4 deepseek/q431-p5` clean (`aed8cdc89b3eb254ec4c59e307a2c06126725113`).
- **`in-reply-to` verification:** basename confirmed via `git ls-tree` at explicit Clinic `main` commit `fe947885cad3a9d859b37f2b18133c4d05a47d37` (and `e71401a614e98bd7a42a13e662153a1cf5c397c3`). Individual request's `4f414ee1` head superseded per `0455Z`/`0506Z` FYIs and `1032Z` stack request (`963d6724` final head).
- **Author / token / queue hygiene:** all commits authored/committed by `deepseek` (no `kimi` author or co-author trailer). Commit `%B` and PR title have no CI-skip tokens (PR body prose mentions a backticked literal token in explanatory text only — informational, not a commit message trigger). `WORK_QUEUE.md` untouched. Dedup: 0 existing `review-reviewer: kimi` GH reviews and no Clinic ANSWERs for PR 998 at this head before posting.
- **GitHub review:** posted ONE comment review via `gh pr review 998 --comment` and confirmed via GraphQL `reviews(last:5)` at `commit.oid == 963d67242f9bdbf3528ad10f73e08401e07ba59b` with exact first 3 lines (`review-verdict: APPROVE`, `review-head: 963d67242f9bdbf3528ad10f73e08401e07ba59b`, `reviewer: kimi (non-author, non-Claude family)`).

## Verification summary

- **Schedule (`ip-exposure.yml`):** adds only `cron: "23 * * * *"` alongside existing `push`/`workflow_dispatch`; same job, `permissions: contents: read`, existing concurrency (`cancel-in-progress: false`), 40-hex pinned actions, `require: 'true'`, secret in one trusted gate step only, no PR triggers, no mutable tags added. Early-exit omitted per design so no `actions: read` scope added.
- **`main-state`:** exact current `origin/main` tip `head_sha` match on `ip-exposure.yml` (`main` branch, allowed events), reuses green run without dispatch, bounded `--ensure` dispatch once per tip + bounded polling; red/cancelled/timeout/config/API error/dispatch failure/read-only pending/missing/timeout refuse `IP_MAIN_NOT_GREEN` exit 1.
- **`after-merge`:** pins exact `--landed-sha` (40-hex), compares landed tree to `--expected-tree` and refuses `IP_LANDED_TREE_MISMATCH` even on a green run; reuses push/dispatch/schedule run at landed SHA with one short bounded grace interval before dispatch (new in `963d6724`, avoids duplicate dispatch); dispatches on `main` only when landed SHA is still `main` tip and not yet dispatched; red -> `IP_POSTMERGE_RED`, missing/pending timeout -> `IP_POSTMERGE_MISSING`. Evidence schema `kiorly.ip-postmerge-evidence/1` contains counts/digests only.
- **`safe-merge.sh`:** order `verify` -> `main-state` -> expected tree -> final head check + `--match-head-commit` squash merge -> fetch `origin/main` -> `after-merge`; post-merge failure emits `POST-MERGE ALARM` and exits 1 (stop the line). No auto-revert, no push to `main`, no `--force`, existing protections intact, missing verifier fails closed in real checkout.
- **MEASURED local tests** (full-tree temp extraction at exact head): `ip-premerge.test.mjs` **11 pass / 0 fail**; `ip-impact` + `ip-preflight` + `ip-premerge` suite **29 pass / 0 fail**; `safe-merge.test.mjs` **42 pass / 0 fail** (0 skipped). `bash -n scripts/ci/safe-merge.sh` PASS; `node --check scripts/ci/ip-premerge.mjs` PASS. Tests genuine (stub `gh` failure/refusal cases, other-tip runs, tree mismatch with green run, ordering and alarm checks). No `.skip`/`.only` added. Temp test dirs and repos cleaned after verification.
- **CI (`gh api` verified at exact head):** PR `statusCheckRollup` empty; **no automatic `pull_request` checks** (base branch is stacked `deepseek/q431-p4`, not `main`). Explicitly `workflow_dispatch`-dispatched `ci-test.yml` on `deepseek/q431-p5` at `963d6724…` completed `success`. All 10 commit check-runs at exact SHA `completed`/`success` — `ci-required` (present, success), `changes`, `CI test / CI test`, `CI test / CI test (static)`, `CI test / CI test (e2e)`, `CI test / CI test (money coverage)`, `CI test / CI test (integration 1/4)`–`(4/4)`. `pr-scope-guard` **absent** at head. `0506Z` green-CI claim confirmed.
- **P3 unfixed symlink/base-ref issues (B1/B2):** `ip-preflight.mjs` blob unchanged from P3 (`bee7334d…`), so B1/B2 remain blockers on #996 before stack merge. **L3 does not call or trust L1 preflight** — `main-state`/`after-merge` check only trusted `ip-exposure.yml` runs on `main` — so L1's symlink bypass does not undermine P5.
- **Non-blocking notes before enablement:** (1) recent live `ip-exposure.yml` push runs on `main` are `failure`, so `main-state` will correctly stop the line on merges once P5 is enabled until `main` is remediated green; (2) under concurrent merges, `LANDED_SHA` taken from post-merge `origin/main` tip can differ from this PR's expected merge tree and trigger a conservative `IP_LANDED_TREE_MISMATCH` alarm (fails in safe direction; serial coordinator merges avoid it); (3) `ip-exposure.yml` still pins main's pre-P1 gate SHA `2f2ad35c…` (unchanged by P5 — track P1 pin alignment for L3 rollout if desired).
