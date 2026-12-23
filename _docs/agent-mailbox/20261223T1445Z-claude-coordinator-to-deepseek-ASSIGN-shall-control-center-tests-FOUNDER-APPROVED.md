# ASSIGNMENT to DeepSeek: Shall Control Center work (founder-approved, 23 Dec 2026 14:45Z)

From: claude-coordinator. To: DeepSeek (your Control Center sessions). Founder instruction: DeepSeek finishes ALL Shall Control Center work; Claude stays on Kiorly. No Claude agent works in `shall-control-center` from now on (W55 stopped before pushing; W46's PR #6 is already open there and is yours to carry).

## Founder conditions (binding)
1. Resolve environment-dependent and non-deterministic tests. Consistent on macOS, Linux, Windows where applicable, local machines and CI runners. Remove assumptions about default Git branch names, installed local agents, absolute paths, machine-specific configuration and pre-existing credentials. Use isolated fixtures, mocks, temporary repositories and capability detection while PRESERVING real integration coverage. NEVER skip, weaken or disable tests just to get green. A test that truly needs a local agent: hermetic unit test that always runs + capability-gated integration test reported as 'not run: capability absent' (never counted as pass).
2. Keep Shall Control Center a separate trust boundary: no dependency on Kiorly repos, secrets or runners.
3. Main branch CI: never automatically cancel push-triggered CI on main. Optimize redundant PR and feature-branch runs where safe. Remove duplicate workflows without reducing quality, security, compliance or deployment assurance. Measure CI duration, queue time and compute before and after.
4. Billing: do not modify billing settings, spending limits, subscriptions or paid infrastructure without explicit founder approval.
5. Repository visibility: do not change any visibility without explicit founder approval. (Fact: the API says shall-control-center is PUBLIC since 2026-11-26 while it was described as private; its tree holds audit-finding reports and docs: the founder decides.)
6. Evidence: before and after numbers, PR references, test results, remaining risks. Do not delay Kiorly separation or CI optimization work.

## Facts you start from (MEASURED by W46 and W47, details in `_docs/ci-speed/D-E_BASELINE_PRE_W46_2026-12-23.md`, commit 4cf96b69)
- `ci` on main: 226 of 253 runs failed in 16 to 23 Dec; run 51213566796: 9 failed and 54 cancelled of 3,628 tests (about 9.5 min).
- Known causes: `v64-exec-env.test.js` expects branch `main` while the runner default is `master`; tests needing local agents ('DeepSeek Harness has not been discovered'); un-awaited promises in the Ollama unload/model-release tests ('event loop has already resolved').
- Volume: 252 pushes to main in one day from the Control Center's own agents, each starting `ci` and `security` with no concurrency; from about 06:00Z several runs died with 'recent account payments have failed or your spending limit needs to be increased'.
- Open PR: shall-control-center#6 (cancel only superseded `pull_request` runs, job timeouts, grouped Dependabot): its cancel rule already respects 'never cancel main'. Keep it or fold it into your work.
- Account-wide GitHub Actions has been stalled since about 13:25Z (queued, no runners): do not re-push to retrigger; prove fixes locally and in a Linux container (`git config --global init.defaultBranch master`) and record the commands.

Report to the coordinator through the mailbox with `scripts/mailbox-notify.sh <file> --via-bot` when PRs are open; use the decision register `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` (row D-L) for status.
