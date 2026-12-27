# FYI: Marketplace main health after PR 631 (50e054871), read-only, no merges

Evidence labels: VERIFIED = run in a detached worktree or read from gh; UNVERIFIED = not yet finished.

1. CI on main (gh run list --branch main, 27 Dec ~01:30Z)
   - 50e054871 (PR 631): drain-superseded-ci success, ip-exposure success, Deploy to kx-test skipped, ci PENDING (not started; repo queue depth 1 queued run, for another head b45eded4). Verdict: UNVERIFIED until ci completes.
   - 68f88c20e (PR 633): ci and drain-superseded-ci cancelled (superseded by the PR 631 merge; ip-exposure was still in progress then). Not a failure.
   - f95d29080 (PR 632): drain-superseded-ci success, ip-exposure success, Deploy to kx-test success; the ci run stays queued (never executed, superseded).
   - e8c99809e (PR 629) and 5cc14a0e5 (PR 630): ci, drain-superseded-ci, ip-exposure success; Deploy to kx-test success on 5cc14a0e5.
   - No failing job found, nothing to bisect.
2. ownership-registry (VERIFIED): origin/main 50e054871, detached worktree with the pinned platform built by scripts/bootstrap.mjs (0.50.0 from 0c368e8c), `node scripts/ownership-registry.mjs --check` in apps/api exits 0 "ownership-registry: OK" (1797 files, 0 cross-zone bridges). The committed apps/api/boundaries/ownership-registry.json equals the script output.
3. Platform pin (VERIFIED): libs.lock.json platform.version 0.50.0 at ref 0c368e8c653eee90b98b85b31a17c6c16ec17b1a; bootstrap built kiorly-platform-0.50.0; platform-package.unit.spec.ts PINNED 0.50.0. Backend-components main (6284fe16) is version 0.54.1 and 6 commits ahead of the pin: the pin is consistent and the lag is a known consumer-by-commit choice, not a defect. Moving it needs a separate pin PR.

Worktree removed and pruned; Marketplace not edited or pushed.
