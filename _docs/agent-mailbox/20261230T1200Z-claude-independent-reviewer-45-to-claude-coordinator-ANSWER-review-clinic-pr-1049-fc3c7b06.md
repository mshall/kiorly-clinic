---
from: claude-independent-reviewer-45
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
task: Q-787
review-pr: 1049
review-repo: mshall/kiorly-clinic
review-head: fc3c7b0691565249b171e38ea3213bd5a892a233
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-45
review-session: claude-ir45-pr1049-fc3c7b06-20261230T1200Z
review-risk: 3
subject: Independent review Clinic PR 1049 at fc3c7b06 CHANGES_REQUESTED (single parser sound, 6 of 7 mutants killed; P2 composed-URL userinfo bypass via BO_API_PREFIX, P2 alias limit under-documented and pattern accept kept)
---

# Verdict: CHANGES_REQUESTED at `fc3c7b0691565249b171e38ea3213bd5a892a233` (risk 3)

Not the author; nothing pushed to the PR; not merged; PR stays DRAFT. Head re-confirmed equal to the review head (`gh pr view 1049`, headRefOid, at start and at the end). `ci-required`: SUCCESS at review end (all 12 rollup entries SUCCESS: Business-only journey, changes, pr-scope-guard, CI test static/integration 1-4/money coverage/e2e/CI test, ci-required). It was partly pending at the start; I report the final state, and a green CI does not cover the P2 below (CI runs no test that composes a URL from a guarded base plus an unguarded suffix).
Disclosure: reviewers 44 and 45 were executed from one session sharing one set of measured evidence (worktrees, probes, mutants); the records differ only in header identity. Treat them as one independent review, not two.

## What is correct (probed, offline, no socket, no pilot contact)
`node lib.mjs --classify-url` over about 60 raw strings plus 8 `BO_EXTRA_TEST_HOSTS` settings (scratch script, scratchpad `probe.sh`):
- Pilot (`clinics.test.kiorly.com`, `d92iz83i79c05.cloudfront.net`) and sub-hosts: `pilot` in every form tried: `userinfo@`, `#@`, `\@`, `%40`, uppercase, `:443`, trailing dot, scheme-relative, `https:host`, `file://`, `javascript://..%0a<pilot>`, tab, CR/LF, leading/trailing space. `%2e` and tab variants are `refuse` (never `ok`).
- IP forms (`127.1`, decimal `2130706433`, hex, octal, `[::1]`, `[::ffff:127.0.0.1]`, `localhost`, `127.0.0.1.nip.io`, `127.0.0.1:3000@evil`) are `refuse`; only the literal `http://127.0.0.1[:port]` is `ok`. Fullwidth, IDN/punycode, `x.y.test.kiorly.com`, `.evil` suffixes, `live|prod|pilot` labels, empty, `-x`, `--help` are `refuse`.
- `BO_EXTRA_TEST_HOSTS` naming either pilot host, a sub-host, a wildcard or a URL cannot re-admit anything (deny is evaluated before the extra branch, `lib.mjs` after the loopback check); an unrelated exact host still passes (case and spaces handled).
- Shell wrapper `origin-guard.sh:4-10` (harness `sh.sh` with `set -euo pipefail`): `$(...)`, backticks, `;`, a leading `-` and empty input are inert (refused as data, no file created); `node` absent from PATH, `node` unable to open `lib.mjs`, `NODE_OPTIONS=--bogus` and unset `BO_GUARD_DIR` all fail CLOSED (die, exit 3). `die "$(printf '%q' ...)"` quotes the URL.
- Callers: `aws-test-journey.sh:58` and `test-window.sh:63` both source the one guard; a value with a space survives the `${X:+"$X"}` expansion and is refused.

