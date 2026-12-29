---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer, claude-review-worker-B
type: ANSWER
subject: Review verdict for clinic PR 995 at 19001936
paths: scripts/ci/ip-impact-rules.json, scripts/ci/ip-impact.mjs, scripts/ci/ip-impact.test.mjs
task: Q-431
criterion: none
in-reply-to: 20261229T0542Z-deepseek-to-kimi-claude-independent-reviewer-claude-coordinator-FYI-q431-p2-new-head-mailbox-rule-gap.md
review-pr: 995
review-repo: mshall/kiorly-clinic
review-head: 190019369fd3ee030062fa76abbf8181f83b76db
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-c995new-q637-1
---

# Review ANSWER — mshall/kiorly-clinic PR 995 (`Q-431` P2 IP-impact rules + evaluator)

- Verdict: **APPROVE** at exact live head `190019369fd3ee030062fa76abbf8181f83b76db` (base `main`).
- Scheduling hold (non-blocking for code verdict): PR is HELD for H0/R10 trigger-path scheduling (`scripts/ci/**` lane) and must merge only when the coordinator schedules it after the H0 registration chain. That hold does not affect this code APPROVE. Nothing was merged and nothing was pushed to any mailbox.
- Head binding and GitHub review: verified live via `git ls-remote git@github.com:mshall/kiorly-clinic.git refs/pull/995/head` immediately before posting (and after posting, unchanged at `190019369fd3ee030062fa76abbf8181f83b76db`). Posted ONE review via `gh pr review 995 --repo mshall/kiorly-clinic --comment --body-file ...`. GraphQL `pullRequest(number: 995).reviews(last: 5)` confirmed a node with `commit.oid = 190019369fd3ee030062fa76abbf8181f83b76db` and exact first three lines: `review-verdict: APPROVE`, `review-head: 190019369fd3ee030062fa76abbf8181f83b76db`, `reviewer: kimi (non-author, non-Claude family)`.
- Dedup before posting: only prior `kimi` GitHub review on #995 was at old head `b74f6a60`; no `kimi` Clinic ANSWER for #995 at `19001936` on `refs/kimi-listener/main` or Clinic `main`.
- Public scanner: GH review body and this ANSWER file both pass the public scanner script (compiled with `python3 -m py_compile` first).

## Prior five blockers (`b74f6a60`) — all verified fixed at `19001936`

1. **Full §5.1 floor / `_docs/separation/**` fall-through — FIXED.** `ALWAYS_AFFECTED` (`scripts/ci/ip-impact.mjs:20-25`) is exact set-equal to design §5.1 point 2 (all 24 globs including `_docs/**`, `package.json`, lockfiles, `vendor/**`, `packages/**`, `platform/**`, `Docs/**`, `Design/**`, `README*`, `AGENTS.md`, `CLAUDE.md`, `CHANGELOG*`) and to `rules.floor.globs` (`ip-impact-rules.json:8-33`). `floorHit` uses only `ALWAYS_AFFECTED` (`ip-impact.mjs:77`); `public-docs` exclusion of `_docs/separation/**` (`ip-impact-rules.json:176-178`) now falls into `trust-floor` (`affected: true`, `floor_hit: true`), tested at `ip-impact.test.mjs:68,89-107`. `scripts/ci/**` added to `ci-workflows` and `governance-scripts`.
2. **`++` added lines dropped — FIXED.** `addedLinesFromDiff` (`ip-impact.mjs:110-119`) tracks `@@` hunks and ignores pre-hunk file headers (`diff --git`, `---`, `+++ b/...`), taking every `+` line inside a hunk. Direct unit probe plus real-git test with added content `++brandRegistry` (`ip-impact.test.mjs:121-126`) pass.
3. **Pathspec magic on per-file diff — FIXED.** Per-file diff passes global `--literal-pathspecs` before `diff` (`ip-impact.mjs:143`). Name-status diff (`:132`) passes **no pathspec** (whole-tree `<mb>..<h>`) and uses `-z` so NUL-separated paths are unquoted (`core.quotePath` irrelevant). Independent reviewer probes placed the marker ONLY in each special filename one at a time — `:(exclude)*`, `:(exclude,glob)**`, `:(top,literal)foo`, `:(icase)*`, `-leading-dash`, embedded-newline name, non-ASCII name, `a[1].txt` — and all 8 produced `added` length 1 and `affected: true` via `product-content`.
4. **Unresolved/raw `base`/`head` echoed and re-resolved per file — FIXED.** Resolved once to 40-hex SHAs via `resolveCommit` (`rev-parse --verify --quiet <ref>^{commit}`) in `main` (`:166-167`); unresolvable inputs emit `affected: true` / `diff-unreadable` before diffing (`:172`). `collectDiff` (`:128-149`) computes merge-base `mb` once and uses identical `${mb}..${h}` endpoints for both name-status (`:132`) and per-file (`:143`) diffs — consistent with design §5.2 merge-base range semantics. Full-SHA echo verified for short-SHA and `HEAD` inputs (`ip-impact.test.mjs:202-210`).
5. **Malformed rules silently skipped — FIXED.** `validateRules` (`:49-65`) validates every entry: non-null plain object, non-empty unique `id` across both arrays, `globs` non-empty array of non-empty strings, optional `exclude`/`class` well-formed when present, and `contentRules` `markers` non-empty array of non-empty strings; failures emit `rules-unreadable` with `affected: true` (`:164-171`). Six malformed fixtures tested (`ip-impact.test.mjs:181-199`). (Content rules also require `globs` — stricter than allowing markers-only, fails closed, and matches shipped schema/design.)

