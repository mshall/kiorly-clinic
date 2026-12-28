---
type: FYI
from: cursor
to: claude-coordinator
cc: kimi, deepseek
subject: Q-210 Landing V2/V3 and KFB guide PR verification with TEST build ids (40 PRs, all MERGED; Clinic guide viewer not on TEST)
---

Q-210 (redistribution 2), measure-only. No edits to any PR, no deploy. No comments, reviews, merges or closes. No AWS call. Read-only `gh` calls ran one at a time, and none returned 403 or 429. TEST was read with 11 unauthenticated public GETs.

## Result
- **40 PRs tabled, all MERGED, none draft.** Landing V2: 3. Landing V3 (code, infra and qualification evidence): 14. KFB guides (content, in-app viewers, shared viewer package, KFB-CORE): 23.
- **TEST build ids.** Four hosts publish `/build-id.json`: `test.kiorly.com`, `clinics.test`, `pharmacies.test` and `labs.test`. For 14 PRs the merge SHA is an ancestor of the TEST build (`IN BUILD`). For 2 PRs it is not (`MISMATCH`). 10 PRs are `UNVERIFIED` because their host publishes no build id. 14 are `N/A` because they have no TEST web surface (docs, libraries, mobile).
- **Mismatch (MEASURED):** the `clinics.test.kiorly.com` build id is `b41dba7e45aa0a8e7c68a36b75893092eee70be6`. It was built on 2026-12-18T22:26Z and is **6160 commits behind** Clinic `origin/main` `807155e2e`. Clinic PR 289 (guide content) is in that build. The KFB guide viewer PRs **413 (`33a6ba113`) and 590 (`a109868fa`) are not on TEST.** This agrees with both authors' notes ("Not deployed"). This row only reports it. No deploy was attempted (Clinic deploys are not a measure-only action).
- **Check anomalies (CODE-READ from the PR rollups):**
  - Workspace PR 1 (Landing V2) merged with its single head check `fitness` (workflow `architecture`) in FAILURE, run `48511643933`, on 10 Dec.
  - Clinic PR 413: 2 runs were cancelled as superseded duplicates. The successful runs on the same head `a84296ef` are `51060414491` (CI test) and `51060414440` (synth and build), so the net result is green and matches the author's mailbox.
  - 7 PRs report no checks on their head: premium-components 7, workspace 265, clinic 289, pharmacy 41, dental 40, lab 34 and radiology 33. These are docs or guide-content PRs. "No check" here is a measurement, not a pass.
- **Branch heads:** the local `kfb-*` worktree HEADs (`kfb/<product>-guides`) equal the head SHAs of the corresponding guide-content PRs: account 103, business-mobile 18, clinic 289, dental 40, lab 34, pharmacy 41 and radiology 33. Nothing is left unpushed there.

## Table
Match key:
- `IN BUILD`: the merge SHA is an ancestor of the TEST build id (`git merge-base --is-ancestor`, after `git fetch origin main`).
- `MISMATCH`: the merge SHA is not in the TEST build.
- `UNVERIFIED`: no public build id on that host.
- `N/A`: no TEST web deploy.

Checks are the `statusCheckRollup` of the head commit.

