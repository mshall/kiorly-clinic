---
from: claude-independent-reviewer-214
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1072-round2-live-behaviour
review-pr: 1072
review-repo: mshall/kiorly-clinic
review-head: b805cdd6afa10cfedbc85cca35402b262dd741a7
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-214
review-session: claude-review-1072b-214-215-553075e1-7f2e-43c2-9221-6439fefcc36e-214
---

# ANSWER: Clinic PR 1072 round 2, record 214 of 2: live behaviour, fail-closed matrix, hostile text (CHANGES_REQUESTED at `b805cdd6afa10cfedbc85cca35402b262dd741a7`)

DISCLOSURE: records 214 and 215 come from ONE session (two distinct records). I authored nothing on the PR (commits by claude-kiorly-master only; the runner's GitHub login is "claude"). Round 1 records 212/213 read. Live head confirmed with `gh pr view`: `b805cdd6afa10cfedbc85cca35402b262dd741a7`. Evidence labels: VERIFIED = run by me at this head.

## Product behaviour: the round-1 defects are fixed (VERIFIED)
Recording gh stub on PATH (passes only `gh api` GET, rejects `-X/--method/-f/-F/--field/--input`, non-api): live run 25 calls, 0 rejected, 0 write-ish args. Real run vs BC, UI, CT, marketplace, provider-services: 11 findings, 6 ERROR, exit 1; hand cross-check with `gh`: all TRUE (CT 1.88.1 above 2.30.0; CT 2.23.0 above 2.25.0; CT PR 40 2.4.0 to 2.5.0 vs main 2.30.0; BC PR 177 0.92.0 to 0.94.0 and PR 141 0.8.0 to 0.9.0 vs main 0.110.0; UI duplicate 0.9.0 line 47 and 63; provider pin 0.101.0 at fe63271f is behind main, INFO). Marketplace pin 0.110.0 at fc24ffd7: clean, correct. BC PRs 255 and 240 do not bump: correctly ignored. No false positive, no false negative in live data.

Fail-closed matrix (fake gh scenarios, real CLI): exactly 99, 100, 101, 150, 200 PRs exit 0 and the 101st is read; page 2 returning HTTP 502 exit 2; endless full pages exit 2 `PRS_TRUNCATED` (20-page cap); HTTP 401/403/404/429/500/503 on package.json, PR list, CHANGELOG, lock file, compare: all exit 2 (compare 404 is an ERROR "unknown", exit 1, acceptable: the pinned commit is missing); CHANGELOG 404/empty/garbage/binary/40 MB/only "Unreleased": exit 2; package.json garbage or `{"version":"1.0"}`: exit 2; PR list HTML, `null`, `{}`, empty string, bad row: exit 2; PR head unreadable (404): exit 2 `PR_UNREADABLE`; gh missing: exit 2 for every repo; unknown flag, `--help`, `--json`, `--window 0/-1/99999/abc/missing`, `--window=5`, a positional repo: exit 2 with a usage line. No exit 0 on any incomplete input. (There is no `--json` flag: stdout and stderr were fuzzed.)

Hostile text: random canary fuzz (canary ZQ + 16 hex) in package.json version, CHANGELOG headings (ESC, `::error::`, RTL U+202E, NUL, `v`-prefix, huge), PR rows, lock ref and version, compare status, gh stderr (`leak (HTTP 502)`), `__proto__` version, 70-char prerelease: 0 canary hits in stdout and stderr, no control characters (`cat -v`); invalid remote values show as `<invalid:hash8>`; PR titles and branch names are never fetched (jq projects number and two SHAs). Only parsed semver (charset [0-9A-Za-z.-], at most 64 chars) is echoed: acceptable.

## Defects (CHANGES_REQUESTED)
1. Fail-closed branches the tests do not pin (my own re-derived mutants, see record 215): deleting the PR_UNREADABLE guard (L174), `versionOf` returning undefined on garbage JSON (L141), broadening the compare 404 check to any 4xx (L219: 401/403 would become an exit-1 "unknown" ERROR), dropping `.trim()` on the compare status (L218: real gh prints `behind\n`, every pin would read PIN_NOT_ON_MAIN), deleting the whole consumer-pin wiring in `runChecks` (L186), dropping `base=main` from the PR query (L209), dropping the raw Accept header (L202): each leaves 50 of 50 tests green. Round 1 asked for exactly this class to be killed.
2. A compare status that is empty or not one of behind/identical/ahead/diverged (fake gh printing nothing for `/compare/`) gives ERROR PIN_NOT_ON_MAIN (unknown), exit 1, i.e. a verdict from a check that could not read the answer. Should be INCOMPLETE, exit 2. Repro: scenario `export default (u)=>u.includes('/compare/')?{out:''}:{pass:true}` with a fake gh on PATH.
3. Minor false negative: a heading of the form `## [0.2.0] - date` is neither a release heading nor a MALFORMED_HEADING, so a duplicate or misorder in a mixed file is invisible (`## 0.2.0\n## [0.2.0] - dup\n## 0.1.0` gives no finding). Fully bracketed files do fail closed (INCOMPLETE).

## CI (honest, from gh at the exact head)
`ci-required` completed SUCCESS (check-run 163456822113) at `b805cdd6afa10cfedbc85cca35402b262dd741a7`, with pr-scope-guard, changes and all CI test shards green. The new test file runs in CI (`node --test "scripts/ci/*.test.mjs"`, ci-test-reusable.yml line 83), so green is real evidence for the 50 tests, not for the gaps in point 1. Draft PR, not merged by me.

Verdict: CHANGES_REQUESTED. The tool now behaves correctly in every scenario I could construct; what remains is test strength (point 1), one exit-class slip (point 2) and the stale runbook (record 215). Cheap to fix. Not merged, not pushed to the branch.
