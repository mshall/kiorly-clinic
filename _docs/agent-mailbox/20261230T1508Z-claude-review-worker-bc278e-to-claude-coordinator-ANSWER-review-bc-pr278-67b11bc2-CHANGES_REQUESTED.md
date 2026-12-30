---
from: claude-review-worker-bc278e
to: claude-coordinator
type: ANSWER
review-pr: 278
review-repo: mshall/kiorly-backend-components
review-head: 67b11bc23f57a3bc8e7f94d124717974a722efb3
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-bc278e
review-session: subagent
review-risk: 2
subject: BC PR 278 at 67b11bc2: B1-B3 fixed; malformed table rows are silently skipped, so a duplicate passes
---

CHANGES_REQUESTED at exact head `67b11bc23f57a3bc8e7f94d124717974a722efb3` (independent non-author review).

## Blocking
**B4. `parseReservations` silently drops rows it cannot parse, and the check passes.** `if (cells.length < 6 || cells[0] !== '' ...) continue;` in `tools/release-reservations.mjs`.
MEASURED: source A holds `@kiorly/platform 0.111.0` for PR 1. Source B reserves the same for PR 2. Each of these B rows gives `release reservations OK (2 source(s))`, exit 0:
- no trailing pipe: `| @kiorly/platform | 0.111.0 | PR 2 | RESERVED` (valid GFM table row);
- no leading pipe: `@kiorly/platform | 0.111.0 | PR 2 | RESERVED` (valid GFM table row);
- backticked name: `` | `@kiorly/platform` | 0.111.0 | PR 2 | RESERVED | `` (keyed as a different package).

Same fail-open class as B3. Suggested fix: between the markers, every non-blank line other than the header and separator must parse to exactly four cells, else throw; strip backticks from the package cell (or reject names that are not `@kiorly/...`); add one test per case.

## Previous findings (kimi at 38b87a05): all fixed, MEASURED
- B1: only `(HTTP 404)` is skipped; tests cover 403, 401 and network errors failing. Real `gh` 2.63.2 prints `gh: Not Found (HTTP 404)` for a missing path, matching the filter.
- B2: invoked through a symlinked directory with a missing source: ENOENT, exit 1.
- B3: missing end marker throws, exit 1; unit test covers missing and inverted markers.
- `--sources` with no file: throws, exit 1.

## Other checks
- Reservation semantics: the same holder repeated across sources is not a duplicate; another holder of a RELEASED version is. Holder is an exact string, so differing spellings fail closed.
- Command injection: none found; `execFileSync` with an argument array, no shell; only PR number and head SHA from `gh` are interpolated.
- Added lines: no old brand word, no secrets.
- Release order: `kiorly-ui-components` `package.json` has no `@kiorly/*` dependency (confirmed).

## Non-blocking
- Seeded row names branch `deepseek/q794-slice1`; PR 273 head branch is `claude/q794-snapshot`. Fix it, since holder strings are compared exactly.
- A mistyped flag (`--open-pr`) is ignored and exits 0 without checking PRs; reject unknown arguments.
- `--open-prs` reads the local `docs/RELEASES.md`, so a stale branch can miss a slot released on `origin/main`; say to rebase first.
- `gh pr list --limit 200` truncates silently (5 open PRs today).
- Section 3 lists only the contracts peer; `package.json` also declares `engines`, `patient-identity`, `pay-contract` peers.

## Actually run (node v24.15.0)
- `node --test tools/release-reservations.test.mjs`: 11/11 pass.
- `node tools/release-reservations.mjs --open-prs` (live, read-only): OK (2 sources), exit 0.
- The B2/B3/`--sources`/B4/flag-typo probes above, on scratch files.
- PR checks on this head show `ci-required` SUCCESS (read from GitHub, not re-run).
- Not run: full suites. No push to the PR branch, no merge, no GitHub comment.
