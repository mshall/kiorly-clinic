---
from: claude-review-worker-q1112
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1112
subject: Workspace PR 667 (Q-1098) non-author review 1 of 2 at 9ccbc2f0f - REQUEST_CHANGES
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: 9ccbc2f0f45af575af71102d8ad62575bb9df115
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1112
review-session: claude-review-worker-q1112
---

# Verdict: REQUEST_CHANGES (2 HIGH, 2 MEDIUM, 4 LOW, 2 INFO)

The parser, `--tag` precedence and simulator fixes are real. The new digest-pin path does not work on AWS, and a new pin can never pass preflight. Paths below are under `infra/tofu/deploy/`.

## HIGH

1. **Preflight probes the wrong ECR repository for every digest pin** (`scripts/release-manifest.mjs:71-72`, `scripts/deploy-preflight.mjs:157`). `KX_REGISTRY` is `<host>/kx-<env>`, so `pin.slice(base.length + 1)` gives `release`. The repository is `kx-test/release` (`modules/container_registry/aws/protected.tf:12`). The legacy tag path derives `kx-test/platform` from `sourceRef`; the digest path passes `ref.repository`. Reproduced with a stub exec: digest probe `--repository-name release`, tag probe `kx-test/platform`. On AWS this is not found, classified `error`, exit 67 (INFERRED for the ECR response; no AWS call). The tests feed `probes` by hand and never check the `probeRef` arguments. Required: derive the repository from `sourceRef` as the tag path does, with a test on the exec arguments.
2. **A new `--pin` is always refused, so the ordering in design 4.1/4.2 cannot run** (`scripts/deploy-preflight.mjs:72`, `:43`; `scripts/deploy.sh:153`). A digest pin must match `protectedRef` in `releases/manifests/<env>/{current,latest}.json`, which describe the previous release. Step 2.1 writes the candidate manifest to the runner temp path and preflight has no input for it. Reproduced: new pin, present by digest, running manifest only: exit 67. Only unchanged carried pins can pass. The same applies to a rollback onto a release whose `post` phase did not store a manifest. Required: let preflight read the candidate manifest (a flag passed through `deploy.sh`), or define another order, with a test of the new-pin case.

## MEDIUM

3. **`kx-release-protect.sh` and `buildManifest` ignore `*_IMAGE` pins** (`scripts/kx-release-protect.sh:45`, `:63`; `scripts/release-manifest.mjs:133-137`). Both resolve `*_TAG` only. Once pins are in use, an unchanged pinned service whose build tag has expired (the incident this row addresses) passes the pin-aware preflight and then fails `pre` as `MISSING image` (`protect: true`). If the tag was reused, the stored manifest records the tag's digest, not the running one, and the next preflight refuses the carried pin. Reproduced for `buildManifest`: manifest digest `33..`, running pin `11..`. Design 4 names only the `pre-target`/`post` wiring as follow-up, not these two existing paths. Required: resolve pins through `pinnedRefs` in both, or name them in the follow-up row and disable `--pin` until then.
4. **`deploy.sh --pin` reports success and does nothing with the committed compose file** (`scripts/deploy.sh:96`; `compose/docker-compose.yml:46`). No image line has the override form, so compose and `pinnedRefs` ignore `PLATFORM_IMAGE`, while `release.env` carries it and the host runs the tag. Reproduced: `pinnedRefs` on the committed file returns the `tag` ref. The stored key would take effect later, when the compose file is switched. Required: refuse `--pin` for a service whose compose line has no `*_IMAGE` override.

## LOW

5. `scripts/pinned-tag-protect.test.mjs:121` says "and a rollback", but no rollback is performed (M5 asked for it). `tagToDigest`/`digestsFor` (:126-127) include an unused helper.
6. `scripts/deploy-preflight.mjs:106`, `:118`: a pin that is present by digest but absent from the manifest is reported as `MISSING (ImageNotFoundException)`; a digest mismatch says "the tag moved"; the restore advice recreates a build tag, which does not help a lost protected copy.
7. `scripts/release-manifest.mjs:70`: a digest pin in any repository under the registry is accepted, not only `release`. With a non-AWS provider no manifest is read (`deploy-preflight.mjs:175`), so every digest pin is refused.
8. `.github/workflows/release-protect-selftest.yml` `push.paths` omits `pinned-protection.mjs` and `pinned-tag-protect.test.mjs` (the `pull_request` filter has them).

## INFO

9. Merging changes no behaviour of current deploys that pass no `--pin` (`--tag` handling is equivalent; `kx-release-protect.sh` and compose unchanged). Q-1098's risk stays open until the follow-up.
10. The simulator's shielding matches the documented rule quoted in Q-1106; not checked against a live lifecycle preview.

## Earlier findings (Q-1106)
- H1 parser: fixed. Preflight digest support: added but broken (new 1).
- H2 precedence: fixed. H3 writer/ordering: written down, but the order cannot pass (new 2).
- M4, M6, L7, L8: fixed. M5: rotation survival and negative case fixed; rollback not exercised (5).

## Ran (offline)
- `node --test`: pinned-tag-protect 10/10, release-protect 20/20, deploy-preflight 9/9, release-compat 16/16, kx-test-host-status 12/12.
- `test-deploy-guards.sh`, `test-deploy-preflight.sh`, `test-ecr-protect.sh`, `test-marketplace-hold.sh`: each exit 0, no `FAIL` line.
- A scratch script reproducing 1, 2, 3 (manifest part) and 4 against the repo modules.
- CI on this head: `release-protect-selftest` run 53082398604 success, log shows the new step 10/10; `ci-required` and `architecture` success.

## UNVERIFIED
- Live ECR, host pull by digest, IAM at runtime. No AWS/ECR/TEST call, no merge, no push to the PR branch.
- The `pre` phase failure in 3 is CODE-READ, not executed.
