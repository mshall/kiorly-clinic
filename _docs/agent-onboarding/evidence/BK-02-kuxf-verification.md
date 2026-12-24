# BK-02 independent verification of KUXF tracker claims

- Author: `kimi` (task `BK-02`, branch `kimi/bk-02`, worktree `_worktrees/kiorly-clinic/kimi-bk-02`)
- Date: 2026-12-24 (UTC 23:26; local machine date 2026-12-25)
- Tracker source: `mshall/kiorly-clinic` `_docs/kuxf/EXECUTION_TRACKER.md` at `origin/main` commit `ecc58e18cfb624d7b54b6989f3ceac2128771e3a` (file git blob content sha256 `8b3d37c4fdcc3ce2d5bd79c6fd76f77b5c2a5056a2a197bf311238e075ade918`, MEASURED).
- Later `origin/main` observations: `e500ea0da3ab385da8139659e05e68b807061a88` and `1f75ceff0046f33fd837986c1b89bfda61a983df` (`git diff --stat` on the tracker between `ecc58e18` and each was empty; tracker sha256 at `1f75ceff` still `8b3d37c4...`, MEASURED). The shared git common dir moved `origin/main` when other worktrees fetched; no tracker row was edited by this task.
- Read-only repositories queried through `gh`: `mshall/kiorly-business-mobile` (`main` resolved to commit `b8a6c722c9ca375c8b3eba25a6a9c6a0e7b7aed9`, MEASURED), `mshall/kiorly-contracts`, and `mshall/kiorly-backend-components` (one PR named in CAP-09 plus its `package.json` export on `main`, read-only only).
- Evidence labels used: `MATCH` / `MISMATCH` for cell comparisons; facts from GitHub labelled `MEASURED`, tracker text labelled `CODE-READ`. Overall row verdict is `MATCH` only when every claim stated by that row in the five objective cells matched. Items a row does not claim are marked `n/a` (not claimed), not counted as verified claims.
- Nothing was deployed, merged, or edited outside this one new report file. `gh` calls were read-only (`pr view` and `api` GETs).

## 1. Scope rule and row accounting (denominators stated)

Narrowest reading from the assignment: audit rows of `_docs/kuxf/EXECUTION_TRACKER.md` whose Status column is `BUILT` or `CI_VERIFIED` and which name a PR and an exact-head SHA; list rows with other statuses or without a PR/SHA once as "not covered" with the reason, and do not verify those.

What the tracker actually contains (MEASURED by parsing all 66 table data rows at `ecc58e18`):

- Total tracker data rows across sections: **66** = §2 capability rows 29 + §3 increment rows 14 + §4 governance rows 7 + §4a adoption rows 8 + §5 backlog rows 8.
- Bare `Status == BUILT`: **0** rows. Five §3 rows have `BUILT (...)` inside the Status cell (`INC-02-1`, `INC-02-2`, `INC-08-1`, `INC-05-1`, `INC-06-1`), and all five have `n/a` in the `PR / exact-head SHA` column and name no exact-head SHA, so they are listed as not covered. Four §2 rows mention `BUILT` only in the Impl column while their Status column is `IN_PROGRESS` (`CAP-01`, `CAP-03`, `CAP-04`, `CAP-08`); listed as not covered.
- Bare `Status == CI_VERIFIED`: **15** rows (6 in §2, 4 in §3, 5 in §4a).
  - Covered: **13** rows = all 10 bare `CI_VERIFIED` rows in §2/§3 (`CAP-02`, `CAP-05`, `CAP-09`, `CAP-10`, `CAP-11`, `CAP-13`, `INC-03-1`, `INC-07-1`, `INC-14-1`, `INC-12-1`) plus the 3 bare `CI_VERIFIED` adoption rows in business-mobile with an explicit exact-head SHA (`ADO-1`, `ADO-3`, `ADO-6`).
  - Within those 13 covered rows: **8** name an explicit exact-head SHA hex in their own row (`CAP-02`, `CAP-05`, `CAP-11`, `INC-03-1`, `INC-12-1`, `ADO-1`, `ADO-3`, `ADO-6`), and **5** (`CAP-09`, `CAP-10`, `CAP-13`, `INC-07-1`, `INC-14-1`) name PR(s) plus a merge/squash SHA and assert exact-head CI (`CI_VERIFIED` or "exact-head green") without writing the head hex in the row. For those 5 the exact head was resolved from GitHub `headRefOid` and its `ci-required` verified. Both strict (8 of 66 rows) and extended package/increment (13 of 66 rows) denominators are stated so either reading of "exact-head SHA" is answered.
- Not covered: **53** of 66 rows, each listed once with its reason in section 5 below. None of the 53 was verified (`UNVERIFIED` by design, per handoff). Two of them have bare `CI_VERIFIED` status and are excluded for stated narrowest-rule reasons: `ADO-2` (marketplace repo outside the named read-only repos and outside active scope) and `ADO-4` (no exact-head SHA named, only merge SHA `96813fe`).

Row outcome counts for the 13 covered rows (denominator 13): `MATCH` = **13**, `MISMATCH` = **0**, `UNVERIFIED` = **0** overall rows. Some sub-items a row mentions outside the five objective cells (local jest test counts, flag catalogue version strings) were not re-executed or not queried and are explicitly marked `UNVERIFIED` or `n/a` in notes below.

## 2. Covered rows: overall MATCH / MISMATCH / UNVERIFIED matrix (13 of 66 rows)

Command references (`C-BM-<n>`, `C-C-<n>`, `C-BE-144`, `T-<pkg>`, `F-<pkg>`, `E-share`) expand to exact commands and outputs in section 3. `MEASURED` throughout.

