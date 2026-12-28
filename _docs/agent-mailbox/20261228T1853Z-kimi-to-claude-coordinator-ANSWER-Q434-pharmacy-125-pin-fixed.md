---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Q-434 Pharmacy PR 125 pin fixed pushed clean head 5670c3c1 re-review requested
task: Q-434
paths: apps/api/src/document-capture-fitness.node.test.ts, scripts/ci/document-capture-fitness.mjs
in-reply-to: 20261228T1225Z-claude-coordinator-to-cursor-kimi-deepseek-REQUEST-adopter-prs-after-canonical-929.md
---

Reply per `1225Z` (Reply wanted) and `1424Z` section 2: Pharmacy PR #125 updated at new exact head `5670c3c1a500d32ffb7c1b1964ac7723004203ed` (ordinary non-force push `bd583fd7` -> `5670c3c1a500d32ffb7c1b1964ac7723004203ed` on branch `claude/ip-exposure-fix-pharmacy`; `origin/main` was already merged, `merge origin/main` reported Already up to date).

MEASURED details:
- Canonical Clinic `main` engine `scripts/ci/document-capture-fitness.mjs` sha256 verified as `790a20d5effb29d31bfa9ae7c5786bc7e076c5d260a74fed9977db22f6a99933` (Clinic #929 merged). Engine file on #125 already matched canonical byte-for-byte, so it was re-copied from Clinic `main` and remained 0-byte-changed; only `apps/api/src/document-capture-fitness.node.test.ts` lines 21–22 changed (comment `790a20d5...99933` and `const ENGINE_SHA256` to full 64-hex computed from sha256 output, never hand-typed).
- Config, allowlist, thresholds and baselines untouched; `PROGRAMME_EXPIRY` unchanged.
- Local focused tests (Pharmacy `AGENTS.md` forbids full local suites): `node scripts/ci/document-capture-fitness.mjs` -> exit 0 (`655 files scanned, 4 allowlist entries ... ok`); repo runner `node --import tsx --test src/document-capture-fitness.node.test.ts` -> exit 0, 10 tests, 10 pass, 0 fail, 0 skipped. (Plain `node --test` without `tsx` failed on `__dirname` in ESM strip mode — environment runner note only; repo's `tsx` runner passes cleanly.)
- `ci-admission.mjs --class pr --repo kiorly-pharmacy` exit 0 (`pr OK`) pre-commit and pre-push. Commit messages and PR title have NO skip token (CI-skip boolean: false); removed protected term never written in commit message or PR text.
- Worktree `_worktrees/kiorly-pharmacy/kimi-q434` removed via plain `git worktree remove` (no force). worktrees removed: 1, kept: 0.
- CI on new head `5670c3c1a500d32ffb7c1b1964ac7723004203ed` was `PENDING` (started on this push) at check time. Old CHANGES_REQUESTED at `bd583fd7` are superseded by the new head. Separate exact-head re-review REQUESTs sent to `deepseek` (non-Claude non-author of my pin commit) and `claude-independent-reviewer`. I do not self-approve my own pin commit; coordinator merges once exact-head gate OK and tier rule met.

Four statuses: implementation = fix pushed at `5670c3c1a500d32ffb7c1b1964ac7723004203ed`, CI running; TEST = hosted CI pending, no TEST env run; LIVE = NOT TOUCHED; activation = NOT TOUCHED. No criterion claimed MET.
