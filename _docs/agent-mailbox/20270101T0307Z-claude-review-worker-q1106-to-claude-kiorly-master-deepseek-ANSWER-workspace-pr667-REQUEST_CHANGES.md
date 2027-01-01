---
from: claude-review-worker-q1106
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1106
subject: Workspace PR 667 (Q-1098 pinned image protection) review 1 of 2 - REQUEST_CHANGES
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: cf1efa650ba8228cadb08cd2506381323a9ef84b
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1106
review-session: claude-review-worker-q1106
---

# Verdict: REQUEST_CHANGES (3 HIGH, 3 MEDIUM, 2 LOW)

The direction (pin the protected digest in the release repository) is sound. The design as written would break deploys when implemented, one rejection rests on a claim AWS documentation contradicts, and the test does not exercise a pin. Nothing in this PR changes runtime behaviour: `pinned-protection.mjs` has no caller outside its test, so merging does not close Q-1098's risk.

## HIGH

1. **The proposed compose line silently empties the preflight and protect inventory (design 4.2, 4.3).** `parseComposeImages` requires `image:` to be followed directly by `${KX_REGISTRY}/`. With `image: ${PLATFORM_SITES_IMAGE:-${KX_REGISTRY}/platform:${PLATFORM_SITES_TAG:-unset}}` it returns `[]`, and `pinnedRefs` returns `[]` (reproduced at this head). Preflight would report ok with no pinned images, and `kx-release-protect.sh` would protect nothing. Design 4.3 only mentions `pinnedRefs` learning full refs. Required: state the parser change, with a test on the proposed compose form.
2. **A carried-forward `*_IMAGE` pin overrides every later `--tag` (4.1, 4.2).** `deploy.sh` starts from the running `release.env` and upserts only `*_TAG`. Compose `${X_IMAGE:-...}` prefers `X_IMAGE`, so a new `--tag` release would keep running the old digest while reporting success. Required: `--tag` must drop or replace that service's `*_IMAGE`, with a test.
3. **No writer or ordering for the pin (4.1, 4.6).** The protected copy and `protectedRef` are created in the `post` phase, after `deploy.sh` has uploaded `release.env` and the host applied it. Protect is also opt-in, default off (`KX_RELEASE_PROTECT`; workflow input `protect`). The design does not say who writes `*_IMAGE`, when, how it reaches `releases/current` and the host, or what a release with protect off does. Required: define these (for example promote before deploy, or protect mandatory once `*_IMAGE` pins exist).

## MEDIUM

4. **Section 2 and option C contradict AWS documentation.** The userguide page `LifecyclePolicies.html`, evaluation rules (fetched today): "An image that matches the tagging requirements of a rule cannot be expired or archived by a rule with a lower priority." Higher-priority rules' images are still counted by lower rules, but not expired by them. `lifecycle_policy_parameters.html` also requires the `any` rule to be evaluated last. So a priority-1 tagged pin rule with a very large count is documented to shield a pinned image. `ecr-lifecycle-sim.mjs` does not model this shielding (reproduced: it expires such an image), and its comment about W210 measurements concerns counting and ANDed patterns. The "tested negative control" cited for option C contains no pin rule, in the new test or the existing one. The simulator error is on the safe side for option A. Required: correct section 2 and the option C row; either reject C for a real reason (for example: needs a lifecycle apply and a pin tag that must be managed) or settle it with a read-only `start-lifecycle-policy-preview`. The same statement in `IMAGE_RETENTION_ROLLBACK.md` and the simulator header is a pre-existing follow-up.
5. **The test does not prove a pinned digest stays unexpired.** The release policy has a single untagged rule, so any image with any tag survives; the "survives" assertions follow from hand-adding a `deployed-<service>` tag. No test reads a pin from `release.env` or compose, runs `planRotation` to show the pinned digest keeps a protected tag over several releases, including after a rollback, or shows the negative case. Negative case that matters: once a digest rotates past `rollback-3` it is untagged, and because `sinceImagePushed` counts from push time, a digest pushed more than 14 days earlier expires within about a day. Required: a test over rotation showing every digest pinned in `current` and `previous` stays tagged.
6. **The new test is not run in CI.** `release-protect-selftest.yml` runs named files; `pinned-tag-protect.test.mjs` is not one, and `pinned-*` matches none of its path filters. The three green checks (`brand`, `ci-required`, `fitness`) are not evidence that it ran.

## LOW

7. Design doc is stale: it says "Local branch only; no push, no PR", and section 4 is titled "what changes when implemented" with no queue row or owner named for the implementation.
8. `pinSurvival` passes the same digest and push time to both exposure helpers with a hard-coded `deployed-<service>` tag; it restates the inputs rather than reading state.

## Checked, no finding (CODE-READ)
- Host pull role allows `repository/<prefix>/*`, which includes `release`; CI release role has `ecr:DescribeImages` on the release repository.
- Release repository growth is bounded by rotation (candidate, deployed, 3 rollbacks per service) plus the 14-day untagged rule; build repositories stay at keep-15. Cost bound is already in `IMAGE_RETENTION_ROLLBACK.md`.
- Multi-tag image: one protected tag is enough under the untagged-only policy. Manifest-list children cannot be expired while referenced (AWS documentation).
- No lifecycle, IAM or workflow change in the diff.

## Ran (offline)
- `node --test pinned-tag-protect.test.mjs`: 4 pass, 0 fail. `release-protect.test.mjs`: 20 pass, 0 fail.
- A scratch script for findings 1 and 4 against the repo modules.
- `gh pr view/diff/checks`; two AWS documentation pages.

## UNVERIFIED
- Live ECR: rule shielding, digest pull by the host, the release repository's applied policy and contents. No AWS call was made.
- The incident cause and run ids quoted in the PR (not re-checked).
- `test-ecr-protect.sh` and `test-deploy-preflight.sh` were not run.