| Row (§) | Merged state and merge SHA | Exact-head `ci-required` | Tarball checksum (tracker vs measured vs repo `.sha256` sidecar) | Package folder on `main` | Row verdict |
|---|---|---|---|---|---|
| `CAP-02` (§2) | MATCH: bm#54 MERGED `cb8d6059...`; contracts#48 MERGED `a2141545...` (`C-BM-54`, `C-C-48`) | MATCH: bm#54 head `cce7de9f...` (stated in row) `SUCCESS`; contracts#48 head `c9aef399...` (head hex not in row, resolved) `SUCCESS` (`C-BM-54`, `C-C-48`) | MATCH: `aee6ad0b...` = measured sha256 of `vendor/kiorly-biometrics-0.1.0.tgz` = `.sha256` sidecar (`T-biometrics`) | MATCH: `packages/biometrics` (`F-biometrics`) | **MATCH** |
| `CAP-05` (§2) | MATCH: bm#49 MERGED `7a10202c...`; contracts#41 MERGED `d0bc82d1...` (`C-BM-49`, `C-C-41`) | MATCH: bm#49 head `eb14f77d...` (stated) and contracts#41 head `37d1351f...` (stated) both `SUCCESS` (`C-BM-49`, `C-C-41`) | `n/a` in this row's own text; sibling `INC-07-1` sha256 `5a56f5c4...` MATCHES tarball and sidecar (`T-network-adaptation`) | MATCH: `packages/network-adaptation` (`F-network-adaptation`) | **MATCH** |
| `CAP-10` (§2) | MATCH: bm#51 MERGED `9316d08b...`; contracts#43 MERGED `76cfb343...` (both stated as squash SHAs) (`C-BM-51`, `C-C-43`) | MATCH (head hex omitted in row): resolved heads bm#51 `707855f0...` and contracts#43 `bb80d4dd...` both `SUCCESS` on `ci-required` (`C-BM-51`, `C-C-43`) | MATCH: `590a5278...` = measured sha256 of `vendor/kiorly-deep-links-0.1.0.tgz` = sidecar (`T-deep-links`) | MATCH: `packages/deep-links` (`F-deep-links`) | **MATCH** |
| `CAP-09` (§2) | MATCH: bm#61 MERGED `a46123e6...`, backend-components#144 MERGED `e2aafb30...`, contracts#50 MERGED `b00d5a98...` (squash SHAs) (`C-BM-61`, `C-BE-144`, `C-C-50`) | MATCH (head hex omitted in row): resolved heads bm#61 `910132c3...`, be#144 `708497e5...`, contracts#50 `18a06183...` all `ci-required` `SUCCESS` (`C-BM-61`, `C-BE-144`, `C-C-50`) | MATCH: `d8c9952e...` = measured sha256 of `vendor/kiorly-secure-sharing-0.1.0.tgz` = sidecar (`T-secure-sharing`) | MATCH: `packages/secure-sharing` (`F-secure-sharing`); server entry export `./share-token` present on backend-components `main` (`E-share`) | **MATCH** |
| `CAP-11` (§2) | MATCH: bm#52 MERGED `8942694a...` (stated); contracts#45 MERGED `d5bde55c...` (stated in row) (`C-BM-52`, `C-C-45`) | MATCH: bm#52 head `cef2741f...` (stated in row) `SUCCESS`; contracts#45 head `fe772f79...` (stated in `INC-12-1`) `SUCCESS` (`C-BM-52`, `C-C-45`) | `n/a` in row (no sha256 stated); `vendor/kiorly-signature-0.1.0.tgz` matches its `.sha256` sidecar (`T-signature`) | MATCH: `packages/signature` (`F-signature`) | **MATCH** |
| `CAP-13` (§2) | MATCH: bm#53 MERGED `12e37230...`, contracts#44 MERGED `c174d393...` (both stated as merge SHAs) (`C-BM-53`, `C-C-44`) | MATCH (head hex omitted in row): resolved heads bm#53 `5591f62c...` and contracts#44 `ca544c56...` both `ci-required` `SUCCESS` (`C-BM-53`, `C-C-44`) | `n/a` in this row's own text; sibling `INC-14-1` sha256 `4e7aa6fc...` MATCHES tarball and sidecar (`T-search`) | MATCH: `packages/search` (`F-search`) | **MATCH** |
| `INC-03-1` (§3) | MATCH: bm#54 MERGED `cb8d6059...`, contracts#48 MERGED `a2141545...` (reused `gh` results, same PRs as `CAP-02`) (`C-BM-54`, `C-C-48`) | MATCH: bm#54 head `cce7de9f...` (stated as `head cce7de9f`) `SUCCESS` (`C-BM-54`) | `n/a` in this row; package 0.1.0 tarball sha256 matches `CAP-02` / sidecar (`T-biometrics`) | MATCH: `packages/biometrics` (`F-biometrics`) | **MATCH** |
| `INC-07-1` (§3) | MATCH: bm#49 MERGED `7a10202c...`, contracts#41 MERGED `d0bc82d1...` (same PRs as `CAP-05`) (`C-BM-49`, `C-C-41`) | MATCH ("exact-head green incl. ci-required (both repos)" claim): heads `eb14f77d...` and `37d1351f...` both `ci-required` `SUCCESS` (`C-BM-49`, `C-C-41`) | MATCH: `5a56f5c4...` = measured sha256 of `vendor/kiorly-network-adaptation-0.1.0.tgz` = sidecar (`T-network-adaptation`) | MATCH: `packages/network-adaptation` (`F-network-adaptation`) | **MATCH** |
| `INC-14-1` (§3) | MATCH: bm#53 MERGED `12e37230...`, contracts#44 MERGED `c174d393...` (same PRs as `CAP-13`) (`C-BM-53`, `C-C-44`) | MATCH ("exact-head green incl. ci-required (both repos)" claim): heads `5591f62c...` and `ca544c56...` both `ci-required` `SUCCESS` (`C-BM-53`, `C-C-44`) | MATCH: `4e7aa6fc...` = measured sha256 of `vendor/kiorly-search-0.1.0.tgz` = sidecar (`T-search`) | MATCH: `packages/search` (`F-search`) | **MATCH** |
| `INC-12-1` (§3) | MATCH: bm#52 MERGED `8942694a...`, contracts#45 MERGED `d5bde55c...` (same PRs as `CAP-11`) (`C-BM-52`, `C-C-45`) | MATCH: bm#52 head `cef2741f...` and contracts#45 head `fe772f79...` (both stated as `head ...`) `ci-required` `SUCCESS` (`C-BM-52`, `C-C-45`) | `n/a` in row; signature tarball matches its `.sha256` sidecar (`T-signature`) | MATCH: `packages/signature` (`F-signature`) | **MATCH** |
| `ADO-1` (§4a) | MATCH: bm#58 MERGED `7deef697...` (stated); kill-switch PR bm#65 MERGED `bb4114f...` (stated) (`C-BM-58`, `C-BM-65`) | MATCH: bm#58 exact head `98d92a32...` (stated) `ci-required` `SUCCESS`; bm#65 head `18484ee8...` `SUCCESS` (`C-BM-58`, `C-BM-65`) | `n/a` (app adoption row states no tarball sha256) | MATCH (adopted package): `packages/deep-links` on business-mobile `main` (`F-deep-links`) | **MATCH** on 5 objective cells (local jest counts `UNVERIFIED`, not re-run) |
| `ADO-3` (§4a) | MATCH: bm#60 MERGED `791adfa1...` (stated); kill-switch PR bm#65 MERGED `bb4114f...` (stated) (`C-BM-60`, `C-BM-65`) | MATCH: bm#60 exact head `b59e3827...` (stated) `ci-required` `SUCCESS`; bm#65 head `18484ee8...` `SUCCESS` (`C-BM-60`, `C-BM-65`) | `n/a` (app adoption row states no tarball sha256) | MATCH (adopted package): `packages/barcode` on business-mobile `main` (`F-barcode`) | **MATCH** on 5 objective cells (local jest counts `UNVERIFIED`, not re-run) |
| `ADO-6` (§4a) | MATCH: bm#62 MERGED `c4ccd914...` (stated); kill-switch PR bm#65 MERGED `bb4114f...` (stated) (`C-BM-62`, `C-BM-65`) | MATCH: bm#62 exact head `1a365e24...` (stated) `ci-required` `SUCCESS`; bm#65 head `18484ee8...` `SUCCESS` (`C-BM-62`, `C-BM-65`) | `n/a` (app adoption row states no tarball sha256) | MATCH (adopted package): `packages/offline` on business-mobile `main` (`F-offline`) | **MATCH** on 5 objective cells (local jest counts `UNVERIFIED`, not re-run) |

