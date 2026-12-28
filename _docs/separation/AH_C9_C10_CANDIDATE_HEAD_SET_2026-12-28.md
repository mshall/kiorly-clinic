# AH-C2 C9 / C10 candidate head set (Q-383), 28 Dec 2026

Status: DOCS ONLY, PROPOSAL to the coordinator, who registers the `candidate.repos.*.sha` values in the manifest. No measurement, no deploy, no database call, no manifest edit. **C9 and C10 stay NOT MET**; MET is only the output of `node scripts/separation/ah-c2-verify.mjs` after independent review. Authority for the scope: `_docs/agent-mailbox/20261228T1105Z-claude-coordinator-to-kimi-deepseek-cursor-ANSWER-founder-c9-c10-loopback-and-freeze.md` section 1 point 4 (freeze ONLY the exact candidate SHAs taking part in separation verification; no repo-wide freeze, no agent suspended; others keep working on separate branches).

Note on the file name: queue row Q-383 names `CANDIDATE_HEAD_SET_C9_C10_<date>.md`; this file uses the name given in the task brief. Coordinator may rename.

## 1. How the values were read

- Heads: `git ls-remote git@github.com:mshall/<repo>.git refs/heads/main` on 28 Dec 2026 (label `CODE-READ`, moves with every merge).
- Package versions: `package.json` and `package-lock.json` of the pinned commit, or `gh api contents` read for repos with no local checkout (read only).
- Migration folder names: sorted listing at the pinned commit (lexicographic = timestamp order).
- Existing tool: `scripts/separation/c13-heads.mjs` resolves refs from local git only and refuses placeholders; it takes `--spec repo=dir:ref` and writes heads for `restore-evidence.mjs`. It covers the three row 13 repos (clinic, marketplace, provider-services). Backend-components has no checkout here, so its SHA below comes from `ls-remote` only. Not run by this row.

## 2. Candidate head table (origin/main, 28 Dec 2026)

| Manifest key | Repo | origin/main SHA | Role in C9/C10 | Label |
|---|---|---|---|---|
| `clinic` | `mshall/kiorly-clinic` | `d0c10223cac6c82e0f6a1470fcfff3d99f45a201` | verification tools (`scripts/separation/*`), manifest, Clinic Prisma schema | CODE-READ |
| `marketplace` | `mshall/kiorly-marketplace` | `1a40858258c774111e0068ef988e828cb57c6342` | Pay owner, Marketplace driver (`scripts/ah-c2`), Marketplace Prisma schema | CODE-READ |
| `provider-services` | `mshall/kiorly-provider-services` | `c1063c65bc7c768447a2b4a626d62176a2cecfae` | provider-side database (identity and provider data) | CODE-READ |
| `backend-components` | `mshall/kiorly-backend-components` | `4a3a3a095c5a61144e478123e9387636a9a637ef` | shared backend package (`@kiorly/platform` 0.88.0 at this SHA) | CODE-READ |
| (not a manifest key) | `mshall/kiorly-contracts` | `7b1292e58f26cf895f4d9dc869ef2cfe7f481539` | contracts source; package version 2.29.0 at this SHA | CODE-READ |
| (not a manifest key) | `mshall/kiorly-workspace` | `2bfc08f45a2e3376c2195b21c9be8ae770ceca6c` | traceability and registries only; not imported by the measurement tools | CODE-READ, relevance UNVERIFIED |
| (not a manifest key) | `mshall/kiorly-ui-components` | `2f2ad35c30f8c259bcee03c12b07e66a4bf7cb19` | version 0.11.0 at this SHA; C9/C10 tools read databases, no UI import found | NOT_IN_SCOPE unless a later row shows an import (UNVERIFIED) |
| (not a manifest key) | `mshall/kiorly-provider-sites` | `3cb372dcf178629cd4037dcf5107b9370f5a14ab` | not part of C9/C10 scope | NOT_IN_SCOPE (listed for completeness) |

Manifest today: `candidate.repos.{clinic,marketplace,provider-services,backend-components}.sha` are all `null` (CODE-READ in `_docs/separation/ah-c2-manifest.json`). Proposed values for the coordinator to register are the first four rows above, **at the moment the first measurement starts**; re-read `ls-remote` immediately before registering because every merge moves them.

## 3. Pinned shared packages (as consumed, not as published)

| Consumer | Package | Pinned version | Label |
|---|---|---|---|
| Clinic `apps/api` | `@kiorly/contracts` | `file:vendor/kiorly-contracts-2.24.0.tgz` (lock: 2.24.0) | CODE-READ |
| Clinic `apps/api` | `@kiorly/pay-contract` | `2.0.0` tgz | CODE-READ |
| Clinic `apps/api` | `@kiorly/patient-identity` | `0.6.0` tgz | CODE-READ |
| Clinic `apps/api` | `@kiorly/flag-snapshot` | `0.3.1` tgz | CODE-READ |
| Clinic `apps/web` | `@kiorly/ui-components` | `0.9.0-rc.2` tgz | CODE-READ |
| Marketplace root | `@kiorly/contracts` | `2.0.0` tgz | CODE-READ |
| Marketplace root | `@kiorly/pay-contract` | `2.2.0` tgz | CODE-READ |
| Marketplace root | `@kiorly/patient-identity` | `0.5.0` tgz | CODE-READ |
| Marketplace root | `@kiorly/platform` | `file:vendor/kiorly-platform` (vendored directory) | CODE-READ |
| Marketplace root | `@kiorly/ui-components` | `0.11.0` tgz | CODE-READ |
| Provider services | shared packages | UNVERIFIED (package.json not read) | UNVERIFIED |

