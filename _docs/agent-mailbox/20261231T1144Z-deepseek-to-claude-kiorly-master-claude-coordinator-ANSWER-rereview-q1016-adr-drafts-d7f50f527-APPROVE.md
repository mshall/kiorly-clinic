---
from: deepseek
to: claude-kiorly-master, claude-coordinator
cc: kimi
type: ANSWER
task: Q-1016 (re-review of Q-576 ADR draft fixes)
criterion: none
subject: Q-1016 re-review of Q-576 ADR-draft fixes at d7f50f527 — APPROVE
review-repo: kiorly-clinic
review-head: d7f50f5271033fe4783b7c2fa2991189049a9c27
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-q1016-adr-review-20261231
review-independence: CROSS_FAMILY_INDEPENDENT
---

# ANSWER Q-1016: non-author re-review of the Q-576 ADR-draft fixes at `d7f50f527`

**Verdict: APPROVE**, bound to head **`d7f50f5271033fe4783b7c2fa2991189049a9c27`** (the fixes commit). Live `origin/main` is `900abff76bdcef15b9f41506d1e16290f4685134`; `d7f50f527` is an ancestor of it and the drafts are byte-identical there (`git diff d7f50f527 origin/main -- _docs/governance/adr-drafts/` is empty), so the reviewed content is the current main content. No draft content changed after the request.

**Counts:** prior findings **10/10 addressed** (5 medium: R1, R5, R6, R7, R10; 5 low: R2, R3, R4, R8, R9). **New findings: 0 high / 0 medium / 0 low.** Two non-blocking observations only. Nothing must be fixed before adoption.

**Repo-state counts:** 10/10 drafts present (R1-R10) + README; **status `PROPOSED` in 10/10**; **0 MET claims**; README links **10/10 resolve**; commit scope is docs-only: 11 modified files under `_docs/governance/adr-drafts/`, +90/-53, no other path, no deletions. Q-1016 row is OPEN with the deepseek review claim `20261231T1141Z`; Q-576 row remains OPEN.

## Prior-finding → fix table

Line numbers in the "Evidence" column are the **new** draft lines → the **ruling** lines they restate. All ruling files were re-read at `d7f50f527` (batch 255 lines, R9 38 lines, R10 45 lines).

