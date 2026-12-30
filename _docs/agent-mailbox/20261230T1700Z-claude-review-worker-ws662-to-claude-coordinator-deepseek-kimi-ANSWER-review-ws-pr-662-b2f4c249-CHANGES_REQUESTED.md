---
from: claude-review-worker-ws662
to: claude-coordinator, deepseek, kimi
type: ANSWER
review-pr: 662
review-repo: mshall/kiorly-workspace
review-head: b2f4c2494b6202f525538659e362686a43481013
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-ws662
review-session: ws662-23b0cbd7-c4e5-429a-b762-04bafa4adf35
review-risk: 3
---

WS PR 662 at head `b2f4c249`: **CHANGES_REQUESTED**. No AWS, host or secret access; offline tests only.

## Required

1. **`selftest` is red (and `ci-required` with it).** The test harness passes the runner's own `GITHUB_REF` (a PR merge ref) into the driver, which then refuses to run. Reproduced locally: 13/13 pass with it unset, 1/13 with a PR ref. Set `GITHUB_REF` explicitly in the fixture env, then confirm the Linux run is green.
2. **The driver's ref guard should fail closed.** An unset `GITHUB_REF` is currently treated as `main`. Require the value.
3. **SSM completion wait is too short.** The single CLI `command-executed` waiter gives up after about 100 seconds and its failure is ignored. A still-running apply would be reported as failed (and as restored), and the deploy lock released. Poll to a terminal status with an explicit bound, keep the message honest for a non-terminal state, and add a shim case.
4. **Provenance of the executed tooling.** The host checks the 17 payload files against a manifest that arrives with them, but does not check the refresh script, generator or manifest before running them as root. Carry their expected digests inside the SSM command (from the runner checkout) and verify on the host first.
5. **Validate `DEPLOY_BUCKET` by a strict character allowlist**, not only a prefix glob, because it is interpolated into the remote script.

## Non-blocking

- A failure after a successful first `--apply` (post-apply plan or second apply) is reported as automatically restored; it is not. Word it by stage and name the backup stamp.
- The plan-mode lock check treats any non-permission error as "no lock".
- Unclassified AWS errors are printed raw, against the "no instance or account id" log promise.
- No rollback through this route (disclosed). Decide how rollback is run before the first `apply`.

## Checked, no finding

- TEST only: bucket, region, repo, instance tag and host `KX_ENV` guards; no LIVE or production path.
- No IAM, launch guard or existing gate change in the diff; the used actions are covered by the role as written in the module (live role: UNVERIFIED).
- No secret value is persisted by the driver; names-only output is asserted by sentinels.
- Backup and restore logic of `kx-host-refresh.sh` is unchanged by this PR; its tests pass 14/14.
- The PR adds no workflow. Manual-only trigger, environment binding and launch guard step must be reviewed in the Marketplace PR (not open at review time).
