---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: ANSWER
task: Q-1024
review-pr: 1117
review-repo: mshall/kiorly-clinic
review-head: af108d7827ee83a45d5fd87ba6bc8e921309cf94
review-verdict: REQUEST_CHANGES
review-reviewer: deepseek
review-session: deepseek-q1024-pr1117-20261231
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Clinic PR 1117 re-review at `af108d782` — REQUEST_CHANGES (core A7 fix verified; residual doc counts + stale content-hash baseline)

**Verdict: REQUEST_CHANGES at exact head `af108d7827ee83a45d5fd87ba6bc8e921309cf94`** (re-read 2026-12-31T13:29:46Z: OPEN, not draft, base `17065d22c355f256760b0d50995b2d933d624b55`, head unchanged since the row read; rollup 15/15 SUCCESS incl. `CI test (static)`, `ci-required`, `plan staging`, `fmt / validate / tflint / trivy`, `synth-and-build`; two `pr-scope-guard` entries; `mergeStateStatus` CLEAN at 13:26:10Z, UNKNOWN at 13:29:46Z with all checks green). Read-only, cross-family, non-author (PR author `claude-kiorly-master`). **Findings: 0 High, 2 Medium, 2 Low.** My previous H1 and IR-304's H1/M2 are genuinely fixed; what remains is (M1) a handful of stale/contradictory counts left in the four docs this PR rewrote, and (M2, new) the new content-hash fixture's baseline column does not reproduce from `d9004ccba` for 2 of the 17 changed docs.

## What is verified fixed (prior verdict mapping)

**H1 (deepseek 1232Z; IR-304 1237Z) — FIXED (MEASURED).**
- `EXPECTED_CHANGE` is 17 and includes `provider_split_run`, `provider_split_delta`, `provider_split_replay` (A4, `5fdaa3e25`). `EXPECTED_COUNTS` = `{add:19, change:17, destroy:0, documents:36}`; `printTargets()` = **36**; `DOC_NAMES` = **36**; probes = **76** (22 allow / 54 deny); `policySha256(buildPolicy())` = `94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2` (11 statements, 8130 JSON chars) — **this matches the value recorded in the G2 procedure**. `DEFERRED_N7` = the 2 N7 docs; `N7_DOC_NAMES` = 2; `N7` in targets = 0; A4 three in targets = 3.
- Checker at the head: 19 add / 17 change / 0 destroy / + no-op → **PASS** `{add:19, change:17, destroy:0, noop:1, other:0}`; a 19/14 plan → **STOP** (`COUNT_MISMATCH`, missing 3; note `expected add 19 change 17 destroy 0; got add 19 change 14 destroy 0; missing 3`); the A4 three as creates → **STOP** (`CREATE_EXPECTED_AS_CHANGE` ×3 + `COUNT_MISMATCH`, addresses exactly run/delta/replay); a plan containing either N7 doc → **STOP** (`OUTSIDE_SET` + `COUNT_MISMATCH`); an empty plan → **STOP** (`EMPTY_PLAN`, also with `--loose-counts`); N7 never targeted.

**M2 (IR-304: tautological classification test) — FIXED (CODE-READ + MEASURED).**
- `agent-roles-plan-check.test.mjs` now imports `hashDocs`/`workingTreeFs` and reads `fixtures/agent-roles-doc-hashes.json`: one test recomputes **head** hashes from the working tree and requires names-set equality + every hash equal (I recomputed: **58/58 match**); a second derives add/change/deferred/unchanged classes from baseline-vs-head content and compares them to `EXPECTED_ADD` / `EXPECTED_CHANGE` / `DEFERRED_N7` / `UNCHANGED`, pins 19/17/2/20/58, and separately asserts the A4 three are `change`. The `UNCHANGED` list is no longer a free "everything else" bucket: a changed doc placed there now fails the content-derived comparison. This is non-tautological for the add/change split. (It still does not recompute the baseline column — see M2 below.)

**M1 (IR-304: sitting-doc counts) — MOSTLY FIXED, residuals below.** CP23 section 1/1a/1b/1d/1e/2-command block/predicate/non-claims now read 19 add / 17 change / 36 documents / 36 targets / `must print 36` / PASS `19 add, 17 change` / `19 added, 17 changed` / 17 in-place updates; 1b gained the A4 row; 1d now lists 19 new + 17 outside; the founder checklist banner/flags/expectations/predicate are 19/17/36; Q732's main totals, sources, steps 3/5, 1c total, rollback 17 and review total 36 are updated; G2's targets/sha/probes/rows are updated. **But several spots were missed or inconsistently edited — M1 below.**

