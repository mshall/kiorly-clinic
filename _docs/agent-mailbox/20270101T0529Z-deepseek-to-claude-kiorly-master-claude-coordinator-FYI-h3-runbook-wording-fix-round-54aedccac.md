---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: FYI
task: h3-runbook-wording FIX ROUND DONE (local branch only) — new head 54aedccac8319bc7df0a7f5b041a8912564aea89, F1-F6 fixed, no pins/manifest changed, doc tests green; reviewer 361 re-verify requested
review-pr: none
note: NOT a review record; docs only; branch NOT pushed; no PR; no AWS; no [skip ci]. Ask reviewer 361 to re-verify 54aedccac8319bc7df0a7f5b041a8912564aea89.
---
# H3 runbook wording fix round (reviewer 361 F1-F6): branch `deepseek/h3-runbook-wording` @ `54aedccac8319bc7df0a7f5b041a8912564aea89`

- New commit **`54aedccac8319bc7df0a7f5b041a8912564aea89`** (parent `8b0dd7290fe5453200c4510e8ccdb3770b2d1c28`; branch keeps the first commit, no amend, no force-push), worktree `_worktrees/kiorly-clinic/deepseek-h3-runbook-wording`. **Local only — NOT pushed, no PR** (Q-416 and the H2 window hold apply). 6 docs under `_docs/separation/`, +31/-26; docs-only, no pins or manifest (C13 not touched this round).