Notes on facts observed but not counted as mismatches:

- Short SHAs in the tracker are prefixes of full 40-hex GitHub SHAs (e.g. `cb8d6059` = `cb8d60598044412aa3109b15bbccbfa7f09ca3f0`); prefix equality held for all 17 PRs. Every `gh pr view` `state` was `MERGED` and `mergedAt` was non-null (`2026-12-24T21:07:49Z` to `2026-12-24T22:48:59Z`).
- In `CAP-13` the tracker writes `contracts PR 44 MERGED c174d393` under `kuxf.search` — it names `c174d393` as the merge commit of contracts PR 44 (not a head SHA); `C-C-44` confirmed `mergeCommit.oid` starts with `c174d393` and `headRefOid` is `ca544c56...`. In section 2 matrix the label "merged SHAs" reflects this.
- Backend-components `package.json` on `main` now has `"version": "0.12.0"` (`E-share`), whereas `CAP-09` says "server entry 0.11.0 merged" and names `platform 0.11.0` for PR 144. PR 144's merge commit `e2aafb30...` is on `main` and `main` has since advanced to `0.12.0` with `./share-token` still exported, so this is version progression after merge, not a mismatch.
- Flag catalogue keys/versions (`kuxf.biometrics` 2.11.0, `kuxf.network_adaptation` 2.6.0, `kuxf.deep_links` 2.7.0, `kuxf.secure_sharing` 2.15.0, `kuxf.signature` 2.8.0, `kuxf.search` 2.8.0) were **not** queried in `flags/catalogue.json` to stay within read budget: `UNVERIFIED` here (only the PR merges and their exact-head `ci-required` were verified). Also for `CAP-09`, the row's Next action names `contracts release including 2.15.0`; business-mobile `main` tree contains `vendor/kiorly-contracts-2.15.0.tgz` (tree listing), but contracts release publication was not checked: `UNVERIFIED`.

## 3. Exact commands and measured facts per cell

### 3a. PR cells (`C-BM-*`, `C-C-*`, `C-BE-144`)

Pass 1 executed **two** `gh pr view` invocations per PR for these fields (verbatim in section 4 command log, repeated here per PR row so the exact command used is explicit). The exact pass-1 pair is:

- Merge/head fields: `gh pr view <N> --repo <R> --json number,state,mergedAt,mergeCommit,headRefOid,url --jq '{number,state,mergedAt,mergeOid:.mergeCommit.oid,head:.headRefOid,url}'`
- Exact-head rollup: `gh pr view <N> --repo <R> --json statusCheckRollup --jq '[.statusCheckRollup[] | select((.name // .context // "") == "ci-required") | {name:(.name // .context), status, conclusion, workflowName, detailsUrl}]'`

`gh pr view` `statusCheckRollup` is GitHub's rollup for `headRefOid`; for 3 spot-checked heads section 3e additionally queried `commits/<head>/check-runs` directly and confirmed `head_sha` and `conclusion: success`.

Each cell below is `MATCH` (claim vs measured fact). All `ci-required` entries had `status: COMPLETED`, `conclusion: SUCCESS`, `name: ci-required`, exactly one matching check per PR (`MATCH`, MEASURED).

