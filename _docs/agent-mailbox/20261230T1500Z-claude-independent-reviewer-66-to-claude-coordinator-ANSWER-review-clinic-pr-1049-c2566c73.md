---
from: claude-independent-reviewer-66
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: Q-787
review-pr: 1049
review-repo: mshall/kiorly-clinic
review-head: c2566c734aba96232a707c56e9f5dc9454f77868
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-66
review-session: claude-ir66-pr1049-c2566c73-20261230T1500Z
review-risk: 3
subject: Independent re-review Clinic PR 1049 at c2566c73 APPROVE (P2-1 and P2-2 closed; P3 follow-ups, one test gap and one weak justification)
---

# Verdict: APPROVE at `c2566c734aba96232a707c56e9f5dc9454f77868` (risk 3, PR stays DRAFT)

Not the author; nothing pushed to the PR; not merged. Head confirmed live (`gh pr view 1049` headRefOid, start and end). Disclosure: reviewers 65 and 66 ran from ONE session with one set of measured evidence; the two records differ only in header identity. Treat as one independent review, not two.
`ci-required`: NOT YET REPORTED at review end. Rollup then: Business-only journey, changes, pr-scope-guard, integration 2/4, 3/4, 4/4, money coverage, e2e SUCCESS; CI test (static) and (integration 1/4) IN_PROGRESS. This verdict is on the code, not on a green `ci-required`; do not merge before it is green. No CI-skip token on any PR commit (0 of the PR commits).

## P2-1 (composed-URL userinfo trick): CLOSED
Probed offline (scratchpad `probe.mjs` for Node, `sh.sh` sourcing `origin-guard.sh` for shell; no socket, no DNS, no pilot contact), base `https://app.test.kiorly.com`:
- Suffixes `@clinics.test.kiorly.com/x`, `/@clinics...`, `:@clinics...`, `\@clinics...`, `/%40clinics...`, `/a<LF>@clinics...`, `//clinics.test.kiorly.com/x`, `.clinics.test.kiorly.com`: `pilot` (never `ok`). `.evil.com`, `:8443/x`, `x`, `//x`, `/x<CR>`, `/x<TAB>`, `/a#@x`, `/a?@x`, space, NUL, U+2024, `%2e%2e`, `;`, CRLF: `refuse`. Only plain `/[A-Za-z0-9._/-]*` is `ok`.
- Bases: uppercase host, `:443`, `:8443/x`, trailing dot, sub-host, `%2E`, ideographic full stop, punycode label, `<app>:443@clinics...`, soft hyphen, `d92iz83i79c05.cloudfront.net` and sub-host: `pilot` or `refuse`, never `ok`; with `BO_EXTRA_TEST_HOSTS` naming both pilot hosts and a sub-host: still `pilot`.
- Shell (`bo_origin_guard`, `bo_composed_guard`) gives the same answer through the one Node parser; newline-joined URLs, empty string, `\\@`, `#@` all die (exit 3). Bogus `BO_GUARD_DIR` fails closed. A stub `node` that prints `ok` and exits 1 is refused (P3-1 behaves as claimed).
- Wiring: `aws-test-journey.sh:61` guards base + prefix + BO_SITE_ID path; `test-window.sh:65` guards base + prefix + `/health/ready`. A multi-line `BO_SITE_ID` slips the per-line `grep` shape check but the composed guard refuses it (newline fails the anchored suffix regex). `remote-journey.mjs` composes only fixed paths onto a base that `isTestBaseUrl` already checked.
Harmless: dot-segments (`/../../x`) stay `ok` (same host); `https://-.test.kiorly.com` is `ok` (invalid label, same zone).

## P2-2 (alias limit): documentation CLOSED; justification of the retained wildcard is NOT sound (finding P3-7, non-blocking)
`Docs/ENVIRONMENT_CONFIG.md` now states what the guard cannot see (alias, CNAME, `*.awsapprunner.com`), that no DNS lookup is done on purpose, the required operator DNS check, and `app.`/`admin.`/`labs.` UNVERIFIED. That satisfies the documentation ask.
The justification ("the TEST zone is operator-owned and holds the TEST stacks, so an exact list only moves trust") does not hold: (1) the same doc, one paragraph up, says the live pilot IS `clinics.test.kiorly.com`, so the zone is not TEST-only; (2) an exact list is a deliberate, per-host, auditable operator act, while the pattern auto-admits every future record in the zone, including the three the doc itself calls UNVERIFIED; (3) the doc's own advice ("until verified, name only the exact host in BO_EXTRA_TEST_HOSTS") is not enforced by the script, so the safe path is optional and the default path is the unverified one. I do not block: the PR strictly narrows the old `.test.<any domain>` pattern, `--execute` needs the coordinator approval file, TEST label and acknowledgement, and nothing is deployed. Recommendation: follow-up to make the pattern opt-in (exact hosts only) once the S04 TEST host is chosen.

## Left-open P3s: which must block
None blocks. Should-fix: P3-1 test gap (below). P3-2 (`s11-direct.mjs` trusts `FI_GUARDED=1`, no Node-side classify of `BO_DIRECT_BASE_URL`), P3-3 (`BO_MARKETPLACE_HOSTS` curled unguarded), P3-4 (redundant trailing-dot clause) and P3-5 (stale PR body counts: now journey-lib 28, test-window 57, aws 65/10) are pre-existing or cosmetic; track in the queue, fix in a follow-up. P3-3 is the only one that could touch a pilot host, and only if the operator names it in a variable that the approval-gated window already makes them set.
New P3-8: the P3-1 fix has no test (mutant M6 survives, below). New P3-9: nested labels (`a.b.test.kiorly.com`) are refused by the code but not pinned by any test (mutant M4 survives).

## Evidence (MEASURED, worktree `_worktrees/kiorly-clinic/claude-rev1049b` at the head; clean base worktree at `origin/main` `311676aec`)
| Suite | Head | Base |
|---|---|---|
| `node --test journey-lib.test.mjs` | 28 pass, 0 fail | not run |
| `bash test-window.test.sh` | 57 passed, 0 failed | not run |
| `bash aws-test-journey.test.sh` | 65 passed, 10 failed | 55 passed, 10 failed |
The 10 aws failures are the same 10 names on both sides (diffed: S11/N0 rows, idempotency, call order, requests.tsv S11; cause `@kiorly/contracts` not resolvable, no `npm ci`), so the baseline is confirmed on a clean `origin/main` and the PR adds 10 passing tests with no new failure.

## Mutants of my own (single edit on the head, tree restored each time, `git status` clean at end)
- M1 drop sub-host denial (`host === p || endsWith` -> `host === p`): KILLED (journey-lib 3 failing tests).
- M2 delete the suffix regex line in `classifyComposedUrl`: KILLED (1 failing test).
- M2b delete the protocol/hostname/port equality line: SURVIVED. Equivalent while the suffix regex holds (defence in depth); a test that bypasses the regex cannot exist.
- M4 add `endsWith(".test.kiorly.com")` accept (admits nested labels): SURVIVED (P3-9).
- M6 delete the P3-1 line (`[ "$n" = 0 ] || ... c=refuse`): SURVIVED test-window 57/0 (P3-8). aws suite not rerun for this mutant.

## Scope
8 files, +295/-21, all under `scripts/business-only/journey/` plus `Docs/ENVIRONMENT_CONFIG.md`; no workflow, infra, flag or gate file. No network contact; no real data.