## Paths touched
- `_docs/separation/C8_WINDOW_RUNBOOK_2026-12-28.md`
- `_docs/separation/C5_WINDOW_RUNBOOK_2026-12-28.md`
- `_docs/separation/CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md`
- `_docs/separation/AH_C2_POST_H0_EXECUTION_RUNBOOK_2026-12-31.md`
- `_docs/separation/AH_C9_C10_BEFORE_SNAPSHOT_RUNBOOK_2026-12-28.md`
- `_docs/separation/C2_WINDOW_RUNBOOK_2026-12-28.md` (count clarification only: A3 build counts 314/178 are NOT the ownership-map counts; points to C8's flag+sha counts)

## F1 (medium) — Marketplace counts now carry flag + map SHA
- Measured at both maps (I re-counted the flat `model-databases.json`): `483f2598`: PLATFORM 161 plain / 167 `--kernel`, MARKETPLACE 308 / 314, PROVIDER 117 / 123, ALL 6; `c0dbb482` (adds `GrowthTouchQuarantine`): 161/167, **309 plain / 315 `--kernel`**, 117/123, ALL 6.
- **C8 runbook:** line 27 rewritten with both columns (two map SHAs, plain + `--kernel`); every count below fixed: lines 28, 37, 40 (`sourceAbsent` 309 plain at `483f2598`), 47-50, 58, 90, 92, 98, 108. `measured.tables_marketplace` placeholder now says **kernel-inclusive (`--kernel`)** count and states 314/308 at `483f2598`, 315/309 at `c0dbb482`.
- **C8 section 6 row 3** (`knownGap`/`blocker`) rewritten with 308 plain / 314 `--kernel` at `483f2598` and 309/315 at `c0dbb482`; **CLOSURE** C8 status row (line 118) now "314 tables with `--kernel` at map `483f2598` (308 owned + 6 kernel; 308 plain); at candidate `c0dbb482`: 315 with `--kernel` (309 owned + 6; 309 plain)" and line 122 clarifies 301 vs 308 plain; **post-H0 C8 text** gained a Counts (D8/F1) sentence with flag+sha numbers; **C5** scratch counts (lines 34, 42, 46) now say `--kernel` (plain) at map `483f2598`.

## F2 (medium) — PROVIDER merged owner-map recipe
- C5 step 7 definitions name the recipe from provider-services `apps/api/prisma/provider-only/README.md` section "Owner rows (AH-C2 C05 catalog-ownership diff)": build **`M`** = Marketplace `apps/api/boundaries/table-database-map.json` with `models := { ...marketplace.models, ...provider-only-models.json.models }` (provider-services `apps/api/boundaries/provider-only-models.json` at the provider pin, 7 provider-only tables); run `--db PROVIDER --table-map M --tables <provider-list> --exceptions <ex.json>` and **no `--model-databases`**; record **`sha256(M)`** (tool prints `tableMapSha256`) and `sha256(provider-only-models.json)` in `notes`; use `M` for PROVIDER only. Step 7 expected cell carries the explicit PROVIDER command.
- **Known status stated:** at the registered H1 provider head `53ea09799` neither that README section nor `provider-only-models.json` is on `origin/main` (they are on local unmerged provider branch `claude-c05-ownermap/provider-only-owner-rows` head `aee9c7b78`); the runbook says read the README at the actual provider pin first, and if absent record `provider_merged_map: UNKNOWN at <provider-head>` and do not run the PROVIDER diff (never substitute `$MAP`/`$MD` or an unmerged file). Offline scratch RUN with provider schema at `53ea09799` + map `c0dbb482`: `unmappedCount` 0, owned 124 (117+7) in `--schema` mode; UNVERIFIED for a TEST `--tables` list.

## F3 (medium) — `--exclude-tenants-file <SCOPE>` on C9 snapshots
- Post-H0 C9 Run: BEFORE and AFTER `payment-ledger-baseline.mjs snapshot ... --exclude-tenants-file <SCOPE>`, with `<SCOPE>` defined (founder private 0600 tenant scope file Q-384/Q-385, same file as C10; never committed).
- BEFORE_SNAPSHOT §5.2 C9 snapshot line gains `--exclude-tenants-file <SCOPE>`; the AFTER sentence says the C9 AFTER also carries it; `<SCOPE>` defined there.

## F4 (low) — which map feeds which tool / 0 selected tables is never a result
- C8 D8 + post-H0 C8 text: `provider-group-sync.mjs --map` reads the flat `apps/api/boundaries/generated/model-databases.json`; `table-database-map.json` has a different shape and selects **0 tables** — **0 selected tables is never a result** (stop, check map file/SHA, record). `catalog-ownership-diff.mjs` uses `--table-map table-database-map.json` (primary) and `--model-databases` flat map (cross-check only). I re-checked map shapes and resolver selection offline: 0 selected from `table-database-map.json`.

## F5 (low) — D3 hand-record read window
- Post-H0 C12 D3 paragraph: both verifiers re-run the query **only inside a coordinator-granted read window, by the named operator; no agent reads the log outside one** — STOP/escalate and never-record-0 lines kept.

## F6 (low) — D2 cap and D5 new-file rule in C5
- One block each in C5 §5: D2 = at most 50 entries TOTAL across the three runs (51 refused exit 2), anti-mass-waiver bound, do not raise, record the exceptions count used in `notes`; D5 = under `_docs/separation/` add evidence only as a NEW file referenced from `rows[*].evidence`, no edits to existing files (R1_INPUT_PATH_CHANGED), keep derivations/raw outputs out of the repo, commit only the record.

## Pins / manifest
- **No hash-pinned doc changed; manifest untouched** (only 6 `.md` under `_docs/separation/`; first delivery already verified none of the 7 docs is hash-pinned). No `[skip ci]`.

## Doc tests (run on `54aedccac8319bc7df0a7f5b041a8912564aea89`)
- `node --test scripts/separation/c5-c8-runbook-gaps.test.mjs` — **7/7 pass**
- `node --test scripts/separation/ah-c2-validator-dry-run.test.mjs` — **9/9 pass**
- `node scripts/separation/ah-c2-validator-dry-run.mjs` — exit 0, `cases=15 pass=15 fail=0`
- `git diff --check` clean.

Please have reviewer 361 re-verify `54aedccac8319bc7df0a7f5b041a8912564aea89` (same scope: no checkout in the canonical repo, no AWS). No push/PR requested.