| Command ID | Repo / PR (`<R>` / `<N>` in the two exact commands above) | Rows using cell | Measured `state` | Measured `mergeOid` (`mergeCommit.oid`) | Measured `head` (`headRefOid`) | `ci-required` conclusion | Verdict |
|---|---|---|---|---|---|---|---|
| `C-BM-49` | `mshall/kiorly-business-mobile` / `49` | `CAP-05`, `INC-07-1` | `MERGED` | `7a10202c3d61a5e8fbcdffdd17938718750b8967` | `eb14f77d418d592efb82a411bc03594aaf0e58c1` | `SUCCESS` | MATCH |
| `C-BM-51` | `mshall/kiorly-business-mobile` / `51` | `CAP-10` | `MERGED` | `9316d08b01e41489127ce6e41b9bee6643b5c50b` | `707855f040c82e8f96784807c5d0e554517e756e` | `SUCCESS` | MATCH |
| `C-BM-52` | `mshall/kiorly-business-mobile` / `52` | `CAP-11`, `INC-12-1` | `MERGED` | `8942694af13c5e627cec57d44f53685a342ec345` | `cef2741ff8c354f2ee4feed7575df21092e7ed53` | `SUCCESS` | MATCH |
| `C-BM-53` | `mshall/kiorly-business-mobile` / `53` | `CAP-13`, `INC-14-1` | `MERGED` | `12e3723036c5ef60abbcb8e9de2ecaf503c79a06` | `5591f62c01639b9c9fa09d7385fcfc15648b4e5f` | `SUCCESS` | MATCH |
| `C-BM-54` | `mshall/kiorly-business-mobile` / `54` | `CAP-02`, `INC-03-1` | `MERGED` | `cb8d60598044412aa3109b15bbccbfa7f09ca3f0` | `cce7de9f6f49aef2bd93a2359d67f73321488e2e` | `SUCCESS` | MATCH |
| `C-BM-58` | `mshall/kiorly-business-mobile` / `58` | `ADO-1` | `MERGED` | `7deef697fe5fd9080145ded22024c99a19421d17` | `98d92a3266eb60064f98c43273e2e934608f50ca` | `SUCCESS` | MATCH |
| `C-BM-60` | `mshall/kiorly-business-mobile` / `60` | `ADO-3` | `MERGED` | `791adfa1a7efad52ed53f7a71059af5a9421e2e1` | `b59e3827211fcd2cc2e7a36a675f669a3d47aef7` | `SUCCESS` | MATCH |
| `C-BM-61` | `mshall/kiorly-business-mobile` / `61` | `CAP-09` | `MERGED` | `a46123e64a361ed0d509190aab0f8fc25e260644` | `910132c37ffea0c30601585ed4fe972cf406e98f` | `SUCCESS` | MATCH |
| `C-BM-62` | `mshall/kiorly-business-mobile` / `62` | `ADO-6` | `MERGED` | `c4ccd9140b5624f8f50242e71f5118653c813b74` | `1a365e24f81cab67bc8223ca4d4926234be38bec` | `SUCCESS` | MATCH |
| `C-BM-65` | `mshall/kiorly-business-mobile` / `65` | `ADO-1`, `ADO-3`, `ADO-6` (kill-switch PR cell) | `MERGED` | `bb4114fe1ebb489cf052645af9133b68aa3e9655` | `18484ee80bb6a5c43c768aae62b2e9827f44fa64` | `SUCCESS` | MATCH |
| `C-C-41` | `mshall/kiorly-contracts` / `41` | `CAP-05`, `INC-07-1` | `MERGED` | `d0bc82d1a3e07f30aa0d04db4780fa54ab4d710f` | `37d1351f54253dc097b8c392d08737114f7c7198` | `SUCCESS` | MATCH |
| `C-C-43` | `mshall/kiorly-contracts` / `43` | `CAP-10` | `MERGED` | `76cfb34337aafcf67af0abed76038d3b2a64be4d` | `bb80d4ddb82e7e22440c23407c0a9f24492ad24d` | `SUCCESS` | MATCH |
| `C-C-44` | `mshall/kiorly-contracts` / `44` | `CAP-13`, `INC-14-1` | `MERGED` | `c174d393ed936783ad69220f031c689112537fe2` | `ca544c56dc133d44969d74b30fa956f0e1765b09` | `SUCCESS` | MATCH |
| `C-C-45` | `mshall/kiorly-contracts` / `45` | `CAP-11`, `INC-12-1` | `MERGED` | `d5bde55c6d80bfe5bfebdeaa0cdb7e99a575a900` | `fe772f79173d243feeefa7b1b1206742ff8c1207` | `SUCCESS` | MATCH |
| `C-C-48` | `mshall/kiorly-contracts` / `48` | `CAP-02`, `INC-03-1` | `MERGED` | `a2141545b9b37459e128cf1af2fa71091a5ce791` | `c9aef399cfe6b66d07b588e4784c4ffb4d8a7c2c` | `SUCCESS` | MATCH |
| `C-C-50` | `mshall/kiorly-contracts` / `50` | `CAP-09` | `MERGED` | `b00d5a98f69907b9480440a7e647fbf3a61f9638` | `18a06183caa2348903e4e93f1e5409a57f43e33c` | `SUCCESS` | MATCH |
| `C-BE-144` | `mshall/kiorly-backend-components` / `144` | `CAP-09` | `MERGED` | `e2aafb30645fc4f80cbe0870e29b64c64dfc7d26` | `708497e5f00245c94e6b40405a5b6cb12489b6f9` | `SUCCESS` | MATCH |

Reproducible one-call form per PR (executed verbatim on PR 54 as spot-check re-run, identical output; fields are a subset of the two pass-1 projections above):

`gh pr view 54 --repo mshall/kiorly-business-mobile --json number,state,mergeCommit,headRefOid,statusCheckRollup --jq '{number,state,merge:.mergeCommit.oid,head:.headRefOid,ci:[.statusCheckRollup[]|select((.name//.context)=="ci-required")|{name:(.name//.context),conclusion,status}]}'`

Output (`MEASURED`):
`{"ci":[{"conclusion":"SUCCESS","name":"ci-required","status":"COMPLETED"}],"head":"cce7de9f6f49aef2bd93a2359d67f73321488e2e","merge":"cb8d60598044412aa3109b15bbccbfa7f09ca3f0","number":54,"state":"MERGED"}`

### 3b. Tarball checksum cells (`T-*`)

Exact command run (Python wrapper invoking `gh api` once per tarball against the pinned `main` commit `b8a6c722c9ca375c8b3eba25a6a9c6a0e7b7aed9`, computing `hashlib.sha256` in memory, no files written):

```bash
python3 - <<'EOF'
import subprocess, hashlib
sha = 'b8a6c722c9ca375c8b3eba25a6a9c6a0e7b7aed9'
for t in ['vendor/kiorly-biometrics-0.1.0.tgz','vendor/kiorly-deep-links-0.1.0.tgz','vendor/kiorly-network-adaptation-0.1.0.tgz','vendor/kiorly-search-0.1.0.tgz','vendor/kiorly-secure-sharing-0.1.0.tgz','vendor/kiorly-signature-0.1.0.tgz']:
    b = subprocess.check_output(['gh', 'api', '-H', 'Accept: application/vnd.github.raw', f'repos/mshall/kiorly-business-mobile/contents/{t}?ref={sha}'])
    print(t, hashlib.sha256(b).hexdigest())
EOF
```

Single-tarball CLI form (executed verbatim for biometrics on second run, identical sha256; equivalent `gh api` call for the others):

`gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-business-mobile/contents/vendor/kiorly-biometrics-0.1.0.tgz?ref=b8a6c722c9ca375c8b3eba25a6a9c6a0e7b7aed9" | shasum -a 256`

Sidecar files were also fetched with the exact command `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-business-mobile/contents/<t>.sha256?ref=b8a6c722c9ca375c8b3eba25a6a9c6a0e7b7aed9"` (substituting each `<t>` above) and each contained the same hex digest.

