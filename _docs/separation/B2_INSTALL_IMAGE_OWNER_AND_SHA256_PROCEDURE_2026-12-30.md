# B2 install image: owner, source head and sha256 procedure (Q-832, gap map a-3)

Status: DESIGN NOTE plus guard code, BUILT + FIXTURE_TESTED. Nothing applied, no AWS call, no image built. Evidence labels only.

## 1. The gap
`marketplacesplit-b2.tf` `mp_b2_install_sha` is 64 zeros; `marketplacesplit-b2-install.sh` substitutes it for `@@INSTALL_SHA@@` and refuses with exit 6 when the hash of `scripts/marketplace-baseline-install.mjs` inside the image differs. The zero value means dry and apply always refuse (fail closed). No row named an image or an owner.

## 2. Owner (PROPOSAL, coordinator confirms)
| Step | Owner | Notes |
|---|---|---|
| Build the image `<8 hex>-marketplace-migrate` from the FROZEN Marketplace head only | Marketplace repo owner agent, in the B2 window, by coordinator order | no head change: build only |
| Compute sha256 of `scripts/marketplace-baseline-install.mjs` inside that image | same agent, read-only | record, do not edit the tool |
| Review the record | two independent reviewers, neither the builder | by SHA |
| Set `mp_b2_install_sha` to the reviewed value | coordinator-governed PR (a Clinic `infra/` change, so before H0) or the recorded unmerged head | the only edit to the zero constant |

## 3. Record (all fields required)
`sourceRepo` = `kiorly-marketplace`; `sourceHead` = `frozenHead` (40 hex); `imageTag` = `<first 8 hex of sourceHead>-marketplace-migrate`; `toolPath` = `scripts/marketplace-baseline-install.mjs`; `sha256` = 64 lowercase hex, not all zero. `scripts/separation/b2-install-pin.mjs` `checkInstallRecord` enforces this.

## 4. sha256 procedure (no AWS from this repo)
1. Take the frozen Marketplace head from the coordinator order.
2. Build the migrate image from exactly that head; tag as in section 3.
3. `docker run --rm <image> sha256sum scripts/marketplace-baseline-install.mjs` and record the first field.
4. Run `checkInstallRecord`; run `checkPinConstant` on the value; reviewers confirm the value against a second independent run.
5. Put the value in `mp_b2_install_sha`. The install document then compares the in-image hash at run time (exit 6 on difference).

## 5. Guard and tests
`scripts/separation/b2-install-pin.mjs` (pure) and `b2-install-pin.test.mjs`: zero and malformed constants refused, structure of tf and script checked (substitution plus exit 6 refusal), record rules, and the committed tree still reports `pinned=false, ZERO`. Red: 0/14 (module load failure). Green: 14/14. Mutations killed: zero check removed (3 fail), tag-head binding removed (1), frozen-head check removed (1), exit-6 structure check removed (2).

## 6. Not done
Image build, real sha256 value, tf edit, any apply, the independent reviews. Existing B2 files are untouched.