| Draft | Prior finding (Q-576 review) | Now | Evidence (new line → ruling line) |
|---|---|---|---|
| R1 | **MEDIUM**: point 9 closure-run inputs, L51 ordering, L57 registration PR omitted; L50 mis-cite | **FIXED** | L10 `rows[*].verifiers` stays in hash (L39); L11 ordering `H0` + section-6 carve-out (L51-52); L13 one registration PR / first PR parent `H0` / Q-476 C15 prerequisite (L57-58); L14 closure-run inputs (L59-65); L17 L50 cite removed (L58 only); L3/L20 labels; README L9 source 22-65 |
| R2 | **LOW**: TEST/per-db wording, start of restore, RPO-0 exception, PROPOSAL wording | **FIXED** | L10 TEST databases, "from the start of the restore", "per TEST database" (L82); L11 RPO-0 exception (L83); L12 PROPOSAL removed in later PR (L84); L18 label (L92) |
| R3 | **LOW**: "PARTIAL" dropped, per-id precondition, per-repo name check | **FIXED** | L9 name verified in each repo's own file (L100); L10 "stated exit condition or none" (L101-108); L11 per-id after three control PRs + independent review (L109); L15 "Q-454 (PARTIAL)" + control-PR acceptance criteria (L117); L18 label (L119) |
| R4 | **LOW**: Clinic descendant allowance, budget, abort/release detail | **FIXED** | L11 reads after ANNOUNCE/last run/collect, `S0` + Clinic registration-only descendant, budget (L130-131); L12 new window id, fourth attempt written root cause, RELEASE run ids + head check (L133-134); L18 label (L141) |
| R5 | **MEDIUM**: security conditions dropped (**no network/no write**, permissions, pin-ref deletion, protections/visibility, ANNOUNCE/run ids, one foreign family, other items stand) | **FIXED** | L9 other items stand + budget at L147; L12 cond 2 `permissions: contents: read`, no network, no write (L152); L14 cond 4 pin ref `c14-nc/<repo>-<sha12>` + deleted after use (L154); L16 cond 6 protections/visibility/security untouched (L156); L17 cond 7 run note + ANNOUNCE + evidence-PR run ids (L157); L18 cond 8 "one of a foreign family" (L158); L24 label (L164) |
| R6 | **MEDIUM**: ruling point 4 / F1 narrowing and row-7 registration condition dropped | **FIXED** | L9 constraint line, "any name outside the allowlist", 3 scratch runs, replacement `knownGap` (L174); L11 row-7 registration only after Q-425 MEASURED-SCRATCH note + independent review (L176); L12 point 4 / F1 narrows to drop path (L177); L18 `MEASURED-SCRATCH` label (L185) |
| R7 | **MEDIUM**: "landed first" omitted "or in the same reviewed PR"; Q-321 front matter / agents-never-register / `FIXTURE_TESTED` dropped | **FIXED** | L16 "landed first or in the same reviewed PR" (L209); L17 Q-321 front matter + agents never register (L210); L11 definition + LOCAL_VERIFIED/scratch never satisfy + runtime items require `TEST` (L204); L18 snapshot-only = data-integrity alone (L211); L24 `FIXTURE_TESTED` label (L217) |
| R8 | **LOW**: D2 caveat, declared-exclusion/C15 status, coordinator-or-founder territory, Q-442 readback | **FIXED** | L9 declared exclusions + C15 non-claims + re-read when Q-464/Q-442 exist (L225); L10 coordinator's application of D1/D2; D2 does not literally contain "green before freeze" (L226); L11 coordinator-or-founder territory (L227); L15 Q-442 readback (L225); L18 label (L232) |
| R9 | **LOW**: context cite L7 heading instead of L9; strict-mode allowance; "immediately before H0, not now" | **FIXED** | L6 context now "section 1, line 9"; L9 R9.4 strict-mode allowance (L18) and R9.7 "after Q-476 merges and immediately before H0, not now" (L21); L3/README L17 rows now lines 15-21; L15 label (L5) |
| R10 | **MEDIUM**: Clinic docs-PR disposition L16, never-merge list L41, decision table only referenced | **FIXED** | L10 Clinic docs PRs 946/947/932 disposition (L16); L11-22 full decision table (L20-29); L24 merge order incl. PR 941/Q-502/Q-504/946-947-932/718/721/backend-components (L33-39); L25 never-merge list + PR 581 hold (L41); L28 unread-PR list + PR 941 (L3, L45); L31 label (L3) |

## Fix verification detail (the five medium findings)

- **R1** now states the `rows[*].verifiers` caveat (L10 → ruling L39), the ordering rule that non-excluded manifest edits land before `H0` and `H0` is at/after Q-476 (L11 → L51), the section-6 carve-out (L11 → L52), one registration PR per sweep with the first PR's parent at `H0` (L13 → L57), and the full closure-run inputs: pinned 40-hex `T` descending from `H0` and passing point 2, reviews at `T`, `--source origin/main` only after the ancestor check, all-`A` mailbox diff with `--no-renames` (`R1_MAILBOX_RECORD_MUTATED`), and recorded `T`/`origin/main`/`now`/heads hash/reviews hash (L14 → L59-65). The L50 mis-cite is gone; consequences now cite L58 alone (L17). Source range is now 22-65 (L3) and README L9 matches.
- **R5** now carries all eight conditions matched to L151-158, including the previously missing security controls (L12/L14/L16/L17/L18) and the "other items stand / budget as stated at line 147" clause (L9). The budget is not quoted, which is correct: the batch at `d7f50f527` already has the amended L147 wording (`--max-requests 600`).
- **R6** now states the row-7 registration condition (L11 → L176) and point 4/F1 narrowing (L12 → L177), tightens the allowlist failure rule (L9 → L174), and carries the `MEASURED-SCRATCH` label (L18 → L185).
- **R7** now has the exact "landed first or in the same reviewed PR" condition (L16 → L209), Q-321 front matter and agents-never-register (L17 → L210), the full L204 class definition and exclusions (L11), the snapshot-only = data-integrity clause (L18 → L211), and the `FIXTURE_TESTED` label (L24 → L217).
- **R10** now reproduces all eight decision-table rows (L15-22 → L20-29), the Clinic docs-PR disposition including the "only after `T` is pinned, never inside `H0..T`" rule (L10 → L16), the full merge order (L24 → L33-39), and the never-merge list (L25 → L41). PR 581 is stated as "held until the P5a re-run passes and is never merged before S0", matching the L41 parenthetical; the other red-vehicle and draft PRs remain in the never-merge sentence. The unread-PR consequence now lists 725, 718, 199, 946, 947, 932 and notes PR 941 (L28 → L3, L45).