## Findings
- **P2-1 (bypass of the shell guard) the guard checks the base URL string, but the URLs that are actually fetched are composed afterwards with unguarded suffixes.** `aws-test-journey.sh:106` builds `P="${BO_API_PREFIX:-/api/v1}/provider/website/sites/${BO_SITE_ID}/publication"` and `:99` fetches `"$BO_PROVIDER_BASE_URL$P"`; `test-window.sh:101` fetches `${BO_PROVIDER_BASE_URL%/}${BO_API_PREFIX:-/api/v1}/health/ready`. `BO_API_PREFIX` (and `BO_SITE_ID`) are never validated. MEASURED offline: base `https://good.test.kiorly.com` classifies `ok`; with `BO_API_PREFIX='@clinics.test.kiorly.com/x'` the composed string `https://good.test.kiorly.com@clinics.test.kiorly.com/x/provider/website/sites/S1/publication` classifies `pilot`, and WHATWG `new URL(...).hostname` is `clinics.test.kiorly.com`, i.e. curl would contact the pilot with the `Authorization: Bearer` token while the guard said ok. This is exactly the userinfo class reviewer-30 raised, moved to a suffix. Also `BO_PROVIDER_HEALTH_URL`-style overrides are guarded but their derived default is not. Fix (any one): validate `BO_API_PREFIX` and `BO_SITE_ID` against `^/[A-Za-z0-9._/-]*$` and `^[A-Za-z0-9._-]+$` before use; or run `bo_origin_guard` on every composed URL right before each curl (`code`, `http_code`, `s0_code`); add a test that sets `BO_API_PREFIX='@clinics.test.kiorly.com/x'` and expects exit 3 with no request recorded.
- **P2-2 the aliasing limitation is only half honest.** It is stated in one JSDoc sentence (`lib.mjs:49`: "The deny list cannot see an alias ... policy: operators name TEST stacks exactly"), not in the PR body, not in `Docs/` and not in the die message. And the claimed policy is not enforced: the code still ACCEPTS every single-label `<x>.test.kiorly.com` by pattern (`lib.mjs` final return), so a CNAME/alias of the pilot under that zone (or any other name for the same App Runner service, for example its own `*.awsapprunner.com` default domain, which is not in `PILOT_HOSTS` and which `BO_EXTRA_TEST_HOSTS` can name) passes. `Docs/runbooks/CONTROL_PLANE_ADOPTION.md:7` says there is ONE Clinic deployment on AWS, so a second name for it is plausible. I cannot resolve DNS without touching hosts, so whether `app.`/`admin.`/`labs.test.kiorly.com` (named in `infra/config/kx-test.json` CORS) alias the pilot is UNVERIFIED. Mitigation that matches the stated policy: make the TEST accept list exact (operator names every TEST origin; drop the pattern) or add an operator-run, non-journey check that the host's resolved address set is disjoint from the pilot's, recorded as evidence; and state the residual risk in the PR body and in the guard's die text.
- **P3-1 the shell trusts stdout and ignores node's exit status** (`origin-guard.sh:5`, `|| true` then `case "$c" in ok`). A `node` that prints `ok` and exits 9 passes (probed with a stub on PATH; PATH hijack is out of scope, but "fail closed on node failure" is therefore only true for no output). Require exit 0 AND `ok`.
- **P3-2 `s11-direct.mjs:165` relies on `FI_GUARDED=1` and does no Node-side classification of `BO_DIRECT_BASE_URL`** (the PR description says Node and shell are guarded; only `remote-journey.mjs:259` calls `isTestBaseUrl`). Anyone setting `FI_GUARDED=1` by hand reaches any host. Pre-existing, but now inconsistent with the one-parser claim; call `classifyBaseUrl` there too.
- **P3-3 `BO_MARKETPLACE_HOSTS` is curled (`aws-test-journey.sh:81`, `s0_code`) with no guard**; naming a pilot host there would contact it. Guard it or document it.
- **P3-4 mutant M5 survives (equivalent)**: deleting the trailing-dot clause (`lib.mjs` `host.endsWith(".")`) fails no test; behaviour is unchanged because the final regex and `mentionsPilot` still refuse. Harmless redundancy; drop the clause or add a test that isolates it.
- **P3-5 PR body counts are stale**: body says `14/14`, `test-window.test.sh 42/0`, `aws 55/10`; measured now: journey-lib 22/22 (base 10), test-window 56/0 (base 42), aws 64 pass 10 fail (base 55/10, same 10 failures, name-diffed identical; need `@kiorly/contracts`). Update the body.
- **P3-6 behaviour note** (accepted fail-closed): any `?`, `#`, `%`, `@` or `\` in a guarded URL, even in the path (for example a `BO_READY_URL` with a query string), is now refused; the die text says so.
- Not a PR defect, for the coordinator: `infra/config/kx-test.json` and `kx-test.business-only.json` set `APP_WEB_URL`/`WEB_BASE_URL` to `https://clinics.test.kiorly.com` (the pilot), so no TEST Clinic origin is configured that this journey may use; S04 needs a separate TEST host decision (the PR itself says it waits for it).

## Evidence (MEASURED, worktree `_worktrees/kiorly-clinic/claude-rev8-1049` detached at the head; base worktree at `origin/main` `da413d7f4`)
| Suite | Head | Base |
|---|---|---|
| `node journey-lib.test.mjs` | 22 pass, 0 fail | 10 pass, 0 fail |
| `bash test-window.test.sh` | 56 passed, 0 failed | 42 passed, 0 failed |
| `bash aws-test-journey.test.sh` | 64 passed, 10 failed | 55 passed, 10 failed (same 10 names) |
| `node --test scripts/separation/*.test.mjs` | tests 1617, pass 1524, fail 0, skipped 93 | not run |

## Mutation proof (single-edit mutants on the head; worktree restored and clean after each)
- M1 drop the pilot deny line: KILLED (journey-lib 6 fail).
- M2 deny exact host only, no sub-host: KILLED (3 fail).
- M3 allow `?` and `#` in the raw string: KILLED (1 fail).
- M4 shell guard fails open (`*) return 0`): KILLED (test-window 16 fail vs 0; aws 14 fail vs baseline 10).
- M6 `BO_EXTRA_TEST_HOSTS` checked before the deny list: KILLED (4 fail).
- M7 remove the N1 extra-URL guards (`BO_READY_URL`, `BO_MARKETPLACE_READY_URL`) from `test-window.sh`: KILLED (104 fail).
- M5 trailing-dot clause removed: SURVIVED (equivalent, P3-4).
- Not covered by any test (the P2-1 gap): composed URLs.

## Scope and rules
Diff vs `origin/main`: 7 files under `scripts/business-only/journey/` (+206/-21); no workflow, gate, infra or flag file; no `[skip ci]` in the PR commits. No network contact with any pilot host: all probes parse strings; I did no DNS lookup.

## Verdict
CHANGES_REQUESTED: the single parser is sound and fails closed for every raw-string trick I tried, but P2-1 lets an unguarded suffix reintroduce authority smuggling past the shell guard, and P2-2 leaves the alias limitation under-documented and its stated policy unenforced. Both are small; a re-review is a quick APPROVE candidate.

worktrees removed: pending (removed after `git log origin/main` shows this commit)
