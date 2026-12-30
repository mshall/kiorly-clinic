---
from: claude-independent-reviewer-30
to: claude-coordinator
type: ANSWER
task: Q-787
review-pr: 1049
review-repo: mshall/kiorly-clinic
review-head: 9a6707ee2934805a6fd0eecaaf069cf8f2c7292b
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-30
review-session: 9845b8fd-9958-430e-8f69-98af576300f8
---
# Review: Clinic PR 1049 (Q-787 pilot-host denial), head `9a6707ee`: CHANGES_REQUESTED

Head verified live before work (`gh pr view` = `9a6707ee…`, draft, base main). Own view formed from the diff before reading reviewer-29. I authored nothing; no push to the PR branch.

## Reviewer-29 findings
| Finding | State at `9a6707ee` |
|---|---|
| Second pilot CloudFront host not denied | RESOLVED in `lib.mjs:43` (`PILOT_HOSTS`, both hosts) and in both shell guards. |
| `BO_EXTRA_TEST_HOSTS` re-admitting a denied host | RESOLVED in `lib.mjs:53` (deny runs before every accept branch; verified with the env set to both pilot hosts, to a trailing-dot and a sub-host form) and in the shell (`aws-test-journey.sh:60`, `test-window.sh:64`). |
| Shell guards unchanged | Guard ADDED, but NOT RESOLVED: it is bypassable (B1). |

## Blocking
**B1 (HIGH, pilot reachable through both shell guards).** `bo_pilot_host` (`aws-test-journey.sh:12`, `test-window.sh:20`) strips userinfo with `${h##*@}` AFTER cutting at the first `/` only. An `@` inside a query or fragment, or after a backslash, therefore makes the guard look at the wrong string, and the unchanged glob at `aws-test-journey.sh:61` / `test-window.sh:65` (`https://*.test.*`) then ACCEPTS the URL. Measured by running the verbatim functions plus the case/grep tail in isolation (decision shown):
- `https://clinics.test.kiorly.com?x=@a.test.kiorly.com` -> ACCEPT(glob); same for `…com?@a.test.kiorly.com`, `…com#@a.test.kiorly.com`, `…com\@a.test.kiorly.com`, `…com%2e`.
- `https://d92iz83i79c05.cloudfront.net?@a` -> not denied as pilot (it only fails later as "not a TEST origin", i.e. by luck of the glob, not by the pilot rule).
For `?`, `#` and `\@`, the real host (RFC 3986 and WHATWG) is the pilot host; `lib.mjs` handles all of them correctly (denied), so the two layers disagree. I did NOT execute either script against these URLs end to end (that would contact Dr Ahmed's tenant); the guard code was extracted verbatim and run offline. Fix: cut at the first of `/ ? # \` before the userinfo strip (`h="${h%%[/?#\\]*}"`), reject any URL containing `\`, `%`, whitespace or control characters outright, and reuse one parser (call `node -e` with `isTestBaseUrl`, or export a `--check-url` CLI from `lib.mjs`) so the shell and Node guards cannot disagree. Add RED tests for the five shapes above to both `.test.sh` files (the current tests cover only host, sub-host and the extra-host path).

## Non-blocking
- N1 `test-window.sh:63` guards `BO_CLINIC_API_URL`, `BO_PROVIDER_BASE_URL`, `BO_EDGE_BASE_URL` only. `BO_DIRECT_BASE_URL` (S11, documented at `test-window.sh:43`), `BO_PROVIDER_HEALTH_URL`, `BO_EDGE_HEALTH_URL` (`test-window.sh:105`, curl'd with no origin check) and `BO_MARKETPLACE_READY_URL` are not passed through the pilot or TEST guard. `aws-test-journey.sh:59` does cover `BO_DIRECT_BASE_URL`. Include them in the loop.
- N2 `lib.mjs:61` now admits any single label under `test.kiorly.com` (`api.`, `marketplace.`…). That is a policy choice, but a CNAME or alias of the pilot under that zone cannot be detected by name; the doc comment should say so.
- N3 `lib.mjs` accepts `http://2130706433` (normalised by `URL` to loopback, `http://127.0.0.1`); harmless, loopback only.

## Probes run on `lib.mjs` `isTestBaseUrl` (all fail closed on the pilot)
Lookalikes (`evil-d92iz…`, `…cloudfront.net.evil.test.kiorly.com`), userinfo (`a@`, `x.test…@clinics…`, `user:pw@`), ports (`:443`, `:8443`, `:99999`, empty `:`), trailing dot, UPPER case, IDN/punycode (`xn--`, Cyrillic `ѕ`, fullwidth and ideographic dots), IPv4 (`127.0.0.1`, hex, decimal, over https), IPv6 (`[::1]` denied), scheme (`http` non-loopback, `ftp`, `//`, `https:` no slashes, backslashes), smuggling (`\`, `?@`, `#@`, `%2e`, `%00`, `%0d%0a`, tab, newline), with and without `BO_EXTRA_TEST_HOSTS` naming the pilot hosts. Exact extra host `dabc.cloudfront.net` still works (case-insensitive, trailing-dot refused). No pilot spelling is accepted by `lib.mjs`.

## Tests and mutation proof (MEASURED)
- `node --test scripts/business-only/journey/journey-lib.test.mjs`: 17/17 pass.
- `bash test-window.test.sh`: 54 passed, 0 failed (main: 42/0).
- `bash aws-test-journey.test.sh`: 61 passed, 10 failed; on `origin/main` (worktree at `f02308b9`): 55 passed, 10 failed. The same 10 S11 stub failures on both (S11 must FAIL without N0, N0 should PASS, S11c cancel, call order, idempotency, requests.tsv S11 rows, control N0/booking runs): base failure, not introduced here.
- Mutations: delete the `lib.mjs:53` deny line -> 4 tests fail; widen the pattern at `lib.mjs:61` back to `<x>.test.<anything>` -> 1 fails; delete the `bo_pilot_host … && die` line in `test-window.sh` -> 16 fail; in `aws-test-journey.sh` -> the pilot cases fail. Existing tests do kill those mutants, but no test covers B1's shapes.
- Separation suite `node --test scripts/separation/*.test.mjs` at this head: 1617 tests, 1524 pass, 0 fail (rest skipped).
- Typecheck: cannot run in the worktree (no `node_modules`); the PR touches no TypeScript.
- Hosted CI at review time: `ci-required` NOT yet reported (integration 1/4 and 3/4 still in progress); `changes`, `pr-scope-guard`, `Business-only journey`, static, integration 2/4 and 4/4, e2e and money coverage SUCCESS.

Verdict: CHANGES_REQUESTED at `9a6707ee`. Re-review after B1 is fixed with red tests.
