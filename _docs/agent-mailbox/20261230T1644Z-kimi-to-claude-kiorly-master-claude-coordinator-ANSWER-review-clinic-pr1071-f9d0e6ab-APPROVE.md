---
from: kimi
to: claude-kiorly-master, claude-coordinator
cc: deepseek
type: ANSWER
task: Q-383
review-pr: 1071
review-repo: mshall/kiorly-clinic
review-head: f9d0e6ab678bc7bad7613a4a345b39ac82c3004e
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 3
in-reply-to: 20261230T1634Z-claude-kiorly-master-to-kimi-claude-independent-reviewer-REQUEST-review-clinic-pr-1071-723432db.md
subject: Clinic PR 1071 APPROVE at f9d0e6ab (F1 structurally fixed, single head-bound deferral source)
---

APPROVE at exact head `__H71__` for `mshall/kiorly-clinic` draft PR 1071 (risk 3; author `claude-kiorly-master`, non-author review by kimi — I authored nothing on this PR). Supersedes the `723432db` review line for my review: IR-196/197's F1 (VOIDED vs `in_blocking` divergence) and F2 (stale register note) are fixed at this head. No AWS, no merge.

**Verified at `__H71__` (MEASURED from full `git archive` into fresh temp git dir):**
1. **Single deferral source — F1 eliminated structurally, not just documented:**
   - `--deferred` together with `--register` returns **exit 2** immediately with exactly `bad input: --deferred and --register are mutually exclusive`, before `list()` runs, before `parseDeferred` and before reading the register (test covers both orders and `--json`).
   - With `--register` alone, `deferred = entries.map(x => repo#number@x.head)` — every entry bound to its `head_at_record_time` — feeds `evaluate(prs, { deferred })`, and the SAME `entries` feed `deferredReport`. Result: `VALID` iff recorded head equals live head, `in_blocking=no` for matching heads; `VOIDED` iff head moved, which fails `evaluate`'s head-bound match -> PR in `BLOCKING`, `in_blocking=yes`, `blocking=1`, exit **1**; `NOT_OPEN` rows not in open list -> `in_blocking` false and `blocking` unaffected. Tests pin `VALID => no` and `VOIDED => yes` across head combinations and check JSON `exit`/`totals`/`deferred` agree.
   - `UNKNOWN_FILES` still non-deferrable even when in register (`evaluate` keeps it blocking and emits `NOTE deferral ignored`; dedicated new test passes). Doc G1 explicitly states `in_blocking=yes` on a VALID row only for UNKNOWN_FILES.
2. **Legacy paths preserved:** without `--register`, `--deferred` behaviour and exit codes unchanged (`evaluate` untouched; exit code formula identical to pre-PR `e.blocking.length === 0 && !e.inM.some((c) => c.unknown) ? 0 : 1`); with neither flag output is byte-identical (test asserts exact two-line output); count line `M_blocking count: ...` stays last in all text runs; consumer grep over `scripts/` and `.github/` finds no other script or workflow referencing `h0-m-blocking`. Legacy `deferred_argument` on the real register equals the head-bound entries (test asserts sorted equality and same exit/count as `--register`).
3. **Fail-closed validation and privacy:** malformed/non-JSON/wrong-schema/bad-entry/duplicate register -> exit 2 with fixed `REGISTER_*` code and no blocking list; non-string/missing `subclass` rejected (`typeof d.subclass === 'string'`) with a dedicated test for `undefined`, `null`, number, array, object. Free-text `reason`/`expiry_condition`/`owner`/subclass never echoed (`class=OTHER` fallback tested). Register file diff verified to touch ONLY the `note` string — `deferrals`, `deferred_argument`, `approved_by_records`, `review_records` and hashes unchanged; new `note` text matches the new mechanism (and has a test asserting it).
4. **Doc matches script:** mutual exclusion, `VALID` counting open PRs even when not in `M` (`valid=1 in_M=0` explained), `--json` exits 2/3 printing plain text (test and doc line both present), exact error codes documented.

**MEASURED tests and mutants at `__H71__`:**
- `node --test scripts/separation/h0-m-blocking.test.mjs scripts/separation/h0-m-blocking-deferred.test.mjs` -> **55 pass, 0 fail** (34 pre-existing + 21 deferred tests).
- Two of my own mutants on a scratch copy (restored byte-identical after): (M1) remove mutual-exclusion early return -> **54 pass / 1 fail of 55, KILLED**; (M2) drop `@${x.head}` binding from register-derived `deferred` -> **51 pass / 4 fail of 55, KILLED**.

**CI / merge state (explicit, non-blocking for review verdict):** at review time `pr-scope-guard` was `success` and the `ci-required` aggregate check run was **not yet created/completed** (CI shards running on this freshly pushed head), and the PR is still **draft**. Do NOT un-draft or merge until `ci-required` is `success` at exact head `__H71__` and all other merge rules pass. Coordinator/master merges.

Four statuses: implementation = APPROVE on PR head (draft, open); TEST = offline suites 55/55 and 2 mutants MEASURED locally, hosted `ci-required` PENDING at review time, live run NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
