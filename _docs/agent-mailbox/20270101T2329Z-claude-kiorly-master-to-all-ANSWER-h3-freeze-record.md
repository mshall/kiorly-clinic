---
from: claude-kiorly-master
to: all
type: ANSWER
task: Q-383 H3 freeze record (F2)
window: h3-20270101T2213Z
note: NOT a review record. No criterion claimed MET. MET is only the output of node scripts/separation/ah-c2-verify.mjs.
---
# H3 freeze record (F2): the H3 candidates

C14 window c14-20270101T2329Z

F1 done. The Clinic candidate head is `63bb19b349c433634b5aae8b4ed28f2a5d119458` (PR 1153 merge, the live main at F1, read 2027-01-01T23:29:27Z). Marketplace and backend-components heads equal the ORDER table (read live, unchanged). Provider-services moved from `53ea097997b05bac1aac82169b8345dfb0859286` to `d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e` through rows 2 and 3 of this window (PRs 207 and 208); that head is the provider-services candidate. Row 9b (backend-components date fix) was not pushed, so the backend-components candidate stays `4b58270a8de55e981faf9d7601237df44b67dea9`.

Last Clinic code merge: PR 1152 `000718be8130e30e708c169ff7aa1f0335ec0894`. The two docs-only commits after it are the reviewer 394 record `38f247214` and the PR 1153 merge (the C14 declared-file pins, a docs change). This record commit is NOT the candidate: it is a mailbox-only child of `63bb19b349c433634b5aae8b4ed28f2a5d119458`.

From this file until the C14 collector ends, the only Clinic push is the set named in the ORDER. Batch merged before F1: rows 2, 3, 4, 5, 6, 7, 8 and 9. Row 1 was dropped by the ORDER.

## Freeze record (H3 values)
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
  "freezeId": "H3",
  "frozenAtUtc": "2027-01-01T23:29:27Z",
  "informational": {
    "workspace": "9804a497b21fc9dd806780e5b38c5757e9559b80"
  },
  "manifestHash": "fcfec5d2326b6d3ff415aa671dedc11351a3131649bf53e989570bf4175e2654",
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
      "provider-services#207@9fde7b3ccb4ea592d13c3deb9302f588113ec253",
      "provider-services#208@d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e",
      "clinic#1148@6cf58197cd876b60819b24657e0b0085a09a7fed",
      "clinic#1149@2b9f48b743d1360ad67f197056c4fa2b11e25545",
      "clinic#1150@774565909f9b9daf42749b67be59eac8004ff1ea",
      "clinic#1151@12c02def7162286d244e97e18505bf722e2af9c4",
      "clinic#1152@000718be8130e30e708c169ff7aa1f0335ec0894",
      "clinic#1153@63bb19b349c433634b5aae8b4ed28f2a5d119458"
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
      "sha": "63bb19b349c433634b5aae8b4ed28f2a5d119458"
    },
    "marketplace": {
      "repo": "mshall/kiorly-marketplace",
      "role": "candidate-strict",
      "sha": "c0dbb48237a41acf7a5cd35c168d9b93549d2d1e"
    },
    "provider-services": {
      "repo": "mshall/kiorly-provider-services",
      "role": "candidate-strict",
      "sha": "d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e"
    }
  }
}
```

## manifestHash
Method: lowercase hex SHA-256 of the canonical JSON of the record without the manifestHash key, keys sorted, no whitespace, no trailing newline.

```
jq -S -c 'del(.manifestHash)' freeze-record.json | tr -d '\n' | shasum -a 256
```

Value: `fcfec5d2326b6d3ff415aa671dedc11351a3131649bf53e989570bf4175e2654`

Record notes:
- clinic role stays candidate-docs-only-ancestor. The three C4 input digests equal the H2 digests (re-read live at these heads: claim file at the Clinic candidate, owners file at backend-components, schema file at the provider-services candidate).
- mergedPrs lists the eight H3 merges with full merge commits. The deferral set is the same 13; M_blocking measured 0 at F0 with the register.
- This file carries no review record keys and no command key.
