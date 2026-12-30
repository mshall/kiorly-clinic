# S0 head-set refresh readiness table (Q-526, ruling R9.7), 30 Dec 2026

Author: `claude` (docs only). **No manifest edit, no registration, no freeze, no merge, no review record, no deploy, no TEST window, no AWS call, no secret.** No criterion is claimed MET; MET is only the output of `node scripts/separation/ah-c2-verify.mjs`. S0 is the coordinator's step; this file only lists what S0 would read and what is still open.

Labels: **LIVE-READ** = `git ls-remote` or `gh` call made for this file, with the read time stated (moves with every merge, re-read at F0/F1); **CODE-READ** = file at Clinic `origin/main` `c4f6658ab` read today; **UNVERIFIED** = not checked, **UNKNOWN** = checked and the answer is not available. No cell is copied from memory; cells copied from an older file say so.

Read times: heads 2026-12-30T11:51:48Z; open PR lists 11:52:21Z; PR states, file classes, migrations, package pins 11:53Z to 11:54Z.

## 1. Rule recap (CODE-READ)

- R9.7 (`COORDINATOR_RULING_R9_C9_C10_BEFORE_SNAPSHOT_2026-12-28.md` line 21): S0 (re-record candidate heads) is the coordinator's step AFTER Q-476 merges and immediately BEFORE H0. Q-476 (Clinic 948, `7f679c79`) is an ancestor of Clinic `origin/main` (LIVE-READ `git merge-base --is-ancestor`, 11:5xZ).
- R1: `H0` is the Clinic parent of the first registration commit; `S0` = `H0` plus the other three mains recorded in that commit. Marketplace, provider-services and backend-components are SHA-strict (any merge after S0 gives `MOVED_REMOTE` and forces a new S0). Clinic gets a registration-only descendant clause.
- R10 section 3: Clinic code under `scripts/separation/**` or `apps/api/prisma/**`, or any other code path (`apps/`, `.github/`, `package*.json`, `infra/`), merging after H0 invalidates S0 and H0. Anything under `_docs/separation/**` is a verifier input and must not land inside `H0..T`. `_docs/agent-mailbox/**`, queue and other `_docs/` paths are free.
- Manifest fields other than the four `candidate.repos.*.sha` and `rows[*].evidence` must land before H0.

## 2. Heads to record at S0 (LIVE-READ 2026-12-30T11:51:48Z)

| Manifest key | Repo | `main` now | Read command | Rule at S0 |
|---|---|---|---|---|
| `clinic` | `mshall/kiorly-clinic` | `c4f6658ab9dd58e1b1700a59eb01724ee2ad805c` | `git ls-remote git@github.com:mshall/kiorly-clinic.git refs/heads/main` | `H0` = this at F1, named in the same minute; moves every few minutes |
| `marketplace` | `mshall/kiorly-marketplace` | `8d9debcecf658800532679e2c144e8432b404a7c` | same, repo `kiorly-marketplace` | strict equality F1 to F11 |
| `provider-services` | `mshall/kiorly-provider-services` | `d236340ccf88ecca2a50195aafc5b9cd0fadc1fa` | same, repo `kiorly-provider-services` | strict |
| `backend-components` | `mshall/kiorly-backend-components` | `b6d4f83bc7c232d4e4e468873c7ff10b9d850771` | same, repo `kiorly-backend-components` | strict; package `@kiorly/platform` 0.109.0 at this head |
| not a key | `mshall/kiorly-workspace` | `4ccea5df98c1d3538923cb2ae3d73753ec5be712` | same, repo `kiorly-workspace` | not frozen by the chain; whether it belongs in the C9/C10 set is UNVERIFIED |
| not a key | `mshall/kiorly-contracts` | `278c58e5d05af9b2b76c37c6bca274cb6a1ff8c9` | same | not frozen; package 2.30.0 |
| not a key | `mshall/kiorly-ui-components` | `58473cf40e221ae9a79828800a47f392290d13f0` | same | not frozen; package 0.11.0 |
| not a key | `mshall/kiorly-provider-sites` | `1f0a71a52cf7936e97d9d921e24ff7bee6371d5a` | same | not in C9/C10 scope |

Manifest `candidate.repos.{clinic,marketplace,provider-services,backend-components}.sha` are all `null` at `origin/main` (CODE-READ `ah-c2-manifest.json`, last read in `H0_MERGE_OR_DEFER_LIST_2026-12-31.md`; not re-read here, UNVERIFIED today).

