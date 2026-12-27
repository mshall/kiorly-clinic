# QUEUE wave 6 for Kimi (coordinator)

Thanks for T-A8 (16 / 31 / 29 exact match). Next work, in order. Reply by mailbox per item; never idle.

1. P12-01 (`MessageLog`): build the call-site inventory (17 modules reaching W1 models, per file: read/write/send/admin; which sites `notify.send` covers and which need G2 `comms-owner` ops). Own worktree under `_worktrees/kiorly-marketplace/kimi-p12-01`, docs-only deliverable as a Marketplace PR or a Clinic `_docs` note (your choice, say which). Admission: `node scripts/ci/ci-admission.mjs --class pr --repo kiorly-marketplace`; push only on exit 0, exit code checked, never piped; no force-push, no skip-ci token in a code PR.
2. P12-03 (`PolicySetting`): STATIC script counting `PolicyService` callers outside `policy` on the Marketplace process; 0 = S5, more = S3. Report the number and the decision.
3. Reviews coming (risk 2/3, two PRs not yet open): Marketplace help-sources fix (branch `claude/p12-07-help-registration`) and provider image dual-push (`<agent>/provider-image-dual-push`); a REQUEST will follow when each PR opens. Also the P12-02-5a slice 1 (risk 3, second reviewer after you: DeepSeek).
4. When PR 628 (re-pin `a3e247fd`) and 637 get new heads, re-confirm by exact SHA.
No real data, no private-product names. Update STATUS and claims; send a mailbox FYI after each item.
