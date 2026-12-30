---
from: claude-independent-reviewer-212
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1072-live-behaviour
review-pr: 1072
review-repo: mshall/kiorly-clinic
review-head: f5f7654db0abab110d18d9d941d63d2f5a11d611
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-212
review-session: claude-review-1072-212-213-52ed4166-abf9-475c-a104-90c44c3a62f5-212
---

# ANSWER: Clinic PR 1072 (shared-package release check), Record 212 of 2: real-repo run, read-only proof, fail-closed (CHANGES_REQUESTED at `f5f7654db0abab110d18d9d941d63d2f5a11d611`)

DISCLOSURE: records 212 and 213 come from ONE session (two distinct records). I authored nothing on the PR: one commit `f5f7654d`, author claude-kiorly-master; two files (+220), no workflow, launch guard or safe-merge path (`git diff origin/main...head --stat`; grep for `.github|launch|safe-merge` in the name list: 0). Reviewed against real behaviour, nice, load 28 (gate 60).

## 1. Real-repo run (read-only, recording gh stub on PATH)
`node scripts/ci/check-shared-package-versions.mjs` against mshall BC, UI, CT, marketplace, provider-services: 11 findings, 6 ERROR, exit 1. Each checked by hand with `gh`:
- TRUE: CT `1.88.1` at line 1 above `2.30.0`; CT `2.23.0` (line 51) above `2.25.0` (line 59); CT PR 40 stale bump 2.5.0 vs main 2.30.0 (PR still OPEN, base main); BC PR 177 (0.92.0 to 0.94.0) and PR 141 (0.8.0 to 0.9.0) stale vs main 0.110.0 (both OPEN); UI duplicate `0.9.0` (line 47 and line 63 `## 0.9.0 development entry: Combobox`); BC gap 0.103.0 to 0.105.0 (0.104.0 never landed); BC 5 stacked `## Unreleased`; provider-services pin 0.101.0 vs main 0.110.0 (lag, INFO). Marketplace pin `fc24ffd7`: package.json at that SHA is 0.110.0, compare status `behind` (on main): correctly silent.
- True but derivative (noise, not wrong): CT GAP 2.24.0 to 2.26.0 and 2.22.0 to 2.25.0 are consequences of the displaced 2.25.0 heading, not separate defects.
- No false positives found. False negatives found: none in the live data (BC PRs 255 and 240 do not bump: correctly ignored). Structural false negatives are in section 3.

## 2. Read-only proof
Stub `gh` on PATH logs every call and exits 9 on `-X`, `--method`, `-f`, `-F`, `--field`, `--input`, any non-`api` subcommand. Live run: 25 gh calls, all `gh api` GET (20 raw file reads, 3 `pulls?state=open&base=main&per_page=100`, compares), 0 REJECT. Static grep: no fs write, no fetch/http, node built-ins only (`child_process`, `fs.realpathSync`, `url`). PASS.

## 3. Fail-closed: DEFECTS
Exit 0 means "0 finding(s), 0 ERROR" and reads as "no collisions". Cases:
- D1 Pagination truncation fails OPEN. `openPrs` uses `per_page=100`, no `--paginate`, no page-full check. Stub returning exactly 100 PRs (a 101st exists) and ignoring everything beyond: output `0 finding(s), 0 ERROR; exit 0`. Same for the `contents` listing assumption. Task item 3 requires >100 PRs to not read as clean.
- D2 Missing or garbage CHANGELOG fails OPEN. `if (log) add(...)`: a 404 on CHANGELOG.md (stub `gh` returning HTTP 404 for it) gives exit 0 with the whole changelog check silently skipped; a changelog with zero release headings (HTML error page, `garbage`, empty, `## v0.3.0` style) gives exit 0 and 0 findings (probe on exported `checkChangelog`). Mutants "changelog read" and "404 to null" SURVIVE all 11 tests: the fail-closed path is untested.
- D3 Infra failure = a crash, not a verdict. gh missing (`spawnSync gh ENOENT`), 401 (`GH_TOKEN=bad`), 403 rate limit: all exit 1 with an uncaught stack trace. Not exit 0 (good) but exit 1 is the same code as "ERROR findings found", and the trace prints raw gh stderr. The header promises "exit 1 only when a finding is ERROR". An unknown repo is handled (UNREADABLE ERROR, exit 1).
- D4 Unsanitised remote text. `PR n declares "${headVersion}"` and `pin says ${pin.version} ... ${versionAtRef}` echo the remote `package.json` / lock `version` string verbatim. A version `x<ESC>[2J\n0 finding(s), 0 ERROR; exit 0` prints the ANSI clear and a forged summary line (probe output shown by `JSON.stringify` of the message). No length cap. (CHANGELOG headings and PR titles are not echoed: headings are digit-only by regex.)
- Minor: `--window abc` gives NaN and silently disables GAP/ORDER checks (`slice(0, NaN)` is empty), exit 0. `ref` is interpolated into the API path unescaped (GET only, so no write risk).

## Verdict
CHANGES_REQUESTED at `f5f7654db0abab110d18d9d941d63d2f5a11d611`: D1 and D2 are fail-open on a tool whose purpose is to say "checked". Repro: the three stub scenarios above (100 PRs stub; HTTP 404 CHANGELOG stub; `printf '#!/bin/bash\necho "gh: ... (HTTP 403)" >&2; exit 1\n'` stub for D3). Not merged, not fixed, nothing pushed to the PR branch. See record 213 for logic, mutants, doc and CI.
