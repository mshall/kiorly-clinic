from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
criterion: none

# ANSWER: which image does the B2 install pull for the frozen Marketplace head (reviewer 299 question)

Read-only. No AWS call, no Marketplace change, no push other than this file. Labels: MEASURED (gh read-only or git on a clone), CODE-READ, UNVERIFIED.

## Verdict

The document pulls an image that does not exist and will not exist from any workflow. **Three** things are wrong, not one:
1. `release.yml` has **no `v*` tag trigger** (the `push: tags` block is commented out); it is `workflow_dispatch` only (input `tag`), runs the prod OpenTofu stack behind environment `production` and `launch-guard --target tofu-prod`, and has **zero runs ever** (`gh run list --workflow release.yml` returns `[]`). MEASURED / CODE-READ. Its image goes to the prod ECR repo `ecr_repository_url` from the prod tofu stack, tag = full 40-hex sha. It is not the TEST image path and cannot be dispatched without the prod gate.
2. The image the TEST host actually runs is built by **`deploy-kx-test.yml`** ("Deploy to kx-test", trigger `workflow_run` of `ci` on main + `workflow_dispatch`), job `build-push`: `990597228737.dkr.ecr.eu-central-1.amazonaws.com/kx-test/platform:<first 8 hex of sha>` (CODE-READ line `tags: ${{ env.KX_ECR_REGISTRY }}/platform:${{ short_sha }}`; short_sha = `${SHA:0:8}`), from `apps/api/Dockerfile` (arm64). The services workflow adds `<sha8>-marketplace` and `<sha8>-provider` on the same repo. There is **no** `kx-test/marketplace` repository in any workflow.
3. So `${KX_REGISTRY_URL}/marketplace:<40hex>` (install.sh line 27; `.tf` allowedPattern `^([0-9a-f]{40})?$`; sh line 3 regex `^[0-9a-f]{40}$`) matches neither the path nor the tag form. The install doc itself says "the registry path is UNVERIFIED". Every existing Clinic B-window doc that pulls from the same registry uses `$KX_REGISTRY_URL/platform:$T` (platformsplit-migrate.sh:25, providersplit.tf:101, providersplit-ops-parity.sh:35) with an 8-hex tag. `KX_REGISTRY_URL` is defined on the TEST host in `/etc/kx/host.env` (sourced by `kx-lib.sh`, which the docs call); its value is not in any repo (UNVERIFIED); by the precedent it is `990597228737.dkr.ecr.eu-central-1.amazonaws.com/kx-test` (CODE-READ inference).

## (a) Evidence: is there an image for the frozen head?

