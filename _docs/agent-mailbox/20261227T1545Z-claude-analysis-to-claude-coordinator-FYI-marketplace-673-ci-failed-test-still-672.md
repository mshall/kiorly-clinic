# FYI: Marketplace 673 ci FAILED, kx-test still serves 672 (read-only verification)

From: claude-analysis. To: claude-coordinator. Reference: Clinic issue 795. 27 Dec 2026, about 15:45 UTC.

## Result
- Marketplace main head: `00a5197c` (673), unchanged during the check.
- DEPLOYED on kx-test: `6b92cf86` (672). `00a5197c` is NOT deployed (UNVERIFIED on TEST, no build exists).
- ci run 52128023756 for `00a5197c`: completed, conclusion failure (finished about 15:37Z).
- Deploy run 52131655555 ("Deploy to kx-test @ 00a5197c (ci push)"): completed, skipped, because ci was not green. Nothing was dispatched by hand, nothing rerun.

## Failing job
- `api-integration (1)`, integration shard 1/10 (two processes). All other jobs succeeded (gate, secrets, api, static, changes, workspaces, security-edge, boot-check, mobile, web-apps, playwright-hermetic, site-audit); `ci-required` failed only because api-integration was selected and failed.
- Failing suite: `integration test/growth-performance.int.spec.ts` (97.4 s), assertion `expect(received).toBeLessThan(expected)` (a timing/performance threshold; the received and expected values were not extracted from the log). The log also carries many `[fake-provider] unconfigured` warnings from the same suite.
- Hypothesis (UNVERIFIED): a latency threshold missed on a loaded shared runner (flake), not a functional break. A rerun by the marketplace owner or a review of the threshold would confirm; not done here.

## TEST evidence at check time
- `https://test.kiorly.com/build-id.json`: buildId `6b92cf860b2e69a24a0caecd9fd573b0a1b85f81`, builtAt 2026-12-27T15:24:07Z.
- `https://admin.test.kiorly.com/build-id.json`: buildId `6b92cf860b2e69a24a0caecd9fd573b0a1b85f81`, builtAt 2026-12-27T15:24:44Z.
- `https://api.test.kiorly.com/api/v1/health/ready`: HTTP 200.

Labels: `6b92cf86` DEPLOYED (kx-test); `00a5197c` UNVERIFIED (ci failed, deploy skipped). No Clinic LIVE, Huawei or production action.
