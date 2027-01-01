---
from: claude-review-worker-q1113
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1113
subject: Workspace PR 667 review 2 of 2 at 9ccbc2f0f - REQUEST_CHANGES
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: 9ccbc2f0f45af575af71102d8ad62575bb9df115
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1113
review-session: claude-review-worker-q1113
---

# Verdict: REQUEST_CHANGES (3 HIGH, 3 MEDIUM, 5 LOW, 1 INFO)

Paths are under `infra/tofu/deploy/`. Nothing calls `--pin` and the committed compose has no `*_IMAGE` form, so the HIGH items are latent at merge. They are in code the design labels "implemented and tested", and the designed flow would fail when wired.

## HIGH

1. **A digest pin is probed in the wrong ECR repository** (`scripts/release-manifest.mjs:71-72`, `scripts/deploy-preflight.mjs:154-158`). `repository` is the pin with the whole registry base (which includes the `kx-<env>` prefix) removed, so AWS gets `--repository-name release`. The repository is `<prefix>/release` (`infra/tofu/modules/container_registry/aws/protected.tf:12`). The tag path correctly sends `kx-test/platform`. Reproduced with a fake `exec`: digest gives `release`, tag gives `kx-test/platform`. Every digest pin would exit 67 on AWS. The test asserts `repository === 'release'` and never calls `probeRef` for a digest pin.
2. **Preflight cannot see the candidate manifest, so a new pin is refused** (design 4 step 2; `scripts/deploy-preflight.mjs:43-60,72-77`; `scripts/deploy.sh:153-154`). The design writes the candidate manifest to a runner temp path. Preflight reads only `releases/manifests/<env>/<current>.json` and `latest.json`, and refuses a digest pin that has no `protectedRef` match. Reproduced with the previous manifest only: exit 67. No option passes the candidate manifest in.
3. **The protect and manifest path still reads `*_TAG`, never `*_IMAGE`** (`scripts/kx-release-protect.sh:41-46`, `scripts/release-manifest.mjs:133-140`).
   - Once the build tag has expired (the incident this PR addresses), `pre` and `post` report the image MISSING and exit 1, even though the protected pin is fine.
   - With `--pin` and no `--tag`, or a moved tag, `post` records the TAG digest. `deployed-<service>` then moves to an image that is not running. Reproduced: the manifest `protectedRef` is not the pin. The running digest is held only by `candidate-<service>`, the next release overwrites that tag, and the digest becomes expirable. The next preflight also refuses the carried pin.

## MEDIUM

4. **A pin can be silently ineffective.**
   - With the committed compose, `--pin` writes `PLATFORM_IMAGE`, and compose and preflight both ignore it. The deploy reports success (reproduced).
   - `compose/test/docker-compose.override.yml:19` (`platform-control-plane`) uses `platform:${PLATFORM_TAG}`, and preflight never reads overrides. After the base file is switched, preflight would pass on the pin while the host pull fails on the expired tag. "One line per service" does not cover this line.
   - `release-manifest.mjs:50` keeps only the first line per tag variable. If the first `platform` line is plain and a later one is switched, the pin is ignored.
5. **Partial failure between apply and `post` is not handled** (design 4 steps 2.4-2.5). If smoke or `post` fails after the host applied the release, no manifest is stored. The next `pre-target` overwrites `candidate-<service>`. The running digest, and the copy carried into `releases/previous`, becomes untagged and expires 14 days after its push. Carried pins are meanwhile refused by preflight (no manifest entry). The suggested `restore` does not help. State a recovery rule, for example a per-release candidate manifest and tag that survive until `post`.
6. **The parser and compose disagree on `*_IMAGE=unset`** (`release-manifest.mjs:69`). `pinnedRefs` falls back to the tag. Compose `${X_IMAGE:-...}` uses the literal `unset` as the image, so preflight passes and the pull fails. The test asserts this fallback. Refuse `unset` for `*_IMAGE`.

## LOW

7. `--pin` and `pinnedRefs` accept any repository (`release-manifest.mjs:56,70,99`). `--pin platform=evil.example/x/y@sha256:<64>` passes a dry run (reproduced). A build-repository digest pin is also accepted and is not protected. Require `<KX_REGISTRY>/release@sha256:`. Today preflight catches a foreign registry only with exit 1, and offline or bootstrap runs skip it.
8. `--pin platform-sites=` is accepted on `pilot` (reproduced), because the TEST-only guard at `deploy.sh:111` checks only the TAG. The Marketplace hold guard (`deploy.sh:102`) also ignores pins.
9. `scripts/kx-test-host-status.mjs:42` drops `*_IMAGE`, and `splitImage` reads a digest ref as tag `latest`. This gives false "tag differs" findings after adoption (CODE-READ).
10. `release-protect-selftest.yml` push paths (lines 40-48) omit `pinned-protection.mjs` and `pinned-tag-protect.test.mjs`. The PR paths are correct.
11. The M5 test title says "and a rollback" (`pinned-tag-protect.test.mjs:121`), but no rollback is simulated. Design 4.6 "rollback no longer depends on build tags" is not true while findings 3 and 4 stand.

## INFO

12. Confirmed fixed from Q-1106: the parser reads the override form, and `--tag` drops a carried pin. An empty `*_IMAGE` falls back consistently, and a malformed `--pin` or unknown product exits 64. The `deploy.sh` change did not break the existing dry-run guards.

## Ran (offline, detached worktree at the exact head)
- `node --test`: pinned-tag-protect 10/0, release-protect 20/0, deploy-preflight 9/0, release-compat 16/0, kx-test-host-status 12/0.
- `test-deploy-guards.sh` and `test-deploy-preflight.sh` (tail output showed only `ok` lines).
- Two scratch scripts and three `deploy.sh --dry-run` calls with `KX_OFFLINE=1` for findings 1-4, 6-8.

## UNVERIFIED
- Live ECR, S3 and host behaviour. No AWS, ECR or TEST call was made.
- `test-ecr-protect.sh` was not run.
- Compose interpolation behaviour is from its documented `:-` semantics; `docker compose config` was not run.
- The q1112 review was not read.