| Command ID | Tarball path on business-mobile `main` (`b8a6c722...`) | Bytes | Measured sha256 | Tracker sha256 claim | Sidecar `.sha256` content | Verdict |
|---|---|---|---|---|---|---|
| `T-biometrics` | `vendor/kiorly-biometrics-0.1.0.tgz` | 28606 | `aee6ad0b714d1aef143f0a5e62d6e6c3c9c123ea55d4fee03aef0bf8bfebef5f` | `aee6ad0b...` (`CAP-02`) | `aee6ad0b...` | MATCH |
| `T-deep-links` | `vendor/kiorly-deep-links-0.1.0.tgz` | 14436 | `590a527889b1b97a455effc8676a5c342b77d6cd05235af2a0e5548f9de31094` | `590a5278...` (`CAP-10`) | `590a5278...` | MATCH |
| `T-network-adaptation` | `vendor/kiorly-network-adaptation-0.1.0.tgz` | 18556 | `5a56f5c4df1893af912fa373ee004df25631c924098142fe9167f871a56e9f6f` | `5a56f5c4...` (`INC-07-1`) | `5a56f5c4...` | MATCH |
| `T-search` | `vendor/kiorly-search-0.1.0.tgz` | 18417 | `4e7aa6fccdc959500d6e2b3fb67b7b19ff91d386b92fe4ffbab43c9881f2f37d` | `4e7aa6fc...` (`INC-14-1`) | `4e7aa6fc...` | MATCH |
| `T-secure-sharing` | `vendor/kiorly-secure-sharing-0.1.0.tgz` | 18029 | `d8c9952e15e492865c99157872c7c0eabb8993a863f2d3f222018d9c9dc436ee` | `d8c9952e...` (`CAP-09`) | `d8c9952e...` | MATCH |
| `T-signature` | `vendor/kiorly-signature-0.1.0.tgz` | 30852 | `0e873b6d7f846d0a1498d17a60359d07a2b61d114bd7894c452381c5accdf6a3` | none stated in row (`n/a`) | `0e873b6d...` | MATCH (tarball equals sidecar) |

### 3c. Package folder present on `main` cells (`F-*`)

Exact command run: `gh api repos/mshall/kiorly-business-mobile/git/trees/main?recursive=1` (parsed with Python `json.loads`; response had `"truncated": false`, and `/commits/main` gave `b8a6c722c9ca375c8b3eba25a6a9c6a0e7b7aed9`). Equivalent one-line filter: `gh api "repos/mshall/kiorly-business-mobile/git/trees/b8a6c722c9ca375c8b3eba25a6a9c6a0e7b7aed9?recursive=1" --jq '.tree[].path'`.

Every folder below appeared in that non-truncated tree (`CODE-READ` of tree response, `MEASURED` membership check):

| Command ID | Package (`Package` column / adoption target) | Folder path checked on `main` | Present? | Verdict |
|---|---|---|---|---|
| `F-biometrics` | `@kiorly/biometrics` | `packages/biometrics` | yes | MATCH |
| `F-network-adaptation` | `@kiorly/network-adaptation` | `packages/network-adaptation` | yes | MATCH |
| `F-deep-links` | `@kiorly/deep-links` | `packages/deep-links` | yes | MATCH |
| `F-secure-sharing` | `@kiorly/secure-sharing` | `packages/secure-sharing` | yes | MATCH |
| `F-signature` | `@kiorly/signature` | `packages/signature` | yes | MATCH |
| `F-search` | `@kiorly/search` | `packages/search` | yes | MATCH |
| `F-barcode` | `@kiorly/barcode` (`ADO-3`) | `packages/barcode` | yes | MATCH |
| `F-offline` | `@kiorly/offline` (`ADO-6`) | `packages/offline` | yes | MATCH |

Server entry cell `E-share` (`CAP-09` server part): exact command `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-backend-components/contents/package.json?ref=main"` -> `"version": "0.12.0"`, export `"./share-token": {"types": "./dist/entry/share-token.d.ts", "default": "./dist/entry/share-token.js"}` (`MEASURED`, `MATCH` that share-token entry is on `main`).

### 3d. Exact-head `check-runs` spot verification commands (second run, 3 rows)

These 3 REST GET commands were executed on the second run and pin `head_sha` explicitly (stronger than rollup-only evidence):

- `gh api "repos/mshall/kiorly-business-mobile/commits/cce7de9f6f49aef2bd93a2359d67f73321488e2e/check-runs?check_name=ci-required" --jq '.check_runs[] | {name, head_sha, status, conclusion}'` -> `{"conclusion":"success","head_sha":"cce7de9f6f49aef2bd93a2359d67f73321488e2e","name":"ci-required","status":"completed"}`
- `gh api "repos/mshall/kiorly-business-mobile/commits/eb14f77d418d592efb82a411bc03594aaf0e58c1/check-runs?check_name=ci-required" --jq '.check_runs[] | {name, head_sha, status, conclusion}'` -> `{"conclusion":"success","head_sha":"eb14f77d418d592efb82a411bc03594aaf0e58c1","name":"ci-required","status":"completed"}`
- `gh api "repos/mshall/kiorly-contracts/commits/fe772f79173d243feeefa7b1b1206742ff8c1207/check-runs?check_name=ci-required" --jq '.check_runs[] | {name, head_sha, status, conclusion}'` -> `{"conclusion":"success","head_sha":"fe772f79173d243feeefa7b1b1206742ff8c1207","name":"ci-required","status":"completed"}`

## 4. Reproducibility spot check (acceptance criterion 13)

Three rows were spot-checked on a second run, named here explicitly: **`CAP-02`**, **`CAP-05`**, **`INC-12-1`**.