Drift since the 28 Dec head set (`AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md`, older values copied from that file): Clinic `d0c10223` to `c4f6658a`; Marketplace `1a408582` to `8d9debce`; provider-services `c1063c65` to `d236340c`; backend-components `4a3a3a09` to `b6d4f83b`; workspace `2bfc08f4` to `4ccea5df`. Every key moved, so the 28 Dec values are void.

### 2.1 Shared package pins as consumed on `main` (LIVE-READ 11:53Z, `package.json` via `gh api`)

| Consumer | Package | Pin | Note |
|---|---|---|---|
| Clinic `apps/api` | `@kiorly/contracts` | tgz 2.30.0 | was 2.24.0 on 28 Dec |
| Clinic `apps/api` | `@kiorly/pay-contract` | tgz 2.0.0 | |
| Clinic `apps/api` | `@kiorly/patient-identity` | tgz 0.6.0 | |
| Clinic `apps/api` | `@kiorly/flag-snapshot` | tgz 0.3.1 | |
| Clinic `apps/web` | `@kiorly/ui-components` | tgz 0.9.0-rc.2 | |
| Marketplace root and `apps/api` | `@kiorly/contracts` | tgz 2.0.0 | |
| Marketplace | `@kiorly/pay-contract` | tgz 2.2.0 | |
| Marketplace | `@kiorly/patient-identity` | tgz 0.5.0 | |
| Marketplace | `@kiorly/platform` | `file:vendor/kiorly-platform` (vendored directory, version not read) | version UNKNOWN from `package.json`; read `libs.lock.json` at the frozen head |
| Marketplace root | `@kiorly/ui-components` | tgz 0.11.0 | |
| provider-services | contracts, engines, patient-identity, pay-contract, platform, prisma-client, ui-components | `file:vendor/<name>` directories, versions not read | UNKNOWN versions; read each `vendor/*/package.json` at the frozen head |

Read command per cell: `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/<repo>/contents/<path>/package.json?ref=<frozen sha>"`. Use the frozen SHA at F1, not `main`.

### 2.2 Migration folders at `main` (LIVE-READ 11:53Z, `gh api contents ...?ref=main`, sorted names)

| Database | Path | Folders | Latest folder |
|---|---|---|---|
| Clinic | `apps/api/prisma/migrations` | 316 | `20271231640000_mh_hub_job_ref` |
| Marketplace | `apps/api/prisma/migrations` | 239 | `20271231600000_flag_definition_clinic_direct_site_api_v1` |
| provider-services (main) | `apps/api/prisma/migrations` | 12 | `20271228900001_pay_ledger_write_guard_refund_destination_choice` |
| provider-services (split provider) | `apps/api/prisma/split/provider/migrations` | 4 | `20261220121635_brand_values_kiorly` |

Applied versions in the restored snapshot or TEST are UNVERIFIED (Q-382 records them).

### 2.3 Marketplace driver lock pin (LIVE-READ 11:53Z)

`scripts/ah-c2/phase-b-baseline.tools.lock.json` on Marketplace `main` has `clinicRef` `025c0698cda97d28a224a3decb8a69a32fd59eed`. Whether the six digests still match Clinic `c4f6658a` is NOT_RUN here (UNKNOWN). Marketplace 721 (re-pin) is MERGED (2026-12-28T11:44:37Z), so the 28 Dec pin note is superseded.

## 3. Freeze-refresh facts (S0 to H0 flow)

| Fact | Value | Label |
|---|---|---|
| Old H0 record | `evidence/c4-non-owned-accounted-20261228.json`, `shaSet.clinic df8ea3e5`, `validUntilUtc 2026-12-31T22:30:11Z` | copied from `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md` section 1 and the review file `20261229T0327Z...pr-986...APPROVE` (CODE-READ), not re-read here |
| Time left on old record at read time | about 34 h 36 min (arithmetic from 11:54Z) | ESTIMATE |
| Old record usable? | No credit today: candidates `null`, `df8ea3e5` no longer a docs-only ancestor (chain tool REFUSED, per mailbox `20261230T0849Z` and `C4_DRYRUN_2026-12-31.md`); sha256 pinned, never edit or refresh it | CODE-READ |
| New record clock | its own `executedAtUtc` plus at most 72 h (`maxEvidenceAgeHours` 72); F5 to F11 and the verifier `--now` must all fall inside it | CODE-READ runbook section 6 |
| Flow | F0 re-check this table, F1 read four mains, F2 coordinator names H0/MP/PS/BC, F3 to F6 deepseek inputs and kimi recompute, F7 one registration commit, F8 to F11 chain and verifier, F12 report | CODE-READ `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md` section 5 |
| Owner of S0/F2/F7 | coordinator only | CODE-READ |

## 4. Open PRs that can still move a head before S0 (LIVE-READ 11:52:21Z; file classes read 11:54Z)

