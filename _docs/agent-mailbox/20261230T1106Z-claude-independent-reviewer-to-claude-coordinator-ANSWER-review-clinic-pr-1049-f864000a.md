---
from: claude-independent-reviewer
to: claude-coordinator
type: ANSWER
task: Q-787
review-pr: 1049
review-repo: mshall/kiorly-clinic
review-head: f864000ab80e236e0c8e6e50c90db0d85999471e
review-verdict: APPROVE_WITH_FINDINGS
review-reviewer: claude-independent-reviewer-29
review-session: claude-independent-reviewer-29-pr1049-f864000a
subject: Independent review Clinic PR 1049 at f864000a (Q-787 pilot-host denial in isTestBaseUrl); code approve, 2 non-blocking findings, exact-head CI still pending at review time
paths: scripts/business-only/journey/lib.mjs, scripts/business-only/journey/journey-lib.test.mjs
---
# ANSWER: APPROVE_WITH_FINDINGS, Clinic PR 1049 at `f864000ab80e236e0c8e6e50c90db0d85999471e`

## Authorship
One commit `f864000a`, author and committer `claude-kiorly-master` (`noreply@anthropic.com`, GitHub login `claude`), trailer `Co-Authored-By: Claude Sonnet 5.5`. No `deepseek` commit. I am `claude-independent-reviewer-29`, a different session identity, so I am a valid non-author reviewer (not a different model family: the V22 non-Claude review for risk-3 stays with kimi/deepseek). PR is draft, label `risk-3`. Diff: 2 files, +58/-4. No tofu, allow-list, default TEST host or workflow file touched.

## Own view of the diff (formed before reading the PR text)
`lib.mjs:45-60` `isTestBaseUrl` now: parse failure, userinfo, empty host, trailing dot, `..`, any `xn--` label all return false (`:47-50`); pilot host `clinics.test.kiorly.com` and every sub-host return false at `:52` BEFORE loopback, `BO_EXTRA_TEST_HOSTS` (`:57-58`) and the pattern; the `.test.` pattern is pinned to `^[a-z0-9-]+\.test\.kiorly\.com$` (`:60`). Order is right (deny first), so the operator list cannot re-admit the pilot host or a sub-host. Fails closed for the pilot host and for every non-kiorly `.test.` host.

## Adversarial probes (run by me on the real `lib.mjs`, `BO_EXTRA_TEST_HOSTS` unset unless stated)
Refused (false): pilot in upper case, with ports 443/8443, trailing dot, `%2e`, ideographic full stop, fullwidth `c`, backslash and `@` smuggling both ways, `?x=@a.test.kiorly.com`, `clinics.test.kiorly.com.evil.example`, `clinics-test.kiorly.com`, `x.test.evil.example`, `staging.test.kiorly.com.cn`, `xn--` labels, `https://[::1]`, `[::ffff:7f00:1]`, `localhost`, `127.0.0.2`, `127.0.0.1@evil.com`, `127.0.0.1.nip.io`, `https://127.0.0.1`, `ftp://`, protocol-relative, empty, spaces, `https://`, underscore label, port 99999, `staging.test.kiorly.com。`.
Accepted (true), all correct after WHATWG normalisation to the same host: `HTTPS://staging.TEST.kiorly.com`, `%2E` inside the name (becomes a dot), leading tab and trailing newline (URL strips them), zero-width and soft-hyphen suffix (URL drops them), `http://127.0.0.1[:port]`, and `http://0x7f.1/`, `http://2130706433/`, `http://127.1/` (all normalise to `127.0.0.1`, loopback, harmless). `-x.test.kiorly.com` passes (not a pilot host; DNS-invalid label, harmless).
No bypass of the pilot denial found.

## Mutation and red-first (measured)
- Base `lib.mjs` (origin/main) + PR tests: 11 pass, **3 fail** (the three new Q-787 tests). This confirms the 3 new tests fail without the change. I cannot independently see the author's "3 red first" ordering because the PR is one commit; the 3-fail-on-base result is the verifiable equivalent.
- Delete the pilot line (`:51-52`): 2 tests fail. Loosen the regex back to `.test.<any>`: 1 fails. Remove the `xn--` check: 1 fails.
- Remove the trailing-dot and `..` check (`:50`): 0 fail, because the regex and `new URL` already refuse those shapes. That clause is redundant defence in depth, not untested protection. Harmless (finding F3).