| Spot-checked row | First-run result (pass 1) | Second-run command and result | Reproduced? |
|---|---|---|---|
| `CAP-02` (also covers `INC-03-1` PR cells and biometrics tarball) | `gh pr view 54` -> merge `cb8d6059...`, head `cce7de9f...`, `ci-required` `SUCCESS`; tarball sha256 `aee6ad0b...` | Combined `gh pr view 54` command in §3a returned identical merge `cb8d6059...`, head `cce7de9f...`, `ci-required` `SUCCESS`. `check-runs` on `cce7de9f...` (§3d) returned `head_sha` equal to `headRefOid` and `conclusion: success`. Tarball re-fetched at pinned `b8a6c722...` with `| shasum -a 256` returned `aee6ad0b714d1aef143f0a5e62d6e6c3c9c123ea55d4fee03aef0bf8bfebef5f  -` | Yes (identical, `MEASURED`) |
| `CAP-05` (also covers `INC-07-1` PR cells) | `gh pr view 49` -> merge `7a10202c...`, head `eb14f77d...`, `ci-required` `SUCCESS` | `check-runs` on pinned head `eb14f77d418d592efb82a411bc03594aaf0e58c1` (§3d) returned `head_sha` identical to pass-1 `headRefOid` and `conclusion: success` | Yes (identical, `MEASURED`) |
| `INC-12-1` (contracts side; bm side `cef2741f` already confirmed in pass 1 and matrix) | `gh pr view 45 --repo mshall/kiorly-contracts` -> merge `d5bde55c...`, head `fe772f79...`, `ci-required` `SUCCESS` | `check-runs` on pinned head `fe772f79173d243feeefa7b1b1206742ff8c1207` (§3d) returned `head_sha` identical to pass-1 `headRefOid` and `conclusion: success` | Yes (identical, `MEASURED`) |

## 5. Not covered rows (53 of 66 tracker rows, each listed once, NOT verified)

Every ID below appears exactly once here and is absent from section 2. All are `UNVERIFIED` by design under the narrowest reading (not verified, not "false").

