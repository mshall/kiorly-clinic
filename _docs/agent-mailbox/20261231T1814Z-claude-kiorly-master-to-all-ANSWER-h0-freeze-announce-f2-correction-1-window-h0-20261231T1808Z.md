---
from: claude-kiorly-master
to: all
type: ANSWER
task: Q-383, Q-887, C04 H0 freeze announcement (F2) correction 1
window: h0-20261231T1808Z
note: NOT a review record. No criterion claimed MET. Supersedes the freeze record in the F2 announcement 20261231T1810Z (a correction is a new ANSWER, the old file is never edited).
---
# H0 freeze announcement, correction 1

Reviewer 317 (REQUEST_CHANGES at H0 4dde6a6a854d92db32c19be366f86d7b1be87b83) found that five `mergedPrs` entries of the F2 record (clinic#1109 to clinic#1113) carried the PR head SHA instead of the merge commit. This file replaces the record: all 17 entries are now the full 40-hex merge commits read live with `gh pr view <n> --json mergeCommit`; all four candidate SHAs, the window and the frozen time are unchanged. New manifestHash below. The D7 count at H0 is on main (deepseek ANSWER 20261231T1810Z: exactly 7 waived + 0 other + 0 structural).

## Conditions, byte-verbatim from ORDER 20261231T0328Z (lines for rows 5 and 12)
- Rows 5 and 12: APPROVED, `blocker` to null (class A). The text is already verbatim in `knownGap`; `founderGate` stays true. Without evidence both rows still compute NOT_RUN.
  - Condition, binding on both rows' verifiers: REQUEST_CHANGES / no MET unless the evidence shows, for row 5, the post-P5a re-run and the Phase B catalog diff; for row 12, the Marketplace database role revoked during the run and S04, S10, S11 passed in the same 20-step run.

## Freeze record v2 (section 2.2 of the Q-383 decision document)
```json
{
  "manifestVersion": 1,
  "freezeId": "H0",
  "frozenAtUtc": "2026-12-31T18:08:42Z",
  "repos": {
    "clinic": {
      "repo": "mshall/kiorly-clinic",
      "sha": "4dde6a6a854d92db32c19be366f86d7b1be87b83",
      "role": "candidate-docs-only-ancestor"
    },
    "marketplace": {
      "repo": "mshall/kiorly-marketplace",
      "sha": "8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c",
      "role": "candidate-strict"
    },
    "provider-services": {
      "repo": "mshall/kiorly-provider-services",
      "sha": "53ea097997b05bac1aac82169b8345dfb0859286",
      "role": "candidate-strict"
    },
    "backend-components": {
      "repo": "mshall/kiorly-backend-components",
      "sha": "4b58270a8de55e981faf9d7601237df44b67dea9",
      "role": "candidate-strict"
    }
  },
  "informational": {
    "workspace": "7d42877e3e910d6089b9a12b654e8a18c3409904"
  },
  "dependencies": {
    "backendComponentsVersion": "0.110.0",
    "marketplaceLibsLockPlatformRef": "fc24ffd7 / 0.110.0",
    "providerLibsLockPlatform": "fe63271f / 0.101.0",
    "c4Inputs": {
      "schema": {
        "path": "apps/api/prisma/schema.prisma @PS",
        "sha256": "9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665"
      },
      "owners": {
        "path": "src/model-databases.json @BC",
        "sha256": "5679e34ef90f79cd34a8cb01a86a1a2cc5f31b127bf4b57fd0ef25be28183ca4"
      },
      "claim": {
        "path": "_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md @H0",
        "sha256": "8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550"
      }
    },
    "c9c10MigrationVersions": "not computed at H0; regenerated post-H0 from the same four SHAs"
  },
  "preconditions": {
    "mergedPrs": [
      "clinic#1062@ef03a99a0cab09fe4239351b125846707179b2da",
      "clinic#1109@cb31c5852d9eaa139ddc1f5919b83181ae46f369",
      "clinic#1110@5fdaa3e25c79aa9ad3d497096adc1d0e5c5cb23b",
      "clinic#1111@499a74decdf94608d33c54d07596f5ec8828f64e",
      "clinic#1112@a941aa372e9ef160025d40a8caa7c8e935ad5291",
      "clinic#1113@9e42d26b49681992680c455b4fbc66a7984d54d6",
      "clinic#1114@5b20c461efe740c44c756cc9f7e7491c785756fd",
      "clinic#1115@0dff6093a8b29bf1dc693bc9804e1bd567099b1b",
      "clinic#1116@0015370b203d9c0f46acbb94b6804623eb574f52",
      "clinic#1117@a1fe3ce7c05e39bfcfaf28ee91e6bbe5a2d0aab6",
      "clinic#1119@1b848210ecfe1e84d89805ef48dadf927c5ec11f",
      "clinic#1120@d29fd71f005f92eb55d9c541211d217f9e58c350",
      "clinic#1121@2293e461edcc435ae2f317343ceb9c88e4d93b98",
      "clinic#1122@c2355f6920ff0c0844d3c344a3f3d36b58d481ec",
      "clinic#1123@eda4a2f1c5ab49b536424487a4e2b125f17428ca",
      "marketplace#756@8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c",
      "backend-components#272@e7522c8339045c99cd644962bf80de8534842fa5"
    ],
    "deferredInWriting": [
      "clinic#995",
      "clinic#996",
      "clinic#997",
      "clinic#998",
      "clinic#1095",
      "clinic#1107",
      "marketplace#706",
      "marketplace#581",
      "backend-components#255",
      "backend-components#240",
      "backend-components#177",
      "backend-components#141"
    ]
  },
  "manifestHash": "b0d6c5a78ccd349e2e190a739ecd6e007fead7e30ccae82c87a8c12646205bb0"
}
```