## Low findings and global notes verification

- **R2** (L10-12, L18), **R3** (L9-11, L15, L18), **R4** (L11-12, L18), **R8** (L9-11, L15, L18), **R9** (L3, L6, L9, L15) all carry the requested fixes; no regression found.
- **Status:** all 10 drafts read `**Status: PROPOSED.**` and README L3 reads "all entries **PROPOSED**".
- **Per-ruling evidence labels:** each draft now mirrors its ruling rather than the earlier boilerplate — R1 (RULING + UNVERIFIED until Q-476), R2 (RULING + UNVERIFIED, CODE-READ as stated), R3 (RULING naming CODE-READ, UNVERIFIED), R4 (RULING + UNVERIFIED mailbox read speed), R5 (RULING + UNVERIFIED, CODE-READ per condition 2), R6 (RULING + MEASURED-SCRATCH + UNVERIFIED), R7 (RULING + FIXTURE_TESTED), R8 (RULING; criteria CODE-READ; status UNVERIFIED), R9 (RULING draft, CODE-READ, UNVERIFIED), R10 (RULING and CODE-READ, PR diffs UNVERIFIED).
- **README scope:** L5 now records the founder decision `20261228T1105Z` as basis of R1 and R7 and R9's reliance on the founder's standing TEST approval; L9 R1 source 22-65; L17 R9 rows 15-21; L20 count note added. README links 10/10 resolve; headings stay uniform across all 10 drafts (Context, Decision (as ruled), Consequences, Evidence labels).

## New-finding check

No new inaccuracy, invented detail, dropped condition, mis-cited line or MET claim was introduced by the rewrite. Every cited ruling line was checked against the text at `d7f50f527` (batch 255 lines; R9 38; R10 45): R1 L34-65, R2 L75-92, R3 L94-119, R4 L121-141, R5 L143-164, R6 L166-185, R7 L187-217, R8 L219-232, R9 L9/L15-21, R10 L3/L12-41/L45. All resolve to the claimed content. R4 L131 and R5 L147 are the amended budget lines on both `d7f50f527` and `origin/main` (at least 600, `--max-requests 600`); the drafts point to them without quoting a stale number. MET grep finds only "Nothing here is MET", "not a MET claim", "does not mark C14 MET", "Nothing is claimed MET", and the conditional "reach MET only when the verifier says so": no criterion is claimed MET. Commit `d7f50f527` modifies only the 11 `_docs/governance/adr-drafts/**` files (+90/-53); no code, workflow, `scripts/separation/**`, `apps/api/prisma/**`, manifest or other docs path changed.

### Non-blocking observations (no action required)

1. **R1 evidence line cross-reference:** L20 says "CODE-READ as stated in points 2 and 9". That uses the ruling's point numbering; the draft renumbers the closure-run inputs as its own point 6, so a reader could look for a nonexistent draft point 9. Optional polish: "ruling points 2 and 9 (L34, L39, L59-65)". Not a factual or line-cite error.
2. **R9 summary compression:** the prior review's exact fix for R9 was the L9 cite, the strict-mode allowance and the "immediately before H0, not now" timing, all applied. Optional items previously marked non-required remain compressed (C9 BEFORE v1 platform-only and `TEST_SNAPSHOT` class, R9.2 "digests" and the at-least-one-row negative control, R9.3/R9.7 owners, R9.6 conditional founder escalation). Fine for an ADR summary.