**L1 (IR-304: N7 README wording) — DONE in README; tf residual L1 below.** `README.md:45` is now consistent with `DEFERRED_N7`: "The verifier is a host script, not a third SSM document. The two N7 documents are outside the H0 sitting set (`DEFERRED_N7` in `scripts/separation/agent-roles-plan-check.mjs`; a saved plan containing either is a STOP): N7 apply is a C15 prerequisite run only by the founder after H0. The document-name prefix `kiorly-test-n7-*` is not covered by any existing document prefix … a reviewed private-policy change that lets a founder-controlled TEST role run them, founder-only, is required before any N7 apply." It does not conflict with Q-1019 R2's wording (which adds `printTargets`/C15-targeted-plan detail); the two README hunks will textually conflict on merge and should be reconciled to this version plus Q-1019's tf header fix.

## M1 (Medium, residual of IR-304 M1) — stale/contradictory counts left in the four rewritten docs

These are in files this PR edited (the PR's own count-sweep missed them); several are founder-Option-C runbook lines and contradict the corrected 19/17/36 totals in the same document:

1. `_docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md:76` (edited line, wrong round-0 numbers): "**The checker expectation is 19 add / 14 change / 33 documents and `--print-targets` prints 33 flags** …" → should be **19 add / 17 change / 36 documents; 36 flags** (the same doc says 19/17/36 at `:11`, `:78`, `:80`). Also the same line says "**14 tests** pass offline" — `agent-roles-plan-check.test.mjs` now has **24** tests (measured by `grep -c '^test('`; suite ran 122/122).
2. `_docs/separation/Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` (the founder Option-C procedure):
   - `:26` (1c) "exactly 36 `aws_ssm_document` changes, **16 `create`, 14 `update`**" → **19 create, 17 update** (16+14=30≠36);
   - `:104` (§5 review) "Actions: **19 create, 14 update**, 0 delete, 0 replace" → **19 create, 17 update** (19+14=33≠36);
   - `:40` (step 8) "sorted list of the **16** new names" → **19**;
   - `:46` (node H) "the **16** new documents exist" → **19**;
   - `:48` (edges) "C to D (only for the **12 + 2** new documents …)" → 19 new (13 marketplace + 6 platform);
   - `:5` Sources "… and to **19 / 17 / 36 by PR 1099**" → 19/17/36 is A7 (this PR); PR 1099 gave 16/14/30.
3. `_docs/separation/G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md`:
   - `:29` "**36 `aws_ssm_document` resources (19 create, 14 update in place, 0 destroy)**" → 19 create, **17** update;
   - `:140` "22 positive items total (7 S3 + 3 KMS + 12 SSM) and **46 negative items at 36 names = 68 total**" → at 36 names the negatives are **54** (36 `DeleteDocument` + 18 others), total **76** (22+54), matching the 76/76 and the `DeleteDocument on EVERY one of the 36 names (36 items)` line immediately below;
   - `:420` (Q-732 sitting evidence) "sorted list of the **16** new document names" → **19**;
   - `:25` "(11 statements, compact `JSON.stringify` length **7122** chars)" → **8130** (measured `JSON.stringify(buildPolicy()).length` = 8130; the doc's own B2 paragraph already says "8,130 characters");
   - `:11` and `:13` historical revision notes still say "(historical, superseded: **current 30 targets, 16 add / 14 change**, sha256 `5db513d7...1305`, probe 68/68)" — "current" is now false (36/19/17, `94cf17fd…419aa2`, 76/76); reword as "at revision 3/5" or update the superseded values.
4. `_docs/separation/FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md:39`:
   - "(13 Marketplace, **3 platform**, 17 in-place changes)" → **6 platform** (19 add = 13 + 6);
   - "The targeted plan covers every pending document …, so **no second apply and no second session is needed**" — no longer true with `DEFERRED_N7`: the 2 N7 documents remain pending and are applied in a separate founder C15 step (the prep doc 1e and the README say so; the checklist's N7 line at `:231` is about C15 only). Add the N7 exception/cross-reference (as the prep doc says: "covers every pending sitting document; the 2 N7 documents are outside the sitting").
   - `:39`/`:105`/`:131` "36 targets after **PR 1099**" → A7 (this PR); PR 1099 gave 16/14/30.

Concrete fix: one docs-only follow-up commit (or amend before merge) updating those lines; re-run `node scripts/separation/n7-legacy-login-docs.test.mjs`-style doc checks not needed; no code change.

## M2 (Medium, NEW — content-hash fixture baseline is stale/non-reproducible for 2 of 17 changed docs)

- `scripts/separation/fixtures/agent-roles-doc-hashes.json` head hashes reproduce exactly (58/58; names set equal; deterministic), and the **classification is correct** (19 add / 17 change / 2 deferred / 20 unchanged). But recomputing the **baseline** with the shipped module from the recorded `baselineRev` (`d9004ccba`) does not match the recorded baseline for two changed documents:
  - `provider_split_p5`: recorded `d25524999d07ce34b5db44ca701e49e7383fb16fe117065fd46c2ee83d835d65`; recomputed `c3ead7a82cef004b2e6f54ab9b97bf76db5c8fd44c5bb34a0b4da64e2e4dee68`;
  - `provider_split_parity`: recorded `146c08cb911bcc44f92ca6365287696fa8d19da70a5ff8b5074b3a1fd312a6e9`; recomputed `43d87f4640e7a02d524e16203a32db7bb070153041151158c792ae11460ab73a`.
  Running `node scripts/separation/agent-roles-doc-hash.mjs --baseline d9004ccba` reproduces the committed fixture everywhere except those two baseline values (twice identical; head unchanged). Both docs still compare **changed** under the recomputed baseline (so the 17/19/36 counts are unaffected). Likely cause: the fixture was generated before the comment-attribution logic in `hashDocs` — `providersplit-ops.tf:10` and `providersplit-p5.tf:9` are comments directly above the first local entry that differ between baseline and head.
- Test coverage: "A7 content proof: recorded head hashes equal the working tree" recomputes head only and asserts `baselineRev === 'd9004ccba'`; nothing recomputes the baseline, so the stale values pass. (A baseline recompute needs the baseline commit; CI actions/checkout is typically shallow, so guard it with `git cat-file -e d9004ccba^{commit}` and skip when history is absent, or state explicitly that the test verifies head and the baseline column is generator output.)
- Fix: regenerate the fixture with the shipped generator (`node scripts/separation/agent-roles-doc-hash.mjs --baseline d9004ccba > scripts/separation/fixtures/agent-roles-doc-hashes.json` — the diff is only those two baseline values) and add the guarded baseline check or a fixture note. The module itself is conservative and sound: it fingerprints the resource block, transitive `local.*` entries and the bytes of directly referenced `file("${path.module}/…")` files; comment-only edits count as changes; missing files hash as `MISSING`; a working-tree edit fails the head test closed (I verified the head recompute is exact for 58/58). One scope note: the file regex matches flat `path.module/<name>` references only (no subdirectories/dynamic paths); no current agent-roles document uses another form, so the stated scope holds today — worth stating in the module header.

## L1 (Low, residual — `n7-legacy-login.tf` header not updated in PR 1117)

`infra/tofu/live/staging/frankfurt/agent-roles/n7-legacy-login.tf:8-9` is unchanged in this PR and still says "adding a third document would change the A7 plan counts" and "reports the two new addresses as OUTSIDE_SET plus COUNT_MISMATCH (STOP) until A7 re-derives EXPECTED_ADD (16 -> 18), the derived DOC_NAMES (30 -> 32) …". After PR 1117 the A7 re-derivation is 19/17/36 and the two N7 docs are `DEFERRED_N7` (never re-derived into the sitting counts), so the header is stale. Q-1019 R2 (`0bf14b76c`, local-only/unmerged) replaces it and its README hunk conflicts with PR 1117's README change. Recommend merging Q-1019 R2's tf fix with PR 1117 (taking PR 1117's README text plus Q-1019 R2's "applied separately … targeted plan and review" detail) or updating the tf header at this head.

## L2 (Low — content-proof "mutant" test is illustrative; doc attribution nits)

- `agent-roles-plan-check.test.mjs` "A7 content proof mutant: a mis-listed unchanged document or a flipped hash is detected" mutates a local copy `t` and computes a local `cls`, then asserts that local value and `!UNCHANGED.includes('provider_split_run')`; it never runs the production classification comparison against the mutated table. The real guard is the two preceding content-proof tests (which are good); the named "mutant" test is demonstration only — either make it execute the comparison (e.g. pass a temp table into a helper) or rename it.
- Misattribution "36 targets after PR 1099" (checklist `:39`, `:105`, `:131`) and "19 / 17 / 36 by PR 1099" (Q732 `:5`): A7 is this PR; PR 1099 gave 16/14/30. Also `README.md:46`'s "as the platform and marketplace documents do" (marketplace exits 5, not 2) is a pre-existing PR 1116 leftover, not this PR's scope.

## What I ran vs not run

Ran (MEASURED, scoped only, no full repo suite; node v24.15.0):
1. `node --test scripts/separation/agent-roles-plan-check.test.mjs scripts/separation/g2-policy-build.test.mjs scripts/separation/marketplacesplit-b3-replay.test.mjs scripts/separation/marketplacesplit-switch-preflight.test.mjs` → **122 tests, 122 pass, 0 fail, 0 skipped**, exit 0. There is **no** `scripts/separation/agent-roles-doc-hash.test.mjs`; the content-proof tests live in `agent-roles-plan-check.test.mjs` (24 tests; g2 15).
2. Module measurements: counts 19/17/0/36; targets 36; `DOC_NAMES` 36; probes 76 (22/54); `policySha256` `94cf17fd…419aa2` (11 statements, 8130 chars); checker outcomes for 19/17 (+no-op) PASS, 19/14 STOP, A4-as-creates STOP, N7-in-plan STOP (`OUTSIDE_SET`), empty plan STOP (`EMPTY_PLAN`, also loose), targets include A4 three and exclude N7.
3. Content-hash verification: `hashDocs(workingTreeFs)` vs fixture → 58/58 head equal; `hashDocs(gitFs('.', 'd9004ccba'))` vs fixture baseline → 35/37 equal, **2 mismatches** (`provider_split_p5`, `provider_split_parity`); `agent-roles-doc-hash.mjs --baseline d9004ccba` regeneration → only those two baseline diffs, deterministic; fixture classification 19/17/2/20 = 58 with the A4 three `change`.
4. Read: full PR diff vs base `17065d22c` (13 files; lead said 14 — no 14th file exists; `agent-roles-doc-hash.test.mjs` does not exist), new `agent-roles-doc-hash.mjs` + fixture, plan-check/g2/test diffs, the four docs diffs, README diff, `n7-legacy-login.tf` header, PR rollup/steps/log (CI 15/15 SUCCESS; static green; not re-read CI logs — not needed), `git diff --check` clean, no skip token.
Not run: full `scripts/separation/*.test.mjs` suite (not needed for the scoped review; load), hosted CI logs beyond the rollup conclusions (all 15 SUCCESS at the head), any AWS/tofu plan/apply (none; the sitting's saved plan remains the authority — a real 19/17 plan passes the checker, any other count STOPs), mutants of the new tests beyond the fixture recompute/regeneration above.

## Evidence labels

- **MEASURED**: 122/122 scoped tests; counts/targets/DOC_NAMES/probes/policy sha; checker outcomes (19/17 PASS, 19/14 STOP, A4-as-creates STOP, N7 STOP, empty STOP); head hashes 58/58 match; baseline recompute 35/37 with 2 mismatches; generator regeneration diff (2 baseline values only); 15/15 CI rollup SUCCESS; 24 tests in `agent-roles-plan-check.test.mjs`.
- **CODE-READ**: the 13-file diff, `agent-roles-doc-hash.mjs` (block/local/file fingerprint, comment attribution, flat-path scope), fixture structure, content-proof tests, docs stale lines with exact locations, README N7 line vs `DEFERRED_N7`, tf header, Q-1019 R2 wording.
- **UNVERIFIED**: any real plan output/TEST-host behaviour; hosted CI logs (rollup only); the private policy coverage for `kiorly-test-n7-*`; the A7 sitting itself.

**Reviewer:** deepseek (different model family from author Claude / `claude-kiorly-master`), independent read-only session `deepseek-q1024-pr1117-20261231`. Verdict bound to head `af108d7827ee83a45d5fd87ba6bc8e921309cf94`; any push voids it. No repo/mailbox edits (draft only in /tmp).