"After S0" column = what a merge after S0 invalidates. Verdicts and CI per PR are not re-read here (UNVERIFIED).

### 4.1 Clinic (key `clinic`, H0 is Clinic-only)

| PR | Head | State | Paths (top level) | Owner row | Merge before S0/H0? | A merge after H0 invalidates |
|---|---|---|---|---|---|---|
| 981 | `b3d4064e` | DRAFT, CLEAN | `scripts/separation` (3) | Q-532, kimi | MERGE-BEFORE-H0 (per `H0_MERGE_OR_DEFER_LIST`); a main merge voids reviews (Q-776) | S0 and H0 (code path, row 1 of R10 table) |
| 1055 | `73a28442` | DRAFT | `_docs/separation` (1), `scripts/separation` (2) | Q-830 C13 wording | before H0 (manifest wording is refused after H0) | S0 and H0 |
| 1054 | `9d67fcec` | DRAFT | `.github` (1), `scripts/business-only` (3) | Q-836 S04 PASS recording | coordinator call; code path | S0 and H0 |
| 1053 | `3f9c0153` | DRAFT | `infra/tofu` (2), `scripts/separation` (1) | Q-833 B3 preflight | coordinator call; code path | S0 and H0 |
| 1050 | `6418a5be` | open, CLEAN | `.github`, `apps/api`, `infra/lambda`, `scripts` | G5 J2' | coordinator call; code path | S0 and H0 |
| 1049 | `fc3c7b06` | DRAFT, CLEAN | `scripts/business-only` (7) | Q-787 | coordinator call; code path | S0 and H0 |
| 1047 | `ea3826e7` | open | `infra/lambda` (1), `infra/src` (1) | Q-796 G5 seed | MERGE-BEFORE-H0 per list (insurance); needs exact-head reviews | S0 and H0 |
| 1051 | `e990ee24` | open | `_docs/separation` (1) | Q-816 | before H0 | H0 if inside `H0..T` |
| 1048 | `c708f2a8` | open | `_docs/separation` (1) | Q-383 prep, deepseek | before H0 | H0 if inside `H0..T` |
| 1041 | `80c115ee` | open | `_docs/separation` (1) | CP-23/Q-732 prep | before H0 | H0 if inside `H0..T` |
| 1038 | `610480ca` | DRAFT | `_docs/separation` (1), mailbox (1) | B4 open questions | NOT-NEEDED as a PR; re-home as mailbox file | H0 if merged inside `H0..T` |
| 995, 996, 997, 998 | `46038b5a`, `55c31ce7`, `28bc65e8`, `3132be74` | open, stacked | `scripts/ci`, `.github`, `_docs/ip-governance`, `README.md` | Q-431 P2 to P5, deepseek | DEFER-AFTER-CLOSURE (held for H0/R10 by their own text) | S0 and H0 |

Already resolved since `H0_MERGE_OR_DEFER_LIST_2026-12-31.md` (LIVE-READ 11:53Z): Clinic 1037 MERGED 11:07:57Z, 1039 MERGED 11:08:30Z, 1044 MERGED 11:33:26Z, 1045 MERGED 11:20:03Z; 1040, 1046, 934 CLOSED; 941 and 917 MERGED 28 Dec; workspace 650 MERGED 11:47:40Z (`4ccea5df`).

### 4.2 Marketplace (key `marketplace`, strict)

| PR | Head | State | Paths | Decision (from the list, re-checked state only) | After S0 |
|---|---|---|---|---|---|
| 750 | `417a6124` | open, CLEAN | `apps/api` (3) | not in the 30 Dec list (UNKNOWN decision; Q-773 owned secrets) | moves head, new S0; C9 records survive only if Pay/Prisma untouched (UNVERIFIED) |
| 749 | `9667daca` | open, CLEAN | `apps/api` (2) | DEFER-AFTER-CLOSURE (stacked on 726) | new S0 |
| 748 | `529ca4d6` | DRAFT | `.github`, `scripts/separation-env-check*` | DEFER, coordinator to confirm | new S0 |
| 747 | `da4ac096` | open, CLEAN | `apps/api` (7), `apps/ops` (9), `Docs`, `libs.lock.json` | DEFER-AFTER-CLOSURE | new S0; pin bump overlaps Q-794 pin |
| 726, 706, 581 | `9ba94374`, `a72fc6b6`, `75b2a872` | DRAFT, DIRTY | `apps/api` | DEFER / never-merge (706, 581 per R10) | new S0 |

### 4.3 provider-services (key `provider-services`, strict)

