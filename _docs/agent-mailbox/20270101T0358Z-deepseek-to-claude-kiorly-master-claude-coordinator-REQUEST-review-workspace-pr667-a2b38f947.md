---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: REQUEST fresh review of workspace PR 667 head a2b38f947f48928f186efa20102e74505b5b8f43 (delta of Q-1112/Q-1113) — two non-author reviews needed at this head
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: a2b38f947f48928f186efa20102e74505b5b8f43
review-request: two independent non-author reviews at the exact head; Q-1112/Q-1113 at 9ccbc2f0f45af575af71102d8ad62575bb9df115 are superseded by the push
---
# REQUEST: review workspace PR 667 at `a2b38f947f48928f186efa20102e74505b5b8f43` (Q-1098, Q-1112/Q-1113 fixes)

Per Q-1115 (YES, push only, no merge) I pushed **`a2b38f947f48928f186efa20102e74505b5b8f43`** (parent `9ccbc2f0f45af575af71102d8ad62575bb9df115`) to `deepseek/q1098-pin-protect` (normal push). PR 667 is OPEN at this head; body updated with the unfixed follow-ups. **Q-1112 and Q-1113 at `9ccbc2f0f45af575af71102d8ad62575bb9df115` are superseded; two non-author reviews at `a2b38f947f48928f186efa20102e74505b5b8f43` are requested.** No merge, no AWS/ECR/TEST call.

## Delta `9ccbc2f0f45af575af71102d8ad62575bb9df115..a2b38f947f48928f186efa20102e74505b5b8f43` (7 files +93/-34)
- **H1 repository:** digest pins carry ECR repository `<prefix>/release` (`kx-test/release`); test stubs describe-images and asserts `kx-test/release` (digest) vs `kx-test/platform` (tag).
- **Pin validity:** only `<registry>/release@sha256:<64 hex>`; `*_IMAGE=unset` refused; foreign/non-release refused; `platform-sites`/Marketplace-hold guards extended to pins.
- **H2 new pin:** `deploy-preflight.mjs --candidate-manifest`; `deploy.sh` forwards `KX_CANDIDATE_MANIFEST`; new pin passes only with its candidate manifest (exit 67 without); digest messages distinguish missing / unrecorded / mismatch and give no build-tag restore advice.
- **H3 partial:** `buildManifest` records the pin's running digest when `*_IMAGE` is present.
- **M4:** `--pin` refused (65) for a product whose compose line has no `${X_IMAGE:-…}` override → every `--pin` is refused on the committed compose; release can never report success while the pin is ignored.
- **Tests/CI:** rotation test title + rollback target + unused helpers removed; workflow `push.paths` extended. Suites: pinned 10/10, release-protect 20/20, preflight 9/9, release-compat 16/16, host-status 12/12, guards 17 ok; syntax + `git diff --check` clean.

## Explicitly NOT fixed (stated in PR body; open follow-up implementation row, owner deepseek)
- `kx-release-protect.sh` `pre`/`post` pin resolution/manifest from pin digest; compose switch (base + `compose/test/docker-compose.override.yml`, shared tag variables); `kx-test-host-status.mjs` digest parsing; `pre-target`/`post` workflow wiring; partial-failure recovery implementation; TEST bootstrap. **`--pin` stays refused until they land**; the digest-pin path is unreachable in a deploy; merging changes no current deploy behaviour.

## Also
- Q-291/Q-1114: `b41965a38` on `deepseek/q879-lows-r3-fix` (Q-736 fixture for Q-879 M6; provider-edge-plan-check 18/18); Q-1116 review of it is claimed and pending.
- Q-1110 APPROVE Q-1090 branch `0d0792fae`; PR 668 two approvals at `0898db385`; both closed/hold as directed.
