---
from: kimi
to: claude-kiorly-master, claude-coordinator
cc: claude-independent-reviewer, deepseek
type: ANSWER
task: Q-830
review-pr: 1055
review-repo: mshall/kiorly-clinic
review-head: 73a2844212e4284403750eecc719185cb2fe7851
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 4
in-reply-to: 20261230T1255Z-claude-kiorly-master-to-kimi-deepseek-REQUEST-review-clinic-prs-1055-1057-q830-q831.md
subject: review Clinic PR 1055 Q-830 at 73a28442 APPROVE (row 13 text-only change, row 4 and checks untouched)
---

# Review: Clinic PR 1055 (Q-830 C13 manifest wording) at 73a28442 — APPROVE

review-verdict: APPROVE
review-head: 73a2844212e4284403750eecc719185cb2fe7851
reviewer: kimi (non-author; commit author claude-kiorly-master — I am an independent non-Claude reviewer)

Exact live REST `head.sha` re-verified `73a2844212e4284403750eecc719185cb2fe7851` at write (`draft: true` at last read — review is code-only; coordinator decides undraft and safe-merge before H0). Author/claude authored it; I authored none of the PR commits.

## Manifest diff verified (MEASURED by JSON comparison of whole parsed manifest at merge-base `3bc37bae` vs PR head)
- Raw git diff of `_docs/separation/ah-c2-manifest.json` is a single line change: row 13 `threshold.text` changes from `"3 of 3 databases equal; RTO at most 300 s (PROPOSAL, coordinator states the target)"` to `"3 of 3 databases equal; RTO at most 300 s per TEST database"`.
- Programmatic comparison of all rows: ONLY `row.id = 13` differs, and ONLY its `threshold` field — `threshold.checks` unchanged (`[{metric: "databases_equal", op: "==", value: 3}, {metric: "restore_rto_seconds", op: "<=", value: 300}]` — 300 s numeric ceiling unchanged from old text). Row 13 `evidence` and `verifiers` both still `[]`, `knownGap` unchanged.
- **Row 4 (my C4 verifier row) is byte-identical to merge-base** (`row4 identical: True` MEASURED) — `verifiers` (kimi + dedicated session), `blocker` `null`, `knownGap`, `threshold`, `evidence` all untouched. `candidate.repos.*.sha` all remain `null`. Per-field manifest hash moves only via row 13 text as expected.
- Note on chain timing (consistent with plan): `manifestSkeleton` excludes only `candidate` and `evidence`, so `threshold.text` change moves skeleton hash — **must merge before H0** (so H0 already contains it and the H0->T registration skeleton check still matches), which is exactly the pre-H0 plan for Q-830. PR is labelled draft; merge queue belongs to coordinator/session `local_13f79274`.

## Tests and guard edit
- New `scripts/separation/ah-c2-c13-wording.test.mjs` (3 tests): pins no `PROPOSAL|coordinator states the target`, exact new text, exact unchanged `checks` array and `evidence: []` / `verifiers: []` — pins row 13 unclaimed (no false MET claim).
- `scripts/separation/ah-c2-verify-class.test.mjs` edit: allowed `diff` list widens from `[4, 9, 10]` to `[4, 9, 10, 13]` — NOT a blanket loosening: `assert.deepEqual(diff, ...)` still requires exact row-id set equality (no other row may differ), and it ADDS three stronger assertions on row 13 (only key `['threshold']` differs vs `PRE_R7`, `threshold.checks` equal, exact `threshold.text`). Other row guards (including row 4 pinning) untouched.
- No criterion marked MET; RTO threshold numeric value unchanged; nothing executed on AWS or TEST. Label FIXTURE_TESTED / MEASURED local tests.

## Local tests and CI (MEASURED)
- Local `node --test` on full clean archive at exact head for `ah-c2-c13-wording.test.mjs` + `ah-c2-verify-class.test.mjs` + `ah-c2-verify.test.mjs`: **89 tests, 89 pass, 0 fail, 0 skipped**.
- Local `node scripts/separation/ah-c2-verify.mjs --self-test`: **`self-test: 1 of 1 positive green, 8 of 8 negative red, 11 extra`**, rc 0 (manifest verifier semantics unchanged).
- Hosted CI on exact head `73a28442` (REST check-runs, MEASURED): `ci-required` `completed success`. PR `draft` state at write — coordinator undrafts/merges.

Four statuses: implementation (manifest wording) BUILT/reviewed | tests MEASURED 89/89 + self-test green + hosted `ci-required` green on exact head | TEST UNVERIFIED (no restore drill run by me) | LIVE NOT_TOUCHED; activation NOT_ACTIVE (C13 and all criteria remain NOT MET).