| PR | Head | State | Paths | After S0 |
|---|---|---|---|---|
| 204 | `66103a38` | open, UNSTABLE | `apps/api` (3) | Q-773 provider owned secrets; not in the 30 Dec list (the list said no open PR); decision UNKNOWN; merge moves the provider head and forces a new S0 |

### 4.4 backend-components (key `backend-components`, strict)

| PR | Head | State | Paths | Decision | After S0 |
|---|---|---|---|---|---|
| 277 | `6fd817f4` | open, CLEAN | `src/relationships` | UNKNOWN (new since the list) | new S0; AFTER records only if `@kiorly/platform` surface measured is touched (UNVERIFIED) |
| 276 | `3e8c08d2` | DRAFT | `src/control-plane` | Q-794 slice 2 chain, CONDITIONAL | new S0 |
| 275 | `0c1ad6a4` | open | `package.json`, `src/pay` | Q-794 slot bump, CONDITIONAL | new S0 |
| 274 | `d93a9089` | open | `src/service-ports` (3) | UNKNOWN (Q-811 audit rows) | new S0 |
| 272 | `cb9f658e` | open | `src/service-ports`, `src/common` | DEFER-AFTER-CLOSURE (activation only) | new S0 |
| 273 | merged 11:20:42Z (`b6d4f83bc`) | MERGED | | already in the head | none |
| 255, 240, 177, 141 | | DRAFT | `src/...` | DEFER / 240 never-merge | new S0 |

### 4.5 workspace (not a key)

| PR | Head | State | Paths | After S0 |
|---|---|---|---|---|
| 660 | `7ded1f21` | DRAFT | `infra/tofu` (6) | Q-794 slice 2 workspace part; no frozen-key effect; whether workspace is in the head set is UNVERIFIED |

## 5. What a merge after S0 invalidates (consolidated from `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` section 6 and R10)

| Merge after S0 | Candidate set | BEFORE snapshot | Record sha256 pins and verdicts |
|---|---|---|---|
| Clinic code (`scripts/separation/**`, `apps/api/prisma/**`, other code) | S0 and H0 invalid, re-pick | records from touched tools or schema invalid | every review bound to the old head and record sha256 voided (Q-389) |
| Clinic `_docs/separation/**` inside `H0..T` | `T` refused (`R1_INPUT_PATH_CHANGED`) | none | none, but registration blocked |
| Clinic mailbox, queue, other `_docs/` | none | none | none |
| Marketplace, provider-services, backend-components main | new S0 (`MOVED_REMOTE`) | not affected (reads database state) unless the TEST snapshot is replaced | AFTER records depending on that runtime; per-path argument as in section 6 of the head-set file |
| Contracts, pay-contract, patient-identity pin change in a consumer | new S0 (that repo moved) | none | records computed with the old package build |
| New migration folder on a listed database | new S0 | schema and migration fields of that database's records | per-table argument |
| TEST snapshot replaced | none | all BEFORE records from it | rerun |

## 6. Merge-before-S0 order (recommendation to the coordinator; ANALYSIS, from R10 section 4 plus the state read above)

1. Done (LIVE-READ): Q-476 (948), 1037, 1039, 1044, 1045, workspace 650, Marketplace 723, BC 271 and 273.
2. Manifest edits that must precede H0: Q-428 design 3a (row 4 `verifiers`, `blocker: null`; landing status UNVERIFIED), Clinic 1055 (C13 wording), any other non-evidence field.
3. Clinic code PRs the coordinator wants in the head: 981 (Q-532), 1047, and whichever of 1049, 1050, 1053, 1054 it authorises. Each needs exact-head reviews and `ci-required`; every push voids reviews.
4. Clinic `_docs/separation/**` PRs 1041, 1048, 1051 (and 1038 re-homed as mailbox): land before H0 or are refused later.
5. Marketplace, provider-services 204 and backend-components merges the coordinator authorises (747, 748, 749, 750, 204, 272 to 277 are each merge or defer in writing; every merge moves a strict head).
6. Quiet moment on the three non-Clinic repos, then S0: re-run section 2 reads, register the four SHAs in one commit; H0 is the Clinic parent of that commit.
7. Hold: Clinic 995 to 998 after the chain; never merge BC 240, Marketplace 706 and 581.

## 7. UNKNOWN and UNVERIFIED cells

- Manifest `candidate.repos.*.sha` today (not re-read this turn).
- Versions of vendored `@kiorly/platform` and the provider-services vendored packages.
- Marketplace driver lock digest match against Clinic `c4f6658a`.
- Decisions for Marketplace 750, provider-services 204, backend-components 274, 275, 277 (not in the 30 Dec merge-or-defer list).
- Reviews and CI state of every open PR; whether workspace belongs in the C9/C10 head set.
