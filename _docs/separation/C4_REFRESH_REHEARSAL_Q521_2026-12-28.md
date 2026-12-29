# AH-C2 criterion 4 refresh rehearsal (Q-521, 2026-12-28)

Read-only rehearsal before the record pinned at `423f19c9` expires (`validUntilUtc` 2026-12-30T15:31:37Z). Author: deepseek (Q-521). Labels: **MEASURED-SCRATCH** (tool runs on scratch inputs), **CODE-READ**. Nothing registered, no manifest write, no evidence record written, no MET claim. Criterion 4 stays NOT MET.

## 1. Verdict

| Question | Answer |
|---|---|
| Does the pinned record still reproduce on its pinned inputs? | Yes. `278` schema models, `126` owned, `152` non-owned, `0` unmapped, `152` claimed rows, `0` rows without expiry, diff `152/0/0`, both digests `fa0b8bc9...5b53a`; with the published Moonshot record the tool prints `ELIGIBLE_FOR_COORDINATOR`, rc 0 (never MET). |
| Does current `origin/main` reproduce it? | **No.** The tool prints `NOT_MET`, rc 1: `4 schema model(s) missing from the owner map`. |
| What moved? | provider-services `schema.prisma` sha256 `ebe0d0c6...` -> `9941ec24...` (commit `f30ce415b28b`, 2026-12-27T19:12:20Z, PR #66): `+4` models (`CommercialOffer`, `CommercialOfferDecision`, `CommercialOfferException`, `CommercialOfferIdempotency`). Schema models `278 -> 282`; unmapped `0 -> 4`. Owned `126`, non-owned `152` and its digest, claimed rows `152`, rows without expiry `0`, diff `152/0/0` are all **unchanged**. None of the 4 new models is in the owner map or in the V3.1 table. |
| Record expiry | `2026-12-30T15:31:37Z`, about 44 h 51 min remaining at measurement (2026-12-28T18:40Z). |
| Evaluator on the measured main | `node scripts/separation/ah-c2-verify.mjs`: C04 `BLOCKED` `BLOCKER_RECORDED`; `metOf14 0`; `VERDICT: NO_GO`, rc 1. |

## 2. Inputs read (scratch checkouts, no shared working tree edited)

Window: 2026-12-28T18:37:34Z to 18:40:00Z. Scratch clones were fresh depth-1, blob-filtered, sparse checkouts of each remote `main`; the Clinic generator and table were read from a scratch worktree at Clinic `origin/main` `919431ef3` (the Q-521 claim commit). The script and table bytes are identical at the later main heads read while writing this note (`fe006fda4`, `4825a1323`): `git diff --stat 919431ef3..origin/main -- scripts/separation/ah-c2-c4-independent.mjs ...V3-1...md` is empty, sha256 below.

| Repo | C4 role | Commit read | Commit time (UTC) | File | sha256 | vs pin |
|---|---|---|---|---|---|---|
| clinic | generator | `919431ef38609b3b0145f4755ab041164b7945d4` (main moved to `fe006fda4`, `4825a1323` during the hour; same bytes) | 2026-12-28T18:37:02Z | `scripts/separation/ah-c2-c4-independent.mjs` | `d34f25bf843c313676b21d852b6897c5dd13d47160c35c755e8f882ff5a2dd44` | equal at `423f19c9`; 0 commits touch it since |
| clinic | claimed table | same | same | `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` | `8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550` | equal at `0a764dbd`; 0 commits touch it since |
| provider-services | service schema | `d1eb4b31f2558e1fd5885af88f80044fd2404230` (observed at 18:37:34Z; `c1063c65` at 18:35Z, same schema hash) | 2026-12-28T18:37:27Z | `apps/api/prisma/schema.prisma` | `9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665` | **CHANGED** from pinned `2d21d973` sha256 `ebe0d0c68623944da90fccdc0edbf42b688a3dd5d89f1cc6fd800a4381e01aef` |
| backend-components | owner map | `4a3a3a095c5a61144e478123e9387636a9a637ef` | 2026-12-28T11:15:06Z | `src/model-databases.json` | `9c2a06bda25bb4b38583c97cfbd19fa3dacf11106d97cf08ad821d15022a8945` | **UNCHANGED** from pinned `5d2df9c4`; 594 entries; latest commit touching the file `951b2147f3ac` 2026-12-25T14:42:09Z |
| marketplace | not an input to the C4 record; probe only (section 5) | `54cdef3848c194d72a04e32c1c015e2889961df4` | 2026-12-28T18:37:18Z | `apps/api/prisma/schema.prisma` | `942e6719ea3b26e489a9d01b3e56def9321d516efd72983483762aa49b2981e9` | n/a |

Pinned commits / record: Clinic `423f19c986b8fceed14798108fac073835758b11` (2026-12-27T15:29:56Z), claimed table `0a764dbd0cdad898c51c41906845da5301df8639`, provider-services `2d21d97336a352b860d58681de7e41b1392437da` (2026-12-26T12:31:41Z), backend-components `5d2df9c495b41a3902461b71faa45b286cbf2222` (2026-12-27T08:32:19Z). Evidence `_docs/separation/evidence/c4-non-owned-accounted.json` sha256 `92dfcbf47e1f2997004ef3645724b05401c0e00e68b73218de468a41c5524486` equals the manifest row 4 entry; the record and manifest were not edited.

## 3. Results: pinned record vs pinned rerun vs current main

| Metric | Pinned record (2026-12-27T15:31:37Z, Clinic `423f19c9`) | Pinned rerun (MEASURED-SCRATCH) | Current main (MEASURED-SCRATCH) | Movement |
|---|---|---|---|---|
| schema models | 278 | 278 | 282 | +4 |
| owned (service `PROVIDER` + `ALL`) | 126 | 126 | 126 | 0 |
| recomputed non-owned | 152 | 152 | 152 | 0 |
| unmapped (missing from owner map) | 0 | 0 | **4** | **+4** |
| recomputed non-owned digest | `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a` | same | same | 0 |
| claimed rows / claimed count | 152 / 152 | 152 / 152 | 152 / 152 | 0 |
| claimed digest | `fa0b8bc9...5b53a` | same | same | 0 |
| claimed rows without expiry | 0 | 0 | 0 | 0 |
| diff common / recomputedOnly / claimedOnly | 152 / 0 / 0 | 152 / 0 / 0 | 152 / 0 / 0 | 0 |
| table composition (149 transitional + 3 contract) | 149 + 3 | 149 + 3 | 149 + 3 | 0 |
| `criterion4` (no record passed) | n/a (record stored MEASURED) | `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD`, rc 0 | `NOT_MET`, rc 1 | - |
| `reasons` | - | `[]` | `4 schema model(s) missing from the owner map` | +1 reason |

Pinned record `measured` fields were: `unowned_models 0`, `transitional_without_expiry 0`, `transitional_count 149`, `contract_count 3`, `non_owned_total 152`, `schema_models 278`, `owned_models 126`. The rehearsal reproduces every number on the pinned inputs. On current main the accounted/claimed set is still exactly the same 152 models with the same digest; what fails is owner-map coverage of the 4 new models (they are neither owned by `PROVIDER`/`ALL` nor part of the non-owned set, so the script reports them as `unmapped` and returns `NOT_MET`). No previously accounted model became unowned; 4 new schema models are unaccounted.

## 4. What the provider-services schema-hash change moves

- The hash changed from `ebe0d0c6...e01aef` at pinned `2d21d973` to `9941ec24...17e665`; the change came from commit `f30ce415b28b06ae5c4d3b4270a5dc75041dd0cc` (`feat(offers): ADR-212 rule 2 commercial offers, decisions, exceptions (D-G PR 6, flag OFF) (#66)`, 2026-12-27T19:12:20Z), 4.6 h after the pin. The schema is byte-identical (`9941ec24...`) at `f30ce415b28b`, `c1063c65` and current main `d1eb4b31`; the current main commit itself (`fix(provider-migrate): ... Q-475 (#198)`, 2026-12-28T18:37:27Z) does not touch the schema.
- Models added (complete set diff pinned -> current): `CommercialOffer` (schema.prisma:5794), `CommercialOfferDecision` (:5821), `CommercialOfferException` (:5837), `CommercialOfferIdempotency` (:5855). Models removed: none. Every other model is unchanged.
- Owner map (`src/model-databases.json`, 594 entries): all 4 absent. Claimed table V3.1 (152 rows): all 4 absent.
- Therefore moved: `schemaModels 278 -> 282`, `unmapped 0 -> 4`, tool verdict/rc `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD` (0) -> `NOT_MET` (1) on current main. Did not move: `owned 126`, `nonOwned 152` and digest `fa0b8bc9...`, claimed rows `152` / digest / `rowsWithoutExpiry 0`, diff `152/0/0`, class composition `149 transitional + 3 contract`.
- Observations only (no ruling taken here): the 4 could be mapped in backend-components `src/model-databases.json` by the owner; if any were mapped to something other than `PROVIDER`/`ALL`, the non-owned total/digest/V3.1 table/threshold would change (coordinator ruling). Alternatively the record format pins input SHAs, so a regeneration could keep provider-services at pinned `2d21d973`. Nothing was changed.

## 5. Owner-app probe (informational, not C4 evidence)

C4 manifest `applicableRepos` is `["clinic"]` and the accepted record's `inputs` are provider-services schema, backend-components owner map and the Clinic V3.1 table. Marketplace is not an input. Pointing the same tool at Marketplace current main (`54cdef38`, schema `942e6719...`, `--service MARKETPLACE`) gives 593 schema models, 303 owned, 288 non-owned, 2 unmapped (`GrowthTouchQuarantine`, `LoyaltyReverseMarker`) and diff 112 common / 176 recomputedOnly / 40 claimedOnly -> `NOT_MET`. This is expected: V3.1 is a provider-side claimed table, so this probe is **not** a C4 result, not a gate and not registered.

## 6. Commands (read-only scratch; reproduce)

```bash
WT=/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-q521-c4-refresh
SCRATCH=/tmp/q521-c4-refresh-28349
cd "$WT"

# Current main: inputs from scratch checkouts at the SHAs in section 2
node scripts/separation/ah-c2-c4-independent.mjs \
  --schema "$SCRATCH/kiorly-provider-services/apps/api/prisma/schema.prisma" \
  --owners "$SCRATCH/kiorly-backend-components/src/model-databases.json" \
  --claimed "$WT/_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md" \
  --names
# rc 1; output: schemaModels 282, owned 126, recomputed.nonOwned 152, unmapped 4,
# claimed.rows 152, rowsWithoutExpiry 0, diff 152/0/0, criterion4 NOT_MET,
# names.unmapped [CommercialOffer, CommercialOfferDecision, CommercialOfferException, CommercialOfferIdempotency]

# Pinned baseline: exact pinned blobs fetched into scratch
curl -fsSL https://raw.githubusercontent.com/mshall/kiorly-provider-services/2d21d97336a352b860d58681de7e41b1392437da/apps/api/prisma/schema.prisma -o "$SCRATCH/pin/ps-schema.prisma"
curl -fsSL https://raw.githubusercontent.com/mshall/kiorly-backend-components/5d2df9c495b41a3902461b71faa45b286cbf2222/src/model-databases.json -o "$SCRATCH/pin/bc-owners.json"
git show 0a764dbd0cdad898c51c41906845da5301df8639:_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md > "$SCRATCH/pin/v31-0a764dbd.md"
node scripts/separation/ah-c2-c4-independent.mjs \
  --schema "$SCRATCH/pin/ps-schema.prisma" --owners "$SCRATCH/pin/bc-owners.json" \
  --claimed "$SCRATCH/pin/v31-0a764dbd.md"
# rc 0; schemaModels 278, owned 126, nonOwned 152, unmapped 0, claimed 152/0, diff 152/0/0,
# criterion4 AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD

# Pinned + published Moonshot family record (from AH_C2_15_CRITERIA_REMEASURE_2026-12-27.md section 3.3)
node scripts/separation/ah-c2-c4-independent.mjs \
  --schema "$SCRATCH/pin/ps-schema.prisma" --owners "$SCRATCH/pin/bc-owners.json" \
  --claimed "$SCRATCH/pin/v31-0a764dbd.md" --verifier-record "$SCRATCH/pin/foreign-record.json"
# rc 0; criterion4 ELIGIBLE_FOR_COORDINATOR, record.accepted true (never MET; nothing registered)

# Input blob hashes
sha256sum "$SCRATCH/kiorly-provider-services/apps/api/prisma/schema.prisma" \
  "$SCRATCH/kiorly-backend-components/src/model-databases.json"   # or shasum -a 256 on macOS

# Evaluator on the measured main
node scripts/separation/ah-c2-verify.mjs
# rc 1; C04 BLOCKED BLOCKER_RECORDED; metOf14 0; VERDICT NO_GO
```

Scratch clones were created read-only outside all shared checkouts:

```bash
d="$SCRATCH/kiorly-provider-services"; mkdir -p "$d"; git -C "$d" init -q
git -C "$d" remote add origin https://github.com/mshall/kiorly-provider-services.git
git -C "$d" config core.sparseCheckout true; printf 'apps/api/prisma/\n' > "$d/.git/info/sparse-checkout"
git -C "$d" fetch --depth 1 --filter=blob:none origin main -q; git -C "$d" checkout -q FETCH_HEAD
# same shape for kiorly-backend-components (sparse 'src/') and kiorly-marketplace (sparse 'apps/api/prisma/')
```

## 7. Not done / remains

- Nothing registered via `ah-c2-evidence-record.mjs`; no manifest edit (`candidate.repos.*.sha` all `null`, row 4 `verifiers: []`, `blocker` set); no evidence record or review record written; no C4 MET claim.
- A refresh record at a frozen head is a separate step (and still needs the coordinator's head freeze and a foreign-family verifier review record). This rehearsal only measures and compares; the record at `423f19c9` expires 2026-12-30T15:31:37Z.
- No deploy, TEST/LIVE/AWS/DB call, no code change. Only this docs note and the Q-521 mailbox/queue update.