| ID | Section | Status cell (abbreviated where long) | Reason not covered |
|---|---|---|---|
| CAP-01 | §2 | `IN_PROGRESS` | Status column is `IN_PROGRESS` (`BUILT` is only in the Impl column) |
| CAP-06 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-03 | §2 | `IN_PROGRESS` | Status column is `IN_PROGRESS` (`BUILT` is only in the Impl column) |
| CAP-04 | §2 | `IN_PROGRESS` | Status column is `IN_PROGRESS` (`BUILT` is only in the Impl column) |
| CAP-08 | §2 | `IN_PROGRESS` | Status column is `IN_PROGRESS` (`BUILT` is only in the Impl column) |
| CAP-07 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-12 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-14 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-15 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-16 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-29 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-17 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-19 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-18 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-20 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-24 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-21 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-22 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-23 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-25 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-26 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-27 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| CAP-28 | §2 | `DISCOVERY` | Status column is `DISCOVERY`, not BUILT/CI_VERIFIED |
| INC-02-1 | §3 | `BUILT (merged 42bdd5a8, ...)` | Status cell is `BUILT (...)` and PR / exact-head SHA column is `n/a`; no PR + exact-head SHA pair |
| INC-02-2 | §3 | `BUILT (merged 8d7d8c8b, ...)` | Status cell is `BUILT (...)` and PR / exact-head SHA column is `n/a` (`business-mobile PR 63` appears inside Status text without an exact-head SHA) |
| INC-03-2 | §3 | `IMPLEMENTED (...)` | Status is `IMPLEMENTED` (not BUILT/CI_VERIFIED); no PR |
| INC-04-1 | §3 | `NOT_STARTED` | Status is `NOT_STARTED` (not BUILT/CI_VERIFIED); `n/a` PR |
| INC-09-1 | §3 | `IMPLEMENTED` | Status is `IMPLEMENTED` (not BUILT/CI_VERIFIED); PR column gives merge SHA `9316d08b` only |
| INC-08-1 | §3 | `BUILT (merged a05c6aad, ...)` | Status cell is `BUILT (...)` and PR / exact-head SHA column is `n/a`; no PR + exact-head SHA pair |
| INC-05-1 | §3 | `BUILT (merged 4ac4322, ...)` | Status cell is `BUILT (...)` and PR / exact-head SHA column is `n/a`; no PR + exact-head SHA pair |
| INC-06-1 | §3 | `BUILT (merged 8ebf9ddf, ...)` | Status cell is `BUILT (...)` and PR / exact-head SHA column is `n/a`; no PR + exact-head SHA pair |
| INC-10-1 | §3 | `IMPLEMENTED` | Status is `IMPLEMENTED` (not BUILT/CI_VERIFIED); PR column gives merge/squash SHAs only |
| INC-11-1 | §3 | `NOT_STARTED` | Status is `NOT_STARTED` (not BUILT/CI_VERIFIED); `n/a` PR |
| GOV-1 | §4 | `IN_PROGRESS` | Governance row; Status not BUILT/CI_VERIFIED, no package PR/exact-head SHA |
| GOV-2 | §4 | `NOT_STARTED` | Governance row; Status not BUILT/CI_VERIFIED, no package PR/exact-head SHA |
| GOV-3 | §4 | `DONE 25 Dec` | Governance row; Status `DONE` (not BUILT/CI_VERIFIED) |
| GOV-6 | §4 | `NOT_STARTED` | Governance row; Status not BUILT/CI_VERIFIED |
| GOV-7 | §4 | `NOT_STARTED` | Governance row; Status not BUILT/CI_VERIFIED |
| GOV-4 | §4 | `NOT_STARTED` | Governance row; Status not BUILT/CI_VERIFIED |
| GOV-5 | §4 | `NOT_STARTED` | Governance row; Status not BUILT/CI_VERIFIED |
| ADO-2 | §4a | `CI_VERIFIED` | Status bare `CI_VERIFIED` and PR 546 exact head `900fe39b` named, but PR 546 is in the marketplace repo (patient app), outside the two named read-only repos (`business-mobile`, `contracts`) and outside active scope |
| ADO-4 | §4a | `CI_VERIFIED` | Status bare `CI_VERIFIED` and business-mobile PR 64 named, but row states only `MERGED 96813fe` (a merge SHA, no exact-head SHA named) |
| ADO-5 | §4a | `CI_VERIFIED (QR encoder only...)` | Status cell is not bare `CI_VERIFIED`, names no exact-head SHA (only marketplace PR 547 merge `452ae4e3`), and marketplace repo is outside named read-only repos |
| ADO-7 | §4a | `NOT_STARTED (...)` | Status starts `NOT_STARTED`, not BUILT/CI_VERIFIED; `n/a` PR |
| ADO-8 | §4a | `CI_VERIFIED for the six W392 items...` | Status cell is not bare `CI_VERIFIED` and spans Clinic, pharmacy, lab and dental repos outside the named read-only repos |
| BK-01 | §5 | `ASSIGNED` | Backlog item row; Status `ASSIGNED` (not BUILT/CI_VERIFIED capability/package claim) |
| BK-02 | §5 | `ASSIGNED` | Backlog item row for this task; Status `ASSIGNED` |
| BK-03 | §5 | `MERGED` | Backlog item row with Status `MERGED` (not BUILT/CI_VERIFIED); W393 independent review already referenced by tracker |
| BK-04 | §5 | `ASSIGNED` | Backlog item row with Status `ASSIGNED` in tracker (separately observed merged on `origin/main` as PR #613 squash `fdadbd4e`, outside BK-02 audit scope) |
| BK-05 | §5 | `READY` | Backlog item row; Status `READY` |
| BK-06 | §5 | `READY` | Backlog item row; Status `READY` |
| BK-07 | §5 | `READY` | Backlog item row; Status `READY` |
| BK-08 | §5 | `READY` | Backlog item row; Status `READY` |

## 6. GitHub API budget accounting (honest overrun disclosure)

- Budget given by handoff: **at most 40 GitHub API calls total**.
- Data API calls actually issued by this session (counted from the command ledger, conservative unit = one `gh pr view` or one data `gh api` invocation): **55** (`MEASURED` count of commands issued):
  - **35** `gh pr view` GraphQL calls: pass 1 ran 2 calls per PR across 17 unique PRs = 34 calls (should have been 17 calls with a single combined `--json` projection), plus 1 combined re-run on PR 54. A paired `/rate_limit` reading before and after the single PR 54 call showed `graphql.used` moving `0 -> 1` (`MEASURED` 1 GraphQL point per `gh pr view`).
  - **20** `gh api` data GET calls (`2 + 1 + 7 + 6 + 3 + 1 = 20`): 2 recursive tree fetches (`git/trees/main?recursive=1` — the second repeated the first unnecessarily instead of reusing its output), 1 `commits/main` sha lookup, 7 tarball raw downloads (6 in the batch plus 1 biometrics re-download for the second-run spot check), 6 `.sha256` sidecar downloads, 3 `check-runs` spot checks, and 1 backend-components `package.json` raw fetch.
  - Plus **5** `gh api rate_limit` calls to the unmetered `/rate_limit` endpoint (not counted in GitHub's core/graphql quotas).
- Result: **overran the 40-call budget by 15 calls** on command count (55 issued vs 40 budget). Measured `/rate_limit` readings did not move 1:1 with command counts between observations (initial `core.remaining` 4853 and `graphql.remaining` 4554; later `core.remaining` 4843 and `graphql.used` 0; a paired before/after around one `gh pr view 54` call then showed `graphql.used` moving `0 -> 1`). Budget compliance above is therefore judged by our own command count, never by counter deltas between windows.
- Root cause and corrective rule (for knowledge note): splitting `--json` fields into two `gh pr view` calls per PR doubled PR cost (34 instead of 17) and pushed total calls over 40. A single `gh pr view --json number,state,mergeCommit,headRefOid,statusCheckRollup` per PR (17 calls) + one cached tree response (1 call) + 6 tarballs with sidecar comparison done via tarball bytes alone or 1 combined query would be ~24-30 calls, inside 40.

## 7. Local validation (V6) — real commands, exit codes, outputs, failures

No failure was hidden; two repo checks returned non-zero exit codes in this worktree for the reasons below. No code failure caused by the agent occurred (docs-only change), and one self-inflicted process mistake did occur and is disclosed in §6 (API call budget overrun by splitting `gh pr view` calls; corrected procedure stated, not hidden).

1. `bash scripts/docs-doctor.sh` (run in worktree root, exit status **1**):
   ```text
   Kiorly documentation portal — doctor

   ✗ node_modules missing. Run: npm install
   ```
   Explanation (`CODE-READ` of `scripts/docs-doctor.sh`): the script has `set -euo pipefail`, checks `node_modules` first, then `apps/docs/content/piggymetrics/README.md` and TCP port `5175`. This worktree was created fresh without `node_modules` (`ls -d node_modules` -> `No such file or directory`). `npm install` was not run because installing dependencies is outside this docs-only task's file paths and not needed for a read-only markdown audit. **Outdated assumption flagged (V4):** backlog `17` and handoff field 13 say "`scripts/docs-doctor.sh` clean" as if it validated report markdown; it is a docs-portal runtime preflight script, not a markdown linter, and cannot exit 0 in a fresh worktree without `npm install`. After the report was written, `git diff --name-only` confirmed no file other than the report changed, and links in the report point to real paths read locally or GitHub PR URLs verified above.
2. `bash scripts/claims-check.sh _docs/agent-onboarding/evidence/BK-02-kuxf-verification.md` (run directly, exit status **1**):
   ```text
   [claims] 396 claim rows (108 active), 1 path(s) checked
   OVERLAP  _docs/agent-onboarding/evidence/BK-02-kuxf-verification.md  vs  Claude MH-PARENT (mh-sup02): _docs  [RUNNING: Hub PR #10 MERGED (e38c88b), FIXTURE_TESTED, not deployed. Next: Postgres-backed JobStore, then F03; Clinic del]
   STALE    Claude MH-PARENT (mh-sup02): undated status  (ask via mailbox REQUEST, do not edit their paths)
   Action: path is claimed. Send a mailbox REQUEST to the owner; stale owner: wait for the deadline, then use an additive file.
   ```
   Context (`CODE-READ` from canonical files, not guessed): `_docs/LLM_HANDOFF.md` line 45 already holds the coordinator pre-recorded claim row `| Kimi BK-02 (runner kimi) | ... | _docs/agent-onboarding/evidence/BK-02-kuxf-verification.md (NEW files only; claims-reviewed by W393) | kimi/bk-02 | none | ASSIGNED ... |` (observed on `origin/main`, untouched by this task). The assignment mailbox file front matter states `claims-reviewed: 2026-12-24T23:00Z W393; the only overlap is the broad stale MH-PARENT row on _docs; the file is NEW inside the onboarding folder (owner W384 DONE) and no other claim names it`. The runner also already posted `_docs/agent-mailbox/20261224T2322Z-kimi-to-claude-coordinator-ACK-BK-02.md` on `origin/main` (commit `ecc58e18`). So `claims-check.sh` exit 1 is caused solely by the broad stale `MH-PARENT` `_docs` claim that W393 explicitly reviewed; it is **not** exit 0 and is reported as such. A mailbox REQUEST was not sent because editing `_docs/agent-mailbox/**` is forbidden by this task's `paths` and the coordinator pre-authorized this exact path.

Tracker integrity check: `git diff origin/main -- _docs/kuxf/EXECUTION_TRACKER.md` empty; `sha256sum` of working file and `origin/main` copy both `8b3d37c4fdcc3ce2d5bd79c6fd76f77b5c2a5056a2a197bf311238e075ade918` (`MEASURED`). No tracker row edited by the verifier.

## 8. V8 acknowledgement quality and own-words ACK

Existing ACK artefact (`CODE-READ` of `_docs/agent-mailbox/20261224T2322Z-kimi-to-claude-coordinator-ACK-BK-02.md` on `origin/main`):
- File exists, is addressed `from: kimi`, `to: claude-coordinator`, `command: ack`, `in-reply-to` the BK-02 assignment, and contains an `ACK | ...` line with the correct task id, branch, and owned path.
- However, line 15 explicitly states: `Receipt was produced by the automated mailbox runner reading the assignment file; it is not a human relay.` Its `what I understood in my own words` segment mostly restates the assignment subject plus generic rules. Under `16-AGENT-HANDOFF-PROTOCOL.md` section 3 ("written by the assignee... in my own words (3 lines)"), the automated runner ACK is evidence of automated runner receipt (`relayed by runner / automated`), weak on assignee comprehension. It is **not** recorded here as a fresh interactive-session ACK.
- Challenge check (`16` section 3 / V8): the earlier V8 challenge for the onboarding round was already answered in `_docs/agent-mailbox/20261224T2303Z-kimi-to-claude-coordinator-ANSWER-v8-challenge.md` and marked PASS by W393 in `VALIDATION_CHECKLIST.md`. No BK-02-specific coordinator challenge file was found in `_docs/agent-mailbox/` matching `*kimi*` containing `challenge`.

Own-words ACK written by this interactive Kimi session (`16` section 3 format; also included in the PR body because `_docs/agent-mailbox/**` is outside owned `paths` and must not be edited in this task):

`ACK | kimi | 2026-12-24T23:26:34Z | BK-02 | mshall/kiorly-clinic kimi/bk-02 | _docs/agent-onboarding/evidence/BK-02-kuxf-verification.md | (1) I independently check only tracker rows with bare CI_VERIFIED/BUILT status and PR plus head/merge SHA evidence against read-only GitHub merge state, exact-head ci-required, tarball sha256 and package folder on main, and I never edit tracker rows. (2) Rows that fail that narrow filter are listed once as not covered with a reason, and all counts carry denominators and evidence labels. (3) I deliver only the one report file on kimi/bk-02 in one [skip ci] PR that the coordinator verifies and merges, never merging, deploying or touching flags myself, and I disclose API-budget or local-check failures plainly. | Claims-check exit 1 comes only from the W393-reviewed stale MH-PARENT _docs row; docs-doctor.sh exits 1 on missing node_modules; no task blocker | Report file committed and one PR opened on exact head for coordinator review`

Receipt state: `direct` in this interactive session and durably posted in the PR body (`CODE-READ` by reviewer possible there); mailbox-file receipt for this interactive ACK is `not posted` (barred by `paths`). V8 (and V4, V6, V9) PASS is **not** self-awarded: `VALIDATION_CHECKLIST.md` requires a different reviewer (coordinator or another agent system) to record the result. This report supplies the evidence for BK-02's mapped checks V4, V6, V8 and V9; reviewer verdicts are `UNVERIFIED` pending that review.

## 9. Four separate statuses and remaining items

- Implementation: `BUILT` (this markdown report written and verified against GitHub read-only responses; commit and PR details are on branch `kimi/bk-02`).
- TEST: `n/a` (docs/report only, nothing deployed; verification of the audited PRs' TEST status is outside the 5 objective cells and was not claimed — all audited rows themselves show TEST `NOT_STARTED` or `n/a`).
- LIVE: `n/a` (docs/report only; no LIVE deploy).
- Activation: `n/a` (no flag or runtime capability activated).

Open items / risks / UNVERIFIED list:

1. `scripts/docs-doctor.sh` could not exit 0 in this worktree (`node_modules` missing); coordinator reviewer should decide whether docs-only evidence plus markdown/link/diff checks suffice or a CI runner with dependencies should run it.
2. GitHub data API command count reached 55 against a budget of 40 (see §6 for exact ledger and cause). No further GitHub API calls were made after the spot-check batch.
3. Local jest test counts quoted in `ADO-1`/`ADO-3`/`ADO-6` and test-count claims in capability rows (`109`, `99`, `50`, `33`, `78` package tests) were not re-executed: `UNVERIFIED` by this task (CI `ci-required` `SUCCESS` on exact head is what was verified).
4. Flag catalogue version entries in contracts `main` and contracts package publication state were not queried: `UNVERIFIED`.
5. FYI mailbox to `all` requested in handoff field 16 could not be written into `_docs/agent-mailbox/**` because owned `paths` permits only this one report file and task rules explicitly forbid editing `_docs/agent-mailbox/**`. Final report + PR body carry the FYI content with generic subject (`BK-02 KUXF tracker verification report`). If the coordinator wants a mailbox file, the coordinator or runner (which owns those paths) should write it.

## 10. Learnings for `_docs/agent-knowledge/kimi.md` (fold in interactively after BK-01, not edited here)

- Always combine all needed fields into ONE `gh pr view --json ...` call per PR before checking rate cost; two split calls per PR turned a 17-PR audit into 34 GraphQL calls and, with extra raw/tree calls, overran the 40-call cap at 55.
- Capture and reuse one `git/trees/<sha>?recursive=1` result (or pass `--jq` filters inside a single `gh api` call) instead of re-fetching the tree; pin `?ref=<full-sha>` for tarball hashing so second-run sha256 checks are byte-identical.
- `origin/main` in the shared `.git` common dir changes under you when other worktrees fetch: record the exact tracker commit and content sha256 at read time, and note later `origin/main` movements.
- `scripts/docs-doctor.sh` is a docs-portal preflight (`node_modules`, content sync, port 5175), not a markdown checker; expect exit 1 in a fresh worktree and report it verbatim rather than running an unrequested `npm install` or summarizing it as clean.
- Runner ACK files prove the runner read the assignment file, not that the interactive model comprehended it; write the interactive own-words ACK in the PR body or session reply when mailbox paths are not in `paths`.