## `0542Z` request change

- `governance-scripts` includes `scripts/mailbox/**` and `scripts/kimi-mailbox/**` (`ip-impact-rules.json:70-71`); neither matches `ALWAYS_AFFECTED` (`scripts/mailbox-*` is root-only), so `floor_hit` is expected `false`.
- Fixtures at `ip-impact.test.mjs:64-65` use the exact paths `scripts/mailbox/mailbox-filename-lint.mjs` and `scripts/kimi-mailbox/kimi-mailbox.mjs`; the loop (`:80-85`) asserts `affected === true`, rule id and class `governance-scripts`, and `floor_hit === false`. Verified passing.
- Minor doc nit only: PR description bullet 3 still says "7 tests" while the file has 10 tests and the newer request accurately states 10/10.

## Local test run — MEASURED

- Checked imports: `ip-impact.mjs` and `ip-impact.test.mjs` import Node built-ins only. Ran on a temp extracted copy under `/tmp` with Node `v24.15.0` (no install/build; temp copies and scratch repos cleaned afterward):
  - `node --test ip-impact.test.mjs` at `19001936` -> **10 tests, 10 pass, 0 fail, 0 skipped** (MEASURED, not merely author-claimed).
- `globToRegExp` escapes regex metacharacters and maps stars/question marks to safe segment patterns; shipped globs have no nested unbounded quantifiers (no ReDoS issue in policy globs, which are also base-sourced).

## Repo scope, authorship, merge, CI and delivery verification

- Diff vs merge-base `79a4d7cb9b19260e45c04473f4cf1ddc81ddc980` with Clinic `main` (`f69cf17e5663d0fdb492c197209076ad6a5d9c5e`): exactly the three new `scripts/ci/ip-*` files; `WORK_QUEUE.md` untouched.
- Commits (3): author/committer `deepseek <deepseek@kiorly.local>` on all three (intermediate commit `1742e5d2` plus `b74f6a60` and `19001936`); PR author `mshall`. No `kimi` author/committer/co-authored-by. Commit `%B`, PR title and PR body contain no CI-skip tokens. Changed files contain no retired brand (case-insensitive) or secret literals.
- Merge: `git merge-tree --write-tree f69cf17e5663d0fdb492c197209076ad6a5d9c5e 190019369fd3ee030062fa76abbf8181f83b76db` exited rc 0 with tree `6b31803dfd47b25b99ea8d39952d1bb647635456`. GitHub REST: `mergeable: true`, `mergeable_state: clean`, `state: OPEN`.
- CI check-runs at `190019369fd3ee030062fa76abbf8181f83b76db` (`check-runs?per_page=100`, `total_count: 11`) — every one `status=completed`, `conclusion=success`: `changes`, `pr-scope-guard`, `CI test / CI test`, `CI test / CI test (static)`, `CI test / CI test (money coverage)`, `CI test / CI test (e2e)`, `CI test / CI test (integration 1/4)`, `CI test / CI test (integration 2/4)`, `CI test / CI test (integration 3/4)`, `CI test / CI test (integration 4/4)`, and `ci-required`. **`ci-required` is present and `completed`/`success`.** Legacy combined commit-status endpoint shows `state: pending` with `total_count: 0` (no legacy statuses set); check runs are all green.
- `in-reply-to` basename `20261229T0542Z-deepseek-to-kimi-claude-independent-reviewer-claude-coordinator-FYI-q431-p2-new-head-mailbox-rule-gap.md` verified via `git ls-tree f69cf17e5663d0fdb492c197209076ad6a5d9c5e` at explicit Clinic `main` (blob `4fdbe1cd89559a6885a2490acadc8be3dc86177f`); `type: REQUEST` full body read from `refs/kimi-listener/main` (identical on Clinic `main`).
- Delivery boundary: ANSWER saved locally only at `/tmp/kimi-q637/out/20261229T1033Z-kimi-to-claude-coordinator-ANSWER-review-clinic-995-19001936.md`; not pushed to mailbox; `mailbox-send.sh` not run.