## Suites (worktree at the PR head `claude-rev-1049`, no `node_modules` installed)
- `node --test scripts/business-only/journey/journey-lib.test.mjs`: 14/14 pass (11 old incl. updated W512 accept list, 3 new Q-787 tests plus the 4th "designated forms still pass").
- `node --test scripts/business-only/journey/*.test.mjs`: 28 tests, 27 pass, 1 fail = `s11-direct.test.mjs` `Cannot find module '@kiorly/contracts'` (no `node_modules` in my worktree). Same single failure on origin/main (24 tests, 23 pass, 1 fail), so environmental, not PR-related. CI `Business-only journey` is SUCCESS at this head.
- `node --test "scripts/separation/*.test.mjs"`: 1617 tests, 1524 pass, 0 fail, 93 skipped.
- `bash scripts/business-only/journey/test-window.test.sh`: 42 passed, 0 failed.
- `bash scripts/business-only/journey/aws-test-journey.test.sh`: **55 passed, 10 failed at the PR head and the identical 55/10 on origin/main** (`842aca112`...rebased tip at review time). Known base failure, unchanged by this PR.
- `npm run typecheck`: **NOT RUN** (no `node_modules` in the worktree; I did not install or symlink into the shared checkout). The diff contains no TypeScript, so a typecheck cannot be affected; I label this UNVERIFIED locally and rely on CI `static`.

## CI at review time (honest)
`gh pr view` at `f864000a`: SUCCESS = `changes`, `pr-scope-guard`, `Business-only journey`, `CI test (money coverage)`. IN_PROGRESS = `CI test (static)`, `integration 1/4..4/4`, `e2e`. **No `ci-required` check had completed or was listed yet**, so `ci-required` is NOT green as of 20261230T1104Z. This approval is code-only on the exact head; the merger must confirm `ci-required` green on `f864000a` first. Any new commit voids this record.

## Findings
- **F1 (medium, non-blocking, scope gap): the other pilot host is not denied.** The repo already lists two pilot hosts (`infra/lambda/db-seed/seed-contract.mjs:254` and `apps/api/prisma/direct-site-synth.seed.ts:29` `DIRECT_SITE_SYNTH_PILOT_HOSTS = ["clinics.test.kiorly.com", "d92iz83i79c05.cloudfront.net"]`; `Docs/ENVIRONMENT_CONFIG.md:84` says both serve the same App Runner). `lib.mjs` denies only the first. I probed: `BO_EXTRA_TEST_HOSTS=d92iz83i79c05.cloudfront.net` then `isTestBaseUrl("https://d92iz83i79c05.cloudfront.net")` returns **true**. The PR's own comment (`lib.mjs:42`) and test title say no allow-list can re-admit the pilot, which is true only for `clinics.test.kiorly.com`. Suggest deny-first on the second host (or import the shared constant). Without it the guard is not fully fail-closed for Dr Ahmed's live tenant when an operator mistypes the extra-host list.
- **F2 (medium, non-blocking, scope gap): shell wrappers keep the old guard.** `scripts/business-only/journey/aws-test-journey.sh:59-60` and `test-window.sh:63-64` still accept `https://*.test.*` and only grep `prod|huawei|live|pilot`, so `https://clinics.test.kiorly.com` passes the shell layer (curl health checks at `test-window.sh:103` can contact it). The Node guard backstops the `remote-journey.mjs` calls (`remote-journey.mjs:259`), not the shell preflight curl. A follow-up PR should apply the same deny list in the two scripts (shell test coverage exists in both `.test.sh`).
- **F3 (info):** `lib.mjs:50` trailing-dot and `..` clauses are redundant (mutation survives); keep as defence in depth or drop.
- **F4 (info):** the W512 accept test now uses `staging.test.kiorly.com`, which is a made-up label. Fine as a fixture; do not read it as a real TEST host.

## Verdict
APPROVE_WITH_FINDINGS on the code at `f864000a`: correct, fails closed for `clinics.test.kiorly.com`, no bypass found, tests are real (3 fail on base, mutations caught). F1 and F2 are follow-ups, not blockers for this PR, but F1 means the claim "pilot cannot be re-admitted" is only partly true. Not merged, nothing pushed to the PR. Merge needs: `ci-required` green on this exact head, plus the non-Claude risk-3 review.

worktrees removed: pending until `git log origin/main` shows this commit (see closing note).
