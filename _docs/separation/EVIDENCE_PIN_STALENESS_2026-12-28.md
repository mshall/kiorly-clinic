# Evidence-pin staleness report

Read-only report for `_docs/separation/evidence/*.json`. For every record it recomputes the SHA-256 of each pinned file (an object carrying `file` and `sha256`, such as each `inputs.*` entry or `acceptedRecord`) and lists the recorded command lines.

No recorded command is re-run by this report. Every record is therefore labelled `UNVERIFIED`: a `MATCH` pin only says the pinned bytes still equal the recorded hash, not that the recorded result still holds.

## Records

| Record | Criterion | Pin checks | Label | Recorded command lines (not re-run) |
| --- | --- | --- | --- | --- |
| c4-non-owned-accounted.json | 4 | 4/4 MATCH | UNVERIFIED | `node scripts/separation/ah-c2-c4-independent.mjs --schema <provider-services apps/api/prisma/schema.prisma @2d21d97336a352b860d58681de7e41b1392437da> --owners <backend-components src/model-databases.json @5d2df9c495b41a3902461b71faa45b286cbf2222> --claimed <clinic _docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md @0a764dbd>` |
| c7-fresh-install-upgrade.json | 7 | 2/2 MATCH | UNVERIFIED | `Provider: DATABASE_URL=<scratch postgres:18.7 db c7run1..3, loopback 55681> npx prisma7 migrate deploy (apps/api), then node scripts/migrate-diff-gate.mjs (3 runs, 3 fresh databases); Marketplace and kernel: node apps/api/scripts/data-split-baseline.mjs scratch marketplace, and scratch platform (own postgres:16 container, removed on exit)` |

## Pin checks

| Record | Input | Repo | Pinned file | Expected sha256 | Observed sha256 | Status |
| --- | --- | --- | --- | --- | --- | --- |
| c4-non-owned-accounted.json | inputs.provider-services | provider-services | apps/api/prisma/schema.prisma | `ebe0d0c68623944da90fccdc0edbf42b688a3dd5d89f1cc6fd800a4381e01aef` | `ebe0d0c68623944da90fccdc0edbf42b688a3dd5d89f1cc6fd800a4381e01aef` | MATCH |
| c4-non-owned-accounted.json | inputs.backend-components | backend-components | src/model-databases.json | `9c2a06bda25bb4b38583c97cfbd19fa3dacf11106d97cf08ad821d15022a8945` | `9c2a06bda25bb4b38583c97cfbd19fa3dacf11106d97cf08ad821d15022a8945` | MATCH |
| c4-non-owned-accounted.json | inputs.clinic-claimed-table | clinic | _docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md | `8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550` | `8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550` | MATCH |
| c4-non-owned-accounted.json | acceptedRecord | clinic | _docs/agent-mailbox/20261228T1730Z-claude-coordinator-to-cursor-kimi-deepseek-ANSWER-ah-c2-criterion-4-record-accepted.md | `8b8f19a0ad7dc35fca0649279d82aa694dcec0b5ef7cf380cd7fc34e6b9f8591` | `8b8f19a0ad7dc35fca0649279d82aa694dcec0b5ef7cf380cd7fc34e6b9f8591` | MATCH |
| c7-fresh-install-upgrade.json | inputs.marketplace-drift-allowlist | marketplace | apps/api/prisma/split/baseline/marketplace.drift-allowlist.json | `c37acb3482ea668f25c6c98697cd31f6ef19a004739d137b0f4747f3d75939c0` | `c37acb3482ea668f25c6c98697cd31f6ef19a004739d137b0f4747f3d75939c0` | MATCH |
| c7-fresh-install-upgrade.json | inputs.kernel-drift-allowlist | marketplace | apps/api/prisma/split/baseline/platform.drift-allowlist.json | `8db21f5b9b1107ab46c11eca4518d44733c0c665d2611ff43edb3ce74026e0ed` | `8db21f5b9b1107ab46c11eca4518d44733c0c665d2611ff43edb3ce74026e0ed` | MATCH |

## Status key

- `MATCH`: the recomputed SHA-256 of the pinned file equals the recorded `sha256`.
- `MISMATCH`: the file exists and its recomputed SHA-256 differs from the recorded `sha256`.
- `MISSING`: the owning repo is known and supplied, but the pinned file is absent.
- `UNRESOLVED_REPO`: the owning repo is not supplied, or no supplied repo contains the unpinned-by-name file.
- `AMBIGUOUS_REPO`: the same relative file exists in more than one supplied repo and no repo could be named.
- `INVALID_PATH`, `INVALID_SHA256`, `UNREADABLE`: the pin cannot be checked safely; the path is outside its repo or absolute, the recorded hash is not 64 lowercase hex, or the file cannot be read.
- `UNCHECKED (INVALID_RECORD)`: the evidence file is not valid JSON or not a JSON object.

## Label

`UNVERIFIED` on every record: this script hashes pinned files and prints recorded command lines only. It executes none of those commands and gives no verdict. A record's own `kind`, `overallResult`, `label` or `notes` fields cannot change the label.
