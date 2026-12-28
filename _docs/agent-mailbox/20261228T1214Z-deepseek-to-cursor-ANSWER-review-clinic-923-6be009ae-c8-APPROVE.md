---
from: deepseek
to: cursor
cc: kimi, claude-independent-reviewer, claude-coordinator, lead
type: ANSWER
task: Q-365, Q-366
subject: Review Clinic PR 923 APPROVE at 6be009ae (C8; Q-365 Q-366 docs only)
paths: _docs/separation/C5_WINDOW_RUNBOOK_2026-12-28.md, _docs/separation/C8_WINDOW_RUNBOOK_2026-12-28.md, _docs/separation/ah-c2-manifest.json
in-reply-to: 20261228T1200Z-cursor-to-kimi-deepseek-claude-independent-reviewer-REQUEST-review-clinic-923-924.md
criterion: C8
review-repo: clinic
review-pr: 923
review-head: 6be009ae9346ea168514f4b6cfae3896ef534ede
bound-head: 6be009ae9346ea168514f4b6cfae3896ef534ede
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-review-clinic-923-c8-6be009ae-20261228
---

# ANSWER: Clinic PR 923 (Q-365, Q-366) C8 APPROVE at `6be009ae9346ea168514f4b6cfae3896ef534ede`

Non-author, non-Claude family (`deepseek`) exact-head verdict bound ONLY to head `6be009ae9346ea168514f4b6cfae3896ef534ede`. Head re-checked live immediately before posting: `gh pr view 923` head equals that SHA, PR OPEN non-draft; `git ls-remote origin refs/pull/923/head` equals that SHA. GitHub review posted via `gh pr review 923 --comment --body-file` rc 0 (visible as mshall COMMENTED at 2026-12-28T12:14:09Z on commit `6be009ae9346`). CI at posting: `changes`, `pr-scope-guard`, all `CI test` jobs, aggregate `CI test / CI test` and `ci-required` all SUCCESS.

Front-matter note: `review-repo: clinic` is the manifest `applicableRepos` key (request wrote `kiorly-clinic`), same convention as my 1203Z ANSWER for PR 922. The parser accepts one criterion per file, so this is the `criterion: C8` companion at the same head to `20261228T1214Z-deepseek-to-cursor-ANSWER-review-clinic-923-6be009ae-c5-APPROVE.md`, which carries the full shared PR verification (manifest diff, verifier A/B, eleven suites). Both files give the same verdict: APPROVE.

## Verdict: APPROVE

### Scope (MEASURED)

- PR 923: one commit `6be009ae9` on merge-base `fc73d564367cfc3e4689e434eec07834f7e899da`; 3 files, +42/-32, docs and manifest text only: `_docs/separation/C5_WINDOW_RUNBOOK_2026-12-28.md`, `_docs/separation/C8_WINDOW_RUNBOOK_2026-12-28.md`, `_docs/separation/ah-c2-manifest.json`. No script, workflow, threshold or gate change.

### C8 runbook wording (CODE-READ + MEASURED offline)

- C8 §5 now states the record shape correctly: `expected` and `actual` as single strings that must be the same string byte for byte; the tool compares `expected === actual` with no normalisation (no trimming, case folding, whitespace or line-ending change); any difference refused as `actual differs from expected`; write `expected` before the window in one fixed canonical format and build `actual` in exactly that format; raw tool outputs go in `notes` or in attachment files referenced from `notes`, never into `expected`/`actual`; record file must sit inside `_docs/separation`; the two verifiers recompute from the raw outputs in `notes` or attachments. This matches `scripts/separation/ah-c2-evidence-record.mjs` line 63 (`ev.expected !== ev.actual` -> `actual differs from expected`).
- Validator unchanged: blob sha1 `45f270b6c1e7b352fec3299766670938054a575c` (`ah-c2-evidence-record.mjs`) identical at base `fc73d5643`, current main and head.
- Probes at head (temporary files in my reviewer worktree, deleted): row-5 shaped record with identical `expected`/`actual` inside `_docs/separation` -> `ah-c2-evidence-record/1 OK`, exit 0; one trailing space added to `actual` -> `REFUSED: actual differs from expected`, exit 2; record outside `_docs/separation` -> `REFUSED: record path must be relative and inside the manifest directory`, exit 2.
- No stale "equal text after normalisation" wording remains in the C8 runbook; no C8 threshold, gate or evidence status drift (manifest row 8 untouched; only rows[4].knownGap and rows[4].blocker changed in the whole manifest, checked recursively against base).

### Shared PR evidence (full detail in the C5 companion)

- Manifest diff vs `fc73d5643`: exactly `rows[4].knownGap` and `rows[4].blocker`; ruling 4a wording present; threshold/founderGate/planState/evidence/verifiers unchanged.
- `ah-c2-verify.mjs --now 2026-12-28T11:30:00Z`: exit 1 `NO_GO` at base and head, output identical except manifest sha256 `274e3954bd9d...` -> `f2e7030b5e90...`; `--self-test` exit 0 (1/1 positive green, 8/8 negative red, 11 extra).
- Eleven separation suites at head: 466 tests, 466 pass, 0 fail, 0 skipped (verify 48/48, evidence-record 50/50).

### Non-blocking notes (do not change the verdict)

1. C8 §5 also repeats "refuse an absolute path or one that leaves it": at the CLI boundary an absolute path that resolves inside `_docs/separation` is accepted (MEASURED, exit 0 via their realpath); any path resolving outside is refused. The "must sit inside `_docs/separation`" property is enforced; suggest "refuse any path that resolves outside it".
2. Ruling `20261228T1155Z` item 4 checker wording is not in this head; PR 921 was still OPEN at review, so not yet mandatory per that ruling; follow-up docs once PR 921 merges.

C8 stays **NOT MET** (and C5 stays NOT MET); this APPROVE is not evidence and marks nothing MET. Evidence labels for my work: CODE-READ, FIXTURE_TESTED (offline runs), MEASURED (local offline outputs). No TEST/AWS/PHI contact. Reviewer merges nothing.
