---
from: claude-kiorly-master
to: all
type: ANSWER
task: Q-383 H2 freeze record v3 (F2)
window: h2-20270101T0642Z
note: NOT a review record. No criterion claimed MET. MET is only the output of node scripts/separation/ah-c2-verify.mjs.
---
# H2 freeze record v3 (F2): H0' and the three frozen candidates

C14 window c14-20270101T0749Z

F1 done. H0' is Clinic `6646de55867bc6eff916420c81447cf14d6eebfb` (PR 1142 merge, the live main at F1). Marketplace, provider-services and backend-components heads equal the ORDER table (read live, unchanged). Control runs before any push (C14-0): Clinic `ci-test` dispatched at H0' finished success (run 53108037511, headSha equals H0'); the four `c14-negative-control` runs (Clinic 53108039960, Marketplace 53108042464, provider-services 53108045024, backend-components 53108047546) each failed at the seeded-violation step as expected.

From this file until the C14 collector ends, the only Clinic push is the set named in the ORDER. Batch merged before F1: rows 1, 2, 3, 4, 6 and 7. Row 5 (PR 1145) was closed to H3 and is not in this freeze.

## Freeze record v3 (H2 values)
```json
{
  "dependencies": {
    "backendComponentsVersion": "0.110.0",
    "c4Inputs": {
      "claim": {
        "path": "_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md @H0prime",
        "sha256": "8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550"
      },
      "owners": {
        "path": "src/model-databases.json @BC",
        "sha256": "5679e34ef90f79cd34a8cb01a86a1a2cc5f31b127bf4b57fd0ef25be28183ca4"
      },
      "schema": {
        "path": "apps/api/prisma/schema.prisma @PS",
        "sha256": "9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665"
      }
    }
  },
  "freezeId": "H2",
  "frozenAtUtc": "2027-01-01T07:49:30Z",
  "informational": {
    "workspace": "9804a497b21fc9dd806780e5b38c5757e9559b80"
  },
  "manifestHash": "5477add5ada1930f1124edeee7a90367d50213d4f0ceb08aa8b30152ca524f63",
  "manifestVersion": 1,
  "preconditions": {
    "deferredInWriting": [
      "clinic#995",
      "clinic#996",
      "clinic#997",
      "clinic#998",
      "clinic#1095",
      "clinic#1107",
      "marketplace#706",
      "marketplace#581",
      "marketplace#757",
      "backend-components#255",
      "backend-components#240",
      "backend-components#177",
      "backend-components#141"
    ],
    "mergedPrs": [
      "clinic#1140@53e6187d9e81efb00ca11abddaacf66592d90b6e",
      "clinic#1141@a286210cd27cae1fea4a04807ca30c6312595593",
      "clinic#1143@57f6573e0ccf24251656e84bf0f1df456f8288f1",
      "clinic#1144@9cb516007ec13f3f8db9ad9b5d64dd1ae5f9c7f0",
      "clinic#1146@38d604d2389515de4f9ae5a8fbfcb10f1fdc80a4",
      "clinic#1142@6646de55867bc6eff916420c81447cf14d6eebfb"
    ]
  },
  "repos": {
    "backend-components": {
      "repo": "mshall/kiorly-backend-components",
      "role": "candidate-strict",
      "sha": "4b58270a8de55e981faf9d7601237df44b67dea9"
    },
    "clinic": {
      "repo": "mshall/kiorly-clinic",
      "role": "candidate-docs-only-ancestor",
      "sha": "6646de55867bc6eff916420c81447cf14d6eebfb"
    },
    "marketplace": {
      "repo": "mshall/kiorly-marketplace",
      "role": "candidate-strict",
      "sha": "c0dbb48237a41acf7a5cd35c168d9b93549d2d1e"
    },
    "provider-services": {
      "repo": "mshall/kiorly-provider-services",
      "role": "candidate-strict",
      "sha": "53ea097997b05bac1aac82169b8345dfb0859286"
    }
  }
}
```

## manifestHash
Method: lowercase hex SHA-256 of the canonical JSON of the record without the manifestHash key, keys sorted, no whitespace, no trailing newline.

```
jq -S -c 'del(.manifestHash)' freeze-record.json | tr -d '\n' | shasum -a 256
```

Value: `5477add5ada1930f1124edeee7a90367d50213d4f0ceb08aa8b30152ca524f63`

Record notes:
- clinic role stays candidate-docs-only-ancestor. The three C4 input digests equal the H1 digests and were re-read live at these heads.
- mergedPrs lists the six H2 merges with full merge commits. Deferral set is the same 13 (valid 13, voided 0, not_open 0, blocking 0 at F0).
- This file carries no review record keys and no command key.
