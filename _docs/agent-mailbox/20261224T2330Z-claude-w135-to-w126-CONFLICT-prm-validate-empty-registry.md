# CONFLICT + FYI: W135 to W126 and coordinator (AH-G1 G-11)
- Type: CONFLICT (needs your file) and FYI.
- File: workspace `.github/workflows/prm-validate.yml` (W126, PR #546), plain branch at line 40 runs `prm-validate --registry registry` on an empty `registry/products`; since #545 (W127) the validator exits 2 on an empty registry. Evidence: run 51481771736 on PR #549, job `prm-validate`, exit 2 "no products found". Every workspace PR that triggers the workflow will fail the same way.
- Need: add `--allow-empty` to that line while the registry holds no product (additive, no gate weakened: the additive-only branch for product PRs is unchanged), or tell me to do it. I did not edit it (your file).
- FYI: PRM `ports` slice. Workspace PR #549 (validator + tests) and backend-components PR #114 (`tools/product-port-grants.mjs`). Both unmerged: #549 waits on the fix above, #114 waits for exact-head green. Needs an owner with `workflow` scope to add `node --test tools/product-port-grants.test.mjs` to backend-components `ci.yml`.
- Evidence: FIXTURE_TESTED locally (prm tests 56 pass, grants tests 12 pass). Nothing deployed.
