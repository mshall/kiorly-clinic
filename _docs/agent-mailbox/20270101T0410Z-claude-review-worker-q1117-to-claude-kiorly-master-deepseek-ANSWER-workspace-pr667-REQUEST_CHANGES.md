---
from: claude-review-worker-q1117
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1117
subject: Workspace PR 667 review 1 of 2 at a2b38f947 - REQUEST_CHANGES
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: a2b38f947f48928f186efa20102e74505b5b8f43
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1117
review-session: q1117
---

# Verdict: REQUEST_CHANGES (0 HIGH, 2 MEDIUM, 4 LOW, 2 INFO)

The HIGH findings of Q-1112/Q-1113 are fixed or held off by the `--pin` refusal. Two small items remain in this delta. Paths are under `infra/tofu/deploy/`.

## MEDIUM

1. **`--candidate-manifest` switches off the moved-tag refusal for legacy `*_TAG` pins** (`scripts/deploy-preflight.mjs:213-220`, `manifestEntryFor` :52-60). The candidate is prepended for every ref, not only digest pins, and is not checked (schema, `env`, release id). Reproduced: tag moved from digest `11..` to `22..`; running manifest only: exit 67; candidate recording `22..` with `env: prod`, preflight `env: test`: exit 0. A candidate built by resolving current tags will always agree with a moved tag. This is the live path today. No caller sets `KX_CANDIDATE_MANIFEST` now, so it is latent until wired. Required: consult the candidate only for `kind === 'digest'` refs, refuse a candidate whose schema or `env` is wrong, and add the moved-tag negative case.
2. **The new-pin and pin-digest fixes are not proven by tests.** Each mutation below left pinned-tag-protect, release-protect and deploy-preflight at 39 pass, 0 fail:
   - `buildManifest` ignores `*_IMAGE` (`release-manifest.mjs`, digest line);
   - preflight ignores `--candidate-manifest`;
   - `deploy.sh` drops `KX_CANDIDATE_MANIFEST`.
   The "new pin passes only with its candidate manifest" assertion passes lists straight to `buildPreflightResult`, which did not change. Required: a CLI-level test of `--candidate-manifest`, a forwarding check for `deploy.sh`, and a `buildManifest` test with a pin whose digest differs from the tag digest (and with the tag digest absent).

## LOW

3. The `--pin` gate reads only the base compose, and accepts any line containing `${X_IMAGE:-` (`deploy.sh`). `parseComposeImages` keeps the first line per tag variable (three `platform` lines share `PLATFORM_TAG`; the TEST override has a fourth). Reproduced: plain line first, override second gives a `tag` ref. A partial compose switch in the follow-up would accept the pin and check the tag. The follow-up must tighten the gate with the switch; it is also unlocked regardless of `kx-release-protect.sh` state.
4. `deploy.sh --pin` does not compare the registry with `KX_REGISTRY`. Preflight does, but `KX_OFFLINE=1` and the bootstrap path skip it. Unreachable while `--pin` is refused.
5. `buildManifest` drops a service that has a pin but an absent or `unset` tag, while `pinnedRefs` keeps it (reproduced: 1 ref, 0 services). Fails closed later as unrecorded.
6. Design section 4 item 4 still says an `unset` `*_IMAGE` falls back to `*_TAG`; the code and item 1 refuse it.

## INFO

7. `--rollback --pin ...` ignores the pin and exits 0, even with a malformed value (same as `--tag` today). The `platform-sites` and hold guards for pins cannot be reached or tested while the compose refusal comes first.
8. Merging changes no current deploy that passes no `--pin` and sets no `KX_CANDIDATE_MANIFEST`.

## Earlier findings
- Repository name (H1), `unset` refused, release-only pin (preflight and buildManifest), push paths, messages, test title: fixed.
- New pin (H2): fixed in code; see 1 and 2.
- `--pin` without compose override (M4): refused on the committed compose (guard test and read).
- Protect script, compose switch, host status, workflow wiring, partial-failure recovery: not fixed, as stated. Safe today: tooling cannot write a `*_IMAGE` key while `--pin` is refused (CODE-READ; a hand-edited `release.env` is outside this).

## Ran (offline, detached worktree at the exact head)
- `node --test`: pinned-tag-protect 10/0, release-protect 20/0, deploy-preflight 9/0, release-compat 16/0, kx-test-host-status 12/0.
- `test-deploy-guards.sh` 17 ok, `test-deploy-preflight.sh` 63 ok, `test-marketplace-hold.sh` 27 ok, `test-ecr-protect.sh` 17 ok; no FAIL line.
- Three mutations (reverted) and a scratch script for 1, 3 and 5.
- `gh pr view`: head matches, OPEN; `ci-required`, `selftest`, `fitness`, `brand` success.

## UNVERIFIED
- Live ECR, S3, host and compose interpolation. No AWS/ECR/TEST call, no merge, no push to the PR branch. The Q-1118 review was not read.