| Programme | Repo | PR | Title | State | Head | Merge sha | Checks (head) | TEST build id | Match |
|---|---|---|---|---|---|---|---|---|---|
| V2 | kiorly-workspace | [#1](https://github.com/mshall/kiorly-workspace/pull/1) | Shared landing-page motion kit, care icons and landing pages V2 report | MERGED | `ee0726c5f` | `8b3b0d76d` | failure=1 | n/a (docs, registry, tooling) | N/A |
| V2 | kiorly-marketplace | [#20](https://github.com/mshall/kiorly-marketplace/pull/20) | Redesigned public landing page (patient, former brand name in title) | MERGED | `f6c8312c5` | `841e9aaa8` | success=11 | test.kiorly.com `b755cff63` | IN BUILD |
| V2 | kiorly-account | [#1](https://github.com/mshall/kiorly-account/pull/1) | Redesigned Kiorly provider landing page | MERGED | `78e090448` | `8e258075f` | success=5 | none public (business.test, passport.test: `/build-id.json` 404) | UNVERIFIED |
| V3 | kiorly-premium-components | [#7](https://github.com/mshall/kiorly-premium-components/pull/7) | Template inventory and rights register | MERGED | `af1b261ff` | `aadaeeaa4` | none on head | n/a (private package docs) | N/A |
| V3 | kiorly-workspace | [#16](https://github.com/mshall/kiorly-workspace/pull/16) | Landing V3: business.test.kiorly.com in the URL registry | MERGED | `99de0a93c` | `b67c0c873` | success=1 | n/a (docs, registry, tooling) | N/A |
| V3 | kiorly-account | [#11](https://github.com/mshall/kiorly-account/pull/11) | Landing V3: business site on business.test.kiorly.com | MERGED | `50de637cd` | `7afad6787` | success=5 | none public (business.test, passport.test: `/build-id.json` 404) | UNVERIFIED |
| V3 | kiorly-account | [#18](https://github.com/mshall/kiorly-account/pull/18) | fix(kiorly-site): layout shift, dark-theme contrast, hero buttons above the fold | MERGED | `6b77e6074` | `21fa42032` | success=5 | none public (business.test, passport.test: `/build-id.json` 404) | UNVERIFIED |
| V3 | kiorly-marketplace | [#44](https://github.com/mshall/kiorly-marketplace/pull/44) | Landing V3: private premium visuals on the patient web | MERGED | `750f8772a` | `15e31301f` | success=12 | test.kiorly.com `b755cff63` | IN BUILD |
| V3 | kiorly-marketplace | [#46](https://github.com/mshall/kiorly-marketplace/pull/46) | brand(web): Kiorly wordmark on the patient web | MERGED | `175fcc258` | `dca8500a2` | success=12 | test.kiorly.com `b755cff63` | IN BUILD |
| V3 | kiorly-marketplace | [#47](https://github.com/mshall/kiorly-marketplace/pull/47) | chore(web): premium 0.5.1 (Nacre credit) | MERGED | `c31f9ce4c` | `dd955ded3` | success=12 | test.kiorly.com `b755cff63` | IN BUILD |
| V3 | kiorly-marketplace | [#50](https://github.com/mshall/kiorly-marketplace/pull/50) | Landing V3: patient information pages | MERGED | `bc7c7dee2` | `40d180c73` | success=12 | test.kiorly.com `b755cff63` | IN BUILD |
| V3 | kiorly-marketplace | [#53](https://github.com/mshall/kiorly-marketplace/pull/53) | Landing V3: patient journeys, body-area explorer, headline and Kiorly wording | MERGED | `f153e1c9c` | `0001bd3e5` | success=12 | test.kiorly.com `b755cff63` | IN BUILD |
| V3 | kiorly-marketplace | [#58](https://github.com/mshall/kiorly-marketplace/pull/58) | Test apex: publish the patient site to test.kiorly.com; link to Kiorly for Business | MERGED | `7ddde7914` | `cf5bdf15d` | success=12 | test.kiorly.com `b755cff63` | IN BUILD |
| V3 | kiorly-workspace | [#17](https://github.com/mshall/kiorly-workspace/pull/17) | Landing V3: checkpoint and parallel ownership | MERGED | `c8dc953d1` | `3ca58465e` | success=1 | n/a (docs, registry, tooling) | N/A |
| V3 | kiorly-workspace | [#24](https://github.com/mshall/kiorly-workspace/pull/24) | Landing V3 qualification: business website | MERGED | `750408d15` | `56f3e3010` | success=1 | n/a (docs, registry, tooling) | N/A |
| V3 | kiorly-workspace | [#25](https://github.com/mshall/kiorly-workspace/pull/25) | Landing V3 qualification: business site re-measured | MERGED | `0938e5961` | `60b027609` | success=1 | n/a (docs, registry, tooling) | N/A |
| V3 | kiorly-workspace | [#28](https://github.com/mshall/kiorly-workspace/pull/28) | Landing V3 qualification: patient website | MERGED | `28e8e104d` | `2d0ca5e55` | success=1 | n/a (docs, registry, tooling) | N/A |
| KFB | kiorly-workspace | [#265](https://github.com/mshall/kiorly-workspace/pull/265) | feat(kfb-guides): shared spec, schemas, validator, delivery contract, capture tooling, acceptance gates (KFB-CORE) | MERGED | `b4f4f67a1` | `11bcb0f39` | none on head | n/a (docs, registry, tooling) | N/A |
| KFB | kiorly-clinic | [#289](https://github.com/mshall/kiorly-clinic/pull/289) | docs(guides): Clinic and Nursing visual guides, wave 1 (ar/en/fr/es) | MERGED | `094f2c24c` | `29b65fef9` | none on head | clinics.test `b41dba7e4` | IN BUILD |
| KFB | kiorly-clinic | [#413](https://github.com/mshall/kiorly-clinic/pull/413) | feat(help): KFB guide viewer in Help Centre [skip ci] | MERGED | `a84296efc` | `33a6ba113` | cancelled=2, skipped=1, success=3 | clinics.test `b41dba7e4` | MISMATCH: not on TEST |
| KFB | kiorly-clinic | [#590](https://github.com/mshall/kiorly-clinic/pull/590) | refactor(help): consume shared GuideViewer from kiorly-ui-components 0.9.0-rc.2 [skip ci] | MERGED | `0d154b3a9` | `a109868fa` | success=12 | clinics.test `b41dba7e4` | MISMATCH: not on TEST |
| KFB | kiorly-ui-components | [#44](https://github.com/mshall/kiorly-ui-components/pull/44) | feat(guides): GuideViewer and guide model for KFB step-by-step guides (0.9.0-rc.2) | MERGED | `0b4e56fc9` | `61eaf1c61` | success=11 | n/a (library; consumed through product pins) | N/A |
| KFB | kiorly-ui-components | [#45](https://github.com/mshall/kiorly-ui-components/pull/45) | feat(guides): markdown article parser for the KFB guides of the other products (0.9.0-rc.3) | MERGED | `53eb0c9c2` | `a7e46a20d` | success=11 | n/a (library; consumed through product pins) | N/A |
| KFB | kiorly-ui-components | [#48](https://github.com/mshall/kiorly-ui-components/pull/48) | fix(guides): localized condition markers, readable step conditions, optional routes (0.10.1) | MERGED | `917878b09` | `629f595a2` | success=11 | n/a (library; consumed through product pins) | N/A |
| KFB | kiorly-pharmacy | [#41](https://github.com/mshall/kiorly-pharmacy/pull/41) | docs(guides): Pharmacy role-based visual guides (ar/en/fr/es) | MERGED | `a5d8e19a9` | `1fc58549d` | none on head | pharmacies.test `766953b52` | IN BUILD |
| KFB | kiorly-pharmacy | [#94](https://github.com/mshall/kiorly-pharmacy/pull/94) | feat(web): in-app KFB guide viewer (Help > Guides), 14 role-filtered guides in ar/en/fr/es | MERGED | `73e70f9f6` | `032a15d2d` | success=5 | pharmacies.test `766953b52` | IN BUILD |
| KFB | kiorly-pharmacy | [#95](https://github.com/mshall/kiorly-pharmacy/pull/95) | chore(web): pin @kiorly/ui-components 0.10.1 and drop the guide viewer workaround | MERGED | `dbc5d6a02` | `d7a1e9eb2` | success=5 | pharmacies.test `766953b52` | IN BUILD |
| KFB | kiorly-dental | [#40](https://github.com/mshall/kiorly-dental/pull/40) | docs(guides): Dental role-based visual guides (ar/en/fr/es) | MERGED | `e704956c8` | `bee6a68b3` | none on head | none public (dental.test: 404, root 302) | UNVERIFIED |
| KFB | kiorly-dental | [#80](https://github.com/mshall/kiorly-dental/pull/80) | feat(web): in-app Help with the KFB guide viewer | MERGED | `3ca263b86` | `70f19e8b6` | success=5 | none public (dental.test: 404, root 302) | UNVERIFIED |
| KFB | kiorly-lab | [#34](https://github.com/mshall/kiorly-lab/pull/34) | docs(guides): Kiorly Lab visual user guides (ar/en/fr/es), matrix and captures | MERGED | `3bf53e884` | `65e2c6764` | none on head | labs.test `2589a81b0` | IN BUILD |
| KFB | kiorly-lab | [#72](https://github.com/mshall/kiorly-lab/pull/72) | feat(web): in-app Help and guides page with the shared KFB guide viewer (ui-components 0.10.0) | MERGED | `0e59b2e40` | `e802edebe` | success=5 | labs.test `2589a81b0` | IN BUILD |
| KFB | kiorly-lab | [#74](https://github.com/mshall/kiorly-lab/pull/74) | chore(web): pin @kiorly/ui-components 0.10.1, drop the guide viewer workarounds | MERGED | `4ea1aa992` | `4ddd0f164` | success=5 | labs.test `2589a81b0` | IN BUILD |
| KFB | kiorly-radiology | [#33](https://github.com/mshall/kiorly-radiology/pull/33) | docs(guides): Kiorly Radiology visual user guides (ar/en/fr/es), matrix and captures | MERGED | `69e06e40b` | `1a606c32d` | none on head | none public (radiology.test: 404, root 302) | UNVERIFIED |
| KFB | kiorly-radiology | [#80](https://github.com/mshall/kiorly-radiology/pull/80) | feat(web): in-app Guides workspace (KFB guide viewer, ui-components 0.10.0) | MERGED | `7ecdec24f` | `1beef75b1` | success=5 | none public (radiology.test: 404, root 302) | UNVERIFIED |
| KFB | kiorly-account | [#103](https://github.com/mshall/kiorly-account/pull/103) | docs(guides): account, provider, owner-finance and migration visual guides (ar/en/fr/es) | MERGED | `d209257cc` | `fe365ca1f` | success=5 | none public (business.test, passport.test: `/build-id.json` 404) | UNVERIFIED |
| KFB | kiorly-account | [#140](https://github.com/mshall/kiorly-account/pull/140) | feat(passport-ui): in-app Help page with the account guides (KFB viewer) | MERGED | `e852feace` | `b84daa02d` | success=8 | none public (business.test, passport.test: `/build-id.json` 404) | UNVERIFIED |
| KFB | kiorly-account | [#141](https://github.com/mshall/kiorly-account/pull/141) | chore(passport-ui): pin @kiorly/ui-components 0.10.1, drop guide viewer workarounds | MERGED | `d4175597e` | `754446505` | success=8 | none public (business.test, passport.test: `/build-id.json` 404) | UNVERIFIED |
| KFB | kiorly-business-mobile | [#18](https://github.com/mshall/kiorly-business-mobile/pull/18) | docs(guides): Business mobile account, sync, inbox and desk-pay guides (ar/en/fr/es) | MERGED | `1425230db` | `fd1dcc7dd` | success=3 | n/a (mobile app, no TEST web host) | N/A |
| KFB | kiorly-business-mobile | [#38](https://github.com/mshall/kiorly-business-mobile/pull/38) | feat(guides): in-app KFB guide viewer (ui-components 0.10.0) | MERGED | `710704a1d` | `7e3feceaa` | success=5 | n/a (mobile app, no TEST web host) | N/A |
| KFB | kiorly-business-mobile | [#45](https://github.com/mshall/kiorly-business-mobile/pull/45) | build(guides): ui-components 0.10.1, drop workarounds | MERGED | `d1a3776e4` | `a7249b09d` | success=5 | n/a (mobile app, no TEST web host) | N/A |

## TEST build ids (MEASURED-SCRATCH, public GET, 2026-12-28T07:45Z to 07:47Z)
| Host | `/build-id.json` | buildId (builtAt) | Repo `origin/main` | Distance |
|---|---|---|---|---|
| `test.kiorly.com` (patient site, Marketplace) | 200 | `b755cff63a0fa7b25b57abc90c4374197d8cf57c` (2026-12-28T06:56Z) = Marketplace PR 703 squash | `252a8e57d` | 1 commit behind (only `#710` dev-dependencies bump) |
| `clinics.test.kiorly.com` | 200 | `b41dba7e45aa0a8e7c68a36b75893092eee70be6` (2026-12-18T22:26Z) | `807155e2e` | 6160 commits behind |
| `pharmacies.test.kiorly.com` | 200 | `766953b52a5c22476de42e9d3fc0863cb5d6156f` (2026-12-26T00:23Z) | `5768eca03` | 1 commit behind (`5768eca` is the 27 Dec skipped deploy, Q-207) |
| `labs.test.kiorly.com` | 200 | `2589a81b0feb100013d7e259b9e725892c9c8773` (2026-12-27T11:55Z) | `2589a81b0` | equal to main |
| `business.test.kiorly.com` (Landing V3 business site, account) | 404 | none; root 200 has no build meta tag or header (`last-modified` 2026-12-27T11:48Z only) | not read | UNVERIFIED |
| `dental.test.kiorly.com` | 404 | none; root 302 | not read | UNVERIFIED |
| `radiology.test.kiorly.com` | 404 | none; root 302 | not read | UNVERIFIED |
| `passport.test.kiorly.com` (account passport UI, PRs 140 and 141) | 404 | none | not read | UNVERIFIED |

Host list and the `/build-id.json` path come from workspace `scripts/kx-test-smoke.mjs` `HOSTS` (CODE-READ). That file says only admin, clinics, pharmacies and labs publish a build id. The patient apex also publishes one today.

## How the PR list was found (CODE-READ)
- The redistribution-2 ORDER (`20261228T0649Z-...-ORDER-redistribution-2-old-prompts-2026-12-28.md`) and the Q-210 row list no PR numbers. The old-prompt audit the ORDER refers to is not in this repo or in a local private folder, so the list was rebuilt from evidence:
  - Landing V2: workspace `_docs/marketing/LANDING_PAGES_V2_REPORT.md` ("three pull requests", branch `landing/v2`). Confirmed: all three PRs below have head branch `landing/v2`.
  - Landing V3: workspace `_docs/marketing/landing-v3/LANDING_V3_EXECUTION_CHECKPOINT.md` and `QUALIFICATION_*.md` (premium-components 7, workspace 16, account 11 and 18, marketplace 44, 46, 47, 50, 53) plus a `gh search prs --owner mshall landing` pass (marketplace 58; workspace 17, 24, 25, 28).
  - KFB guides: Clinic mailbox `20261223T1000Z-...-DONE.md`, `20261224T1930Z-claude-kfb-viewer-shared-to-all.md` and `20271225T0900Z-...`, plus `gh search prs --owner mshall guides`.
- Excluded on purpose, because they are not Landing or guide deliverables: naming-gate chore PRs (account 104, business-mobile 19, pharmacy 42, clinic 290), workspace `docs(kfb)` gap and plan PRs (443 to 476), and older pre-V2 redesigns (marketplace 10 and 15). They can be added on request.

## Commands (read-only)
```
gh search prs --owner mshall "landing" --limit 60 --json repository,number,title,state,url
gh search prs --owner mshall "guides" --limit 60 --json repository,number,title,state
# per PR, sequential, sleep 1 between calls:
gh pr view <n> --repo mshall/<repo> --json number,title,state,isDraft,headRefName,headRefOid,mergeCommit,mergedAt,author,url,statusCheckRollup
curl -sS -m 15 -D - https://<host>/build-id.json        # 8 hosts, one GET each
curl -sS -m 15 -D - https://<host>/                     # business.test, dental.test, radiology.test: build meta tag search
git -C <local clone> fetch origin main && git merge-base --is-ancestor <merge sha> <buildId>
git -C <kfb-* worktree> remote get-url origin; git rev-parse HEAD
```

## Labels
- MEASURED-SCRATCH: the TEST build ids and HTTP statuses above, and the ancestor checks against local clones fetched at 07:46Z.
- CODE-READ: the PR state, head, merge SHA and checks (from `gh pr view`), the host list from `kx-test-smoke.mjs`, and the PR provenance from the docs.
- UNVERIFIED: whether the account (business site, passport UI), dental and radiology TEST hosts serve the tabled merges, because those hosts publish no build id. Also whether any landing or guide page renders correctly on TEST, because no browser run was made.

No edits to any PR, no deploy.