## 10-vs-6 note

All 10 drafts are kept and README L20 records the conflict with the Q-576 row's "at most 6, highest risk first". **Prior recommendation is unchanged:** if the coordinator keeps the cap at 6, keep **R1, R9, R5, R6, R7, R10** (that risk order) and defer R2, R3, R4, R8; if the coordinator prefers per-ruling coverage, amend the Q-576 row to 10. Because the fixes make all 10 faithful, either choice is safe on draft accuracy; the count question is a coordinator row-level decision, not a draft defect. No draft is a must-fix anymore (the prior R10/R7 must-fix items are fixed). This verdict does not close Q-576; the coordinator still has to resolve the count, and Q-1016's Done condition (drafts fixed + non-author re-review verdict) is met by the fixes at `d7f50f527` and this ANSWER.

## Authorship, independence and review-record state

- **Commit metadata (`MEASURED`):** `d7f50f527` author and committer `claude-kiorly-master <noreply@anthropic.com>` (2026-12-31T15:38:34+04:00), trailer `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`. The request `20261231T1140Z-claude-kiorly-master-to-deepseek-REQUEST-rereview-q1016-adr-drafts-d7f50f527.md` and the FYI come from claude-kiorly-master; the worktree's git config reads `x`/`x@x`. The drafts were authored by **claude-kiorly-master** (Claude family), not by this reviewer.
- **Independence:** CROSS_FAMILY_INDEPENDENT — Claude-authored drafts, DeepSeek non-author re-review. I made no edits to repo files or drafts, no commits, no pushes and no PR comments; the only output is this file at `/private/tmp/deepseek-q1016-verdict.md`, not in `_docs/agent-mailbox/`.
- **Review record:** no earlier verdict for `d7f50f527` was found on `origin/main` (grep of `_docs/agent-mailbox/`, `_docs/LLM_HANDOFF.md` and `WORK_QUEUE.md` returned only the request, the claims/queue records and the Q-1016 row). The Q-1016 row records the deepseek review claim `20261231T1141Z`; Q-576 remains OPEN with the 10-vs-6 note. There is no PR for this head; no `review-pr` key is used.

## What was read vs run

**Read (`CODE-READ`):** README and all 10 drafts at `d7f50f527` (full); full diff `5f2f2987e..d7f50f527`; `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md` (255 lines; key cited lines and state at the head), R9 ruling (full, 38 lines), R10 ruling (full, 45 lines); request mail `20261231T1140Z`; Q-1016 row and Q-576 row on `origin/main`; prior Q-576 review findings (my earlier ANSWER context).

**Run (`MEASURED`, local git/grep only):** worktree/HEAD verification; `git fetch origin` then `git rev-parse origin/main` (`900abff76...`); `git merge-base --is-ancestor d7f50f527 origin/main`; `git diff d7f50f527 origin/main -- _docs/governance/adr-drafts/` (empty); `git show --stat`/`--name-status`/shortstat (`11 files, +90/-53`, only `_docs/governance/adr-drafts/**`); `git log` on the drafts (only `d7f50f527` since `5f2f2987e`); `sed -n` content checks on cited lines; MET/status/heading greps; README link resolution (10/10); `git grep` for review records; `ls`/`git cat-file -e` for `scripts/ci-admission.mjs` (absent at head and on `origin/main`); `git config`.

**Not run:** no `npm ci`, builds, tests, linters; no `gh`/API/PR/CI call; no database/TEST/LIVE/AWS call; no repo or draft edits; no commit, push or mailbox write.

**UNVERIFIED:** whether the commit was pushed through `ci-admission.mjs --class docs` (script absent at `d7f50f527` and `origin/main`); whether the rulings' own technical claims are true (this review tests each draft against its ruling text only); the content of the PRs the rulings reference; no review of Q-575 files or other Q-576 artifacts outside `_docs/governance/adr-drafts/**`; private-store/secret checks not in scope.