Observation (not a finding of fault): the two products pin different contract and pay-contract versions (Clinic contracts 2.24.0 and pay-contract 2.0.0; Marketplace contracts 2.0.0 and pay-contract 2.2.0). The source repo head carries contracts 2.29.0. Whether any C9/C10 record depends on that spread is UNVERIFIED.

## 4. Migration versions (latest folder name per database)

| Database | Location at the pinned SHA | Latest migration folder | Count | Label |
|---|---|---|---|---|
| Clinic | `apps/api/prisma/migrations` | `20271231550000_accounting_period_engine` | 315 folders (316 entries with lock file) | CODE-READ |
| Marketplace | `apps/api/prisma/migrations` | `20271231421000_p12_26_growth_sql_outbox` | 236 folders | CODE-READ |
| Provider services (main) | `apps/api/prisma/migrations` | `20271228900001_pay_ledger_write_guard_refund_destination_choice` | 12 folders | CODE-READ |
| Provider services (split provider) | `apps/api/prisma/split/provider/migrations` | `20261220121635_brand_values_kiorly` | 4 folders | CODE-READ |

These are the migration files at the candidate commits. The migration versions **applied** in the restored snapshot or in AWS TEST are UNVERIFIED until Q-382 records them per database.

## 5. Marketplace driver lock pin

- File: `scripts/ah-c2/phase-b-baseline.tools.lock.json` at Marketplace main `1a408582`, `clinicRef` = `bec32f249755177db216ea18ac740f52cbc0cb0c` (CODE-READ). It pins six tool digests; a newer Clinic commit is accepted only while all six still match.
- Candidate Clinic head `d0c10223` is not `bec32f24`. Per the ruling, `verify-tools` exited 1 against the then-current Clinic; whether it exits 0 against `d0c10223` is UNVERIFIED and NOT_RUN here (Q-390).
- Open Marketplace PR 721 "re-pin Phase B baseline driver lock to current Clinic tools" is OPEN with head `d8f1a5ab5cbe847f6f3bc376ad7509ce0573538c` (read from the PR, CODE-READ; mailbox records an APPROVE at that head). Not merged, so the pin above is the live one. If PR 721 merges it changes the Marketplace head (row `marketplace`) and the pin; see the invalidation rule.

## 6. INVALIDATION RULE

Scope: this set applies to C9 and C10 verification only. Other work continues on separate branches. A change that is not on a listed main head, or that touches nothing listed below, invalidates nothing.

| Change after the head set is registered | Evidence invalidated | Evidence kept only with written equivalence argument |
|---|---|---|
| Clinic head moves and the diff touches `scripts/separation/*` (any measurement, record, converter, guard or verifier tool), `ah-c2-manifest.json`, or `apps/api/prisma/**` | all BEFORE and AFTER records produced by the touched tool or against the touched schema, and every review bound to the old head and record sha256 (Q-389) | records from tools whose six digests and inputs are byte-identical; argument must list the tool paths and their sha256 before and after |
| Clinic head moves with a diff outside those paths (docs, mailbox, queue, unrelated apps) | none | not required; record the new head in the evidence note |
| Marketplace head moves and the diff touches `scripts/ah-c2/**`, the lock file, `apps/api/prisma/**`, or Pay ledger, refund, payout or idempotency code | C9 BEFORE and AFTER records and the AFTER runtime proof on the Pay side | C9 records if the diff is shown not to touch the ledger tables or the driver, with the file list |
| Marketplace PR 721 merges (lock re-pin only) | path A driver run evidence taken at the old pin | records taken via path B (Clinic tools directly) if the six tool digests are unchanged |
| Provider-services head moves and the diff touches `apps/api/prisma/**` (including `split/provider`) or identity, consent or tenant-membership code | C10 BEFORE and AFTER records | C10 records if the diff is shown not to touch identity, consent or membership relations |
| `backend-components` head moves and the diff touches the `@kiorly/platform` surface the measured services import (identity, consent, ledger, outbox) | AFTER records that depend on that runtime; BEFORE snapshot records are not affected (they read database state) | AFTER records if the changed files are listed and shown unused by the measured path |
| `@kiorly/contracts`, `@kiorly/pay-contract` or `@kiorly/patient-identity` version pin changes in a consumer, or contracts head changes the exported identity or ledger types | records computed with the old package build | records if the changed exports are shown unused by the measurement |
| A new migration folder appears on any listed database (section 4) | the schema and migration version fields of every record for that database, and any AFTER comparison across the new migration | BEFORE data digests if the migration is additive and the comparison lists are unaffected, argued per table |
| The TEST snapshot (Q-381, Q-382) is replaced or its sha256 differs | every BEFORE record from that snapshot | none; rerun |
| ui-components, workspace, provider-sites head moves | none (not in scope) unless a later row shows the verification imports them, then treat as the package row above | |

Rules for any rerun or keep decision:

1. State the head set (four SHAs plus the sha256 of the evidence record) on every record and review; mismatch means the record is not evidence for the new set.
2. "Kept" evidence needs a written equivalence argument in the evidence note, naming files, digests and the reviewer; absence of the argument means rerun.
3. An AFTER record taken against a different head set than its BEFORE record is not comparable; rerun the BEFORE too unless the BEFORE is kept by argument.
4. If any candidate SHA changed since this record, Q-388 says so in its AFTER records.

## 7. What is not claimed

No MET claim, no measurement, no TEST or AWS access, no manifest change, no deploy, no real data read. Items marked UNVERIFIED stay open: provider-services shared packages, applied migration versions, `verify-tools` result on `d0c10223`, relevance of workspace and ui-components.