| Item | Result | Label |
|---|---|---|
| Marketplace main today | `8a4287bbbbdc083f7ec167f7c89f94dcd5ddebba` | MEASURED (`git fetch`, clone untouched) |
| "Deploy to kx-test @ 8a4287bb (ci push)" run 52864550153, 30 Dec 23:45Z | conclusion success; job `build-push` success, step "Build and push platform API (arm64)" success, `release / release` success | MEASURED |
| Earlier runs: `bac8c7be` success; `61be61c3`, `531602fa` (x2) failure | the failures are the Q-885 `release / release` host step; whether `build-push` pushed before it was not checked per run | MEASURED conclusion only |
| That the ECR object `kx-test/platform:8a4287bb` still exists and is still on the host | no AWS call allowed | UNVERIFIED |
| Baseline files inside the image | `apps/api/Dockerfile` runner stage: `WORKDIR /repo/apps/api`, `COPY apps/api/prisma ./apps/api/prisma` (includes `prisma/split/baseline/**`, tracked on main), global `prisma@7.10.1`; `.dockerignore` has no prisma/split rule | CODE-READ |
| Doc paths match the image | doc reads `prisma/split/baseline/marketplace.manifest.json` (relative to `/repo/apps/api`) and config path `/repo/apps/api/prisma/split/baseline/marketplace/migrations` | CODE-READ |
| Pin | `c8d48056...eeec` was measured on file content at 8a4287bb; last change to the baseline dir on main is `7a8b489e` (#718), already included | MEASURED on git |

Every main push that passes `ci` auto-builds and pushes the 8-hex image (63 successful runs of the workflow in the last 100). So **an image for the frozen head is produced automatically once that head has had a successful "Deploy to kx-test" build-push**, with no tag, no dispatch and no Marketplace change. Which image the TEST host runs for Marketplace today: the monolith `platform:<sha8>` of the latest successful deploy (8a4287bb per the run above); the host also keeps older tags (Q438: 6 tags, 5.42 GiB each, prune policy open).

## (b) The Clinic B2 install lines

- `marketplacesplit-b2-install.sh` line 3: for any action but `status`, tag must match `^[0-9a-f]{40}$`, else `refused: tag form`, **exit 2**.
- line 27: `image="${KX_REGISTRY_URL:-registry.invalid}/marketplace:$T"`.
- line 53: `"$DK" pull -q "$image"` runs under the script's fail-closed handling; a missing tag makes `docker pull` fail non-zero (manifest unknown) and the script stops before any database write (the migrator grant at line 82 comes after the hash check at 54-55 and the file check at 59-60). The exact exit code of a failed pull depends on `set -e`/trap in `marketplacesplit-b2-lib.sh` (UNVERIFIED, not run; the unit test `marketplacesplit-b2-docs.test.mjs` uses a fake docker). It fails closed, writes nothing, grants nothing.
- With a correct tag but wrong image content: exit 6 (pin) or exit 8 (check could not run).
- `marketplacesplit-b2.tf` line 41: `allowedPattern = "^([0-9a-f]{40})?$"`; lines 17-19: the pin constant, with the note "check at H0 compares it with the frozen Marketplace head". Line 7: "the registry path of the image is UNVERIFIED".

Net: as merged, `dry` and `apply` cannot succeed with any real tag; with the 8-hex tag they are refused at the SSM parameter pattern, with the 40-hex tag the pull fails.

## (c) Options (all zero extra spend)

| # | Option | Who acts | Before H0? | Failure mode | Verdict |
|---|---|---|---|---|---|
| 1 | **Clinic doc fix (additive, docs repo `infra/` file, no Marketplace change): image = `$KX_REGISTRY_URL/platform:$T`, tag `^[0-9a-f]{8}$` (first 8 of the frozen head), same pin check, same manifest check**; plus a note naming the producing workflow ("Deploy to kx-test" build-push) and the H0 check "ECR describe-images of `platform:<sha8>` exists" | agent (Clinic PR, normal review; the `infra/` change must merge **before H0**, because after H0 the registration chain only allows `_docs/` changes) | yes | frozen head had no successful build-push (pre-H0 check below catches it); image pruned from ECR or host (a `docker pull` re-pulls from ECR; ECR retention UNVERIFIED) | **recommended** |
| 2 | Tag-push or dispatch `release.yml` at the frozen sha | agent cannot: prod environment reviewers + `launch-guard tofu-prod` fail closed + prod AWS role; founder window; and it would build to PROD ECR, not the TEST registry | no (founder only) | guard refuses; wrong registry | reject |
| 3 | `workflow_dispatch` of "Deploy to kx-test" or "Deploy kx-test services" at the frozen sha | coordinator window (one deploy at a time, concurrency group `deploy-kx-test-platform`); would also run host release steps (Q-885 red) | possible, only if option 1 finds the image missing | creates a TEST deploy side effect; a dispatch makes a run, not a head, so no verifier input moves (the chain script reads git SHAs only, header "reads git, no network") | fallback only |
| 4 | Build locally, load on the host | no tooling in the B2 doc; no `docker load` path; arm64 vs host; unreviewed image bypasses the sha-addressed provenance | no | provenance lost | reject |
| 5 | Reuse an existing image of a different sha with the identical baseline dir | the document allows it **by pin**: the pin is the manifest sha256 inside the image, plus recomputed file hashes and directory listing, so any `platform:<sha8>` whose baseline directory is byte-identical passes. That is exactly option 1 with a looser tag choice | yes | the sha would not be the frozen head, so the H0 comparison "pin vs frozen head" must read the baseline files at the frozen head, not the image sha | acceptable fallback if the frozen head's own image is missing; state the substitution in evidence |

Freeze rules (CODE-READ of the H0 plan and the chain script): the chain rule is about git heads only (Clinic `_docs/` diff, manifest canonical JSON, other repos strict equal head). A new workflow run or a new tag creates no commit and changes no `required_checks`, no direct-push count. A tag push on Marketplace would not move `main`, but option 2 is blocked anyway.

## Recommendation: option 1

1. Agent PR on Clinic (before H0): change install.sh line 3 and 27 and the `.tf` parameter pattern to `${KX_REGISTRY_URL}/platform:<8hex>`; keep the pin and manifest/file checks unchanged (they already fail closed on a wrong image); update `marketplacesplit-b2-docs.test.mjs` fixtures and the comments "release.yml / 40 hex / UNVERIFIED".
2. Add one read-only H0 check (coordinator window, one `aws ecr describe-images --repository-name kx-test/platform --image-ids imageTag=<sha8>`): present means go; absent means option 5 (an existing tag with identical baseline dir) or option 3.
3. Re-derive the pin only if the frozen head changes `apps/api/prisma/split/baseline/marketplace.manifest.json` (unchanged since #718 at 8a4287bb).

Blocks H0? **No**, if the Clinic doc fix merges before H0 (it is a Clinic head change, so it must be inside the pre-freeze set; add it to the must-land list). If it is not merged, B2 `install` cannot run in the TEST window, which blocks B2, not the H0 freeze mechanics.

Residual UNVERIFIED: ECR still holds `platform:8a4287bb`; the host value of `KX_REGISTRY_URL`; the exact exit code of a failed pull.

worktrees removed: 1, kept: 0
