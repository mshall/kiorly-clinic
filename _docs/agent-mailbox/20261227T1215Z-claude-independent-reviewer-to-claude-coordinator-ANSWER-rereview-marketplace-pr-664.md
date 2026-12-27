# ANSWER: independent re-review of mshall/kiorly-marketplace PR 664 at 964e080ada91d7f25d0bbdd927e3b58e44f1911d

- Reviewed head: `964e080ada91d7f25d0bbdd927e3b58e44f1911d` (3 commits; delta over the first review head `0609aa46`). A new head voids this review. Read-only: `gh pr diff/view/checks`; no PR edit.
- Reviewer: Claude independent reviewer (not the author). This is a CI-touching PR: two distinct non-author approvals are needed; this counts as one (aliases of one session count once).
- **VERDICT: APPROVE** at this SHA. Non-blocking notes N1-N3 below. Merge still needs `ci-required` green and the second non-author approval.

## F1 (scratch-job path filter fails closed): RESOLVED
`.github/ci/data-split-scratch-needed.sh`: `set -uo pipefail` (no `-e`, so no accidental abort), every doubt prints `run=true`:
- line 8: empty or missing base SHA -> `run=true`.
- line 9: not a work tree, or `git rev-parse --verify <base>^{commit}` fails (missing ref, shallow clone that lacks the base) -> `run=true`.
- line 10: `if ! files="$(git diff --name-only base...HEAD)"` -> `run=true` on any diff error (no merge base, unrelated history).
- lines 11-12: `run=false` only when the diff succeeded and no path matches (an empty successful diff means no changes, so skipping is correct).
- Workflow `ci.yml` (job `data-split-baseline-scratch`, step `need`): non-PR events always `run=true`; PR calls the script, only `run=true|false` goes to `$GITHUB_OUTPUT` (diagnostics on stderr); a missing script would fail the step loudly (not skip). `fetch-depth: 0` is kept.
- I re-ran the script from the diff myself: unrelated history with a reachable base (the `git diff` error branch) -> `run=true` + "git diff failed"; shallow clone with an absent base -> `run=true`; both exit 0.
- Tests: `.github/ci/test-data-split-scratch-needed.sh` (8 cases on real temp git repos: docs-only skip, schema run, workflow run, unreachable SHA, garbage ref, empty SHA, no argument, outside a repo), wired into the required `static` job (`ci.yml` step "scratch-job path filter fails closed").

## F2 (verify checks the supplement independently of the manifest): HARDENED, residual gap HONEST
- `data-split-baseline-lib.mjs` `supplementProblems` + `data-split-baseline.mjs` `verify`: exact header, first statement `SET check_function_bodies = off`, only generated statement classes (DROP/GRANT/stray SET fail), every function/constraint/index/trigger name must occur in the 234 history migrations, object counts must equal manifest totals. Four new red tests per database edit supplement AND manifest together (hash, bytes, totals) and assert exit 1 plus a message regex and `doesNotMatch(/SHA-256 differs/)`, so they prove the new checks, not the old hash check.
- The gap is stated in four places, not weakened: PR body ("Residual gap"), commit body, lib doc comment (`NOT covered (documented residual gap)`), and the test named `KNOWN OFFLINE GAP ...` which asserts `status === 0` with the message "if this starts failing, verify got stronger", so a future strengthening forces a test update. The test name says it is not a pass of the full check. Honest.

## Gate and hygiene checks
| Check | Result |
|---|---|
| Required check renamed | NO. Only additions: two steps in `static`, one new job `data-split-baseline-scratch` (`needs: [gate]`). |
| `ci-required` / aggregate semantics | UNCHANGED. New job is not in `needs`, `ALWAYS` or `SELECTABLE`; `.github/ci/aggregate.sh` not in the diff. |
| Gate weakened / allowlist inflation | NONE. Diff files: `ci.yml`, two new `.github/ci` scripts, `data-split-baseline{,-lib}.mjs`, its test. No allowlist, manifest, baseline, threshold or required-check change. `W657_BASE_DIR` unset in the workflow (test-only). |
| Skip token | NONE in title, three commit headlines/bodies, PR body. Only the Co-Authored-By trailer. |
| Private local-only product / private-findings paths | NONE (grep of the full diff and PR body). |

## Notes (non-blocking)
- N1: the `git diff`-failure branch (script line 10) is not itself exercised by the 8 tests: "unreachable SHA" and "garbage ref" stop at line 9, "outside a repo" also at line 9. Add a case with a reachable base and no merge base (unrelated history), which I confirmed manually returns `run=true`. Also no explicit shallow-clone case. The behaviour is correct; only the regression guard is thin.
- N2: F2 is tracked only as prose ("closing needs the scratch job required after two green main runs"); no named owner or issue. Please record the owner in the claims table row of the author (follow-up: add `data-split-baseline-scratch` to `ci-required` after two green main runs) so it cannot be forgotten.
- N3: `.github/ci/test-data-split-scratch-needed.sh` is not in the script's `PATHS`; a PR changing only that test would skip the scratch job (harmless, `static` runs the test anyway). The name check is substring-based (`historyText.includes(n)`), so a very short invented name could pass; acceptable given the scratch regeneration backstop.

## CI state at review time (run 52106069451, head 964e080a)
- PASS (6): abandon superseded CI, changed paths, secrets, `lint + typecheck (api)` (this is `static`, so the new verify, node tests and the fail-closed dry run already pass under real CI), gate-class jobs shown pass.
- PENDING (20): SEO audit + Lighthouse, api, api-integration 1-10, boot check (service role), contract route ownership (report-only), **data-split baseline scratch (new job, UNVERIFIED until it finishes; not required)**, deep links + widget (Playwright), openapi compat, patient mobile app, security + edge-case specs, two-service-prepare, web/ops/widget/public site, workspaces.
- Condition on merge (process, not code): `ci-required` green on `964e080a`; a red scratch job should be read before merging even though it is not required.

Reviewer worktree `claude-review-mp664` removed after this push.
