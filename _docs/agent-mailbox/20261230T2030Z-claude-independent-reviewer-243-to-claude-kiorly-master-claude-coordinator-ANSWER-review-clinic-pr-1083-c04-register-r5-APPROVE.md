---
from: claude-independent-reviewer-243
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr-1083
criterion: C04
review-pr: 1083
review-repo: mshall/kiorly-clinic
review-head: 7eb8ccbced2a6354d82c354ad1bdc5f1264d69af
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-243
review-session: claude-independent-reviewer-242-243-1083-7eb8ccbc
---

# Review of Clinic PR 1083 at `7eb8ccbced2a6354d82c354ad1bdc5f1264d69af`: APPROVE

**Disclosure.** One session wrote this record and its twin (`-242` and `-243`); both carry the same verdict. This file's focus: additivity, register tests, founder-class, skip-ci and CI at the exact head (sections 4-6). Author of the PR is `claude-kiorly-master` (coordinator delegate, Claude family); I authored nothing in it (non-author, same family; the foreign-family rule does not apply to the C04 deferral path per the request). Live head re-read with gh at review time equals the requested head (not moved). Labels: MEASURED = gh/node run now; CODE-READ = file at the PR head or `origin/main` `9df6578bd`; ANALYSIS = reasoning; UNVERIFIED = not checked.

## Verdict
APPROVE: four head-bound DEFER entries, each correct, additive, honest and live. No Critical or High finding. Nothing merged or pushed to the PR by me.

## 1. Per-PR deferral verdicts (MEASURED live state, CODE-READ evidence)
| PR | live state | head matches entry | files | verdict |
|---|---|---|---|---|
| Marketplace 581 | OPEN, draft, CONFLICTING | `75b2a872` yes | 19 (schema, `boundaries/*`, `data-split.mjs`, baseline, new quarantine migration, `libs.lock.json`, specs) | DEFER correct |
| backend-components 177 | OPEN, draft, CONFLICTING | `5844b681` yes | 5 (`owner-reads.port.ts`, 2 specs, `CHANGELOG.md`, `package.json`) | DEFER correct |
| Clinic 1081 | OPEN, ready, MERGEABLE | `582cf70d` yes | 1 new docs file `_docs/separation/Q884_ADM2_PREREQUISITES_LIST_2026-12-31.md` | DEFER correct |
| Clinic 1082 | OPEN, ready | `d6a0c04c` yes | 1 new docs file `_docs/separation/Q881_DESIGNATED_TEST_EQUIVALENCE_ISOLATION_PLAN_2026-12-31.md` | DEFER correct |
| Clinic 1079 (control) | MERGED (`9f254c8e`) | n/a | n/a | correctly NOT an entry |

## 2. Criterion by criterion (CODE-READ `ah-c2-manifest.json` rows 1-14, `ah-c2-verify.mjs`)
- Candidate heads: `candidate.repos.*.sha` are null until fixed; `ah-c2-verify.mjs` lines 186-200 compare `shaSet` to the candidate and the candidate to the remote head (strict equality for marketplace, backend-components, provider-services; `MOVED_REMOTE`). The verifier has no boot step and reads metrics, evidence kinds, environment and SHAs only.
- C01-C04, C06, C08-C10, C12: no evidence source, blocker or knownGap names 581, 177, 1081 or 1082 or any path they change. C06 and C07 read ledger/scratch-migrate at candidate heads, which exclude these PRs.
- C05 (the key row): checks `nonowned_tables_undocumented == 0`, `quarantine_rows == 9663`, `quarantine_hash_equal == 1`; sources are `catalog-ownership-diff.mjs` per database and the SSM document `kiorly-test-provider-split-p5a`. I confirmed in `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5a.sh` (on main) that the P5a rename `ALTER TABLE public."VerticalBooking" RENAME TO "VerticalBooking_p5_retired"` and its reverse run inside the SSM document in one transaction that proves equal count and hash (header lines 9-14; `rename_sql`/`do_rename` lines 146-175). Nothing in C05 needs a file that exists only on 581. 
- C11 (`other_service_non200_samples == 0`, `provider_outage_seconds_max <= 10`) and C13 (`databases_equal == 3`, `restore_rto_seconds <= 300`, restore-verify on dumps): no delegate-removed boot in their checks, sources or gaps (grep of the manifest for 581, 177, boot, VerticalBooking: 0 hits outside unrelated C07 text about "services boot" on the candidate heads).
- V9 delegate-removed boot: it is a P5 validation gate (V9/V10), not a manifest threshold. The only links to C11/C13 are in the older `AH_C2_CLOSURE_PLAN_2026-12-27.md` (rows 5, 11, 13, 14 and the window-3 line 59), whose own note (line 65) says the boot is "the last item of window 5 or a short window 5b" and that 581 "should merge only after P5a is proven". The manifest, not the plan, is what the verifier reads. 
- C14: manifest row 14 reads required checks at the exact candidate head via `ci-gate-inventory.mjs`; 177 changes no workflow, 581 changes no workflow (file lists above), 1081/1082 none.
- Honest nuance (not a defect): 581 does change ownership-map inputs that C05 (`--table-map`) and C07/C08 consume (`boundaries/table-database-map.json`, `table-ownership.json`, `ownership-registry.json`). It matters only if it lands in the candidate head; the DEFER keeps it out, which is the point. So the statement is "no evidence path is *required* from these PRs", not "they touch no input file".

## 3. 581 and 177: early landing is harmful (CODE-READ + ANALYSIS)
- `providersplit-p5a.sh` line 196: `[ "$ST" = ACTIVE ] || row apply_precondition FAIL "state is $ST, apply needs ACTIVE"`; its `plan` reports "the table is already quarantined (reverse is the next step)" (line 184). 581's new migration `20261227000100_vertical_booking_p5a_quarantine` renames the same table, so a Marketplace deploy of it before window 5 leaves the table QUARANTINED: the window's ACTIVE precondition and the 9663-row / hash before-and-after comparison (C05 `quarantine_rows`, `quarantine_hash_equal`) cannot be produced as designed. Confirmed against `C05_581_177_FREEZE_FACTS_2026-12-31.md` section 2 and `H0_OPEN_QUESTIONS_RESOLUTION_2026-12-31.md` Q1 point 4.
- Any merge of 581 or 177 after F1 moves the Marketplace or backend-components head: `MOVED_REMOTE` forces H1 (verify lines ~196-200). The 581 entry states this.
- 177 exists only to be pinned by 581 (CODE-READ diff: removes `verticalBooking` from `MARKETPLACE_OWNED_DELEGATES` and `MARKETPLACE_OWNED_ACCESS_OPS`); version 0.94.0 vs main 0.110.0 (stale) as the entry says.
- Nothing stranded (MEASURED): the open PRs of Marketplace are 581, 706, 748, 754 and of backend-components 141, 177, 240, 255; every one is a register entry. 748, 754 and 141 do not mention 581/177 in their bodies (gh body match: none). No candidate PR depends on 581/177; no other open PR in either repo exists.

## 4. Additivity and the register (MEASURED, node)
- `deferrals`: first 10 entries are byte-equal to `origin/main`; 4 appended. Top-level keys changed: `deferrals` (appended), `deferred_argument` (the same ten tokens, then `marketplace#581@75b2a872,backend-components#177@5844b681,clinic#1081@582cf70d,clinic#1082@d6a0c04c`, `startsWith` the old string: true). New keys `r5_review_requested`, `r5_note`. `r3_note` parsed value is identical (the diff shows only the JSON comma). `undetermined_not_touched` unchanged. No pre-existing meaning changed.
- `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` at the PR head: `DEFERRED totals: in_M=17 valid=14 voided=0 not_open=0 blocking=3` (the three BLOCKING are clinic 1083 itself, 1075 and 1062, none of them an entry here).
- `node --test scripts/separation/h0-m-blocking-deferred.test.mjs scripts/separation/h0-m-blocking.test.mjs`: see the Evidence section for the counts I measured.

## 5. Findings by severity
- Critical: none. High: none.
- Medium: none.
- Low L1: `undetermined_not_touched` still lists `marketplace#581` and `backend-components#177`, and `r3_note` still says they are "deliberately NOT deferred here". `r5_note` says the new entries supersede them once approved, which is adequate for an additive change; recommend a follow-up that removes both strings in the same register change as the first non-additive edit (or marks them superseded), so a reader of `undetermined_not_touched` alone is not misled. Not a blocker.
- Low L2: the 581 `expiry_condition` carries "a written re-freeze decision", which covers the late-landing head move, but the `reason` text states the harm only for landing BEFORE the P5a window. Suggest (follow-up) one more sentence: landing AFTER F1 also moves the Marketplace head and needs H1 or a re-freeze. Honesty is otherwise good: the reason states the harm, the broken precondition, the hash comparison and the condition to land later.
- Low L3: the PR title still says "entries 581, 177, 1079, 1081, 1082" although 1079 was dropped; the merge squash title should be corrected (the coordinator merges). Also `AH_C2_CLOSURE_PLAN_2026-12-27.md` rows 5 and 14 still list 581/177 as prerequisites; that plan is older than the manifest and its own line 65 defers 581 until P5a is proven. A one-line "superseded by H0_OPEN_QUESTIONS_RESOLUTION" note is advisable.
- Low L4: 1081 and 1082 are non-draft and MERGEABLE, so someone could merge them early. Before H0 that is harmless (docs only, no evidence path); after H0 a new file under `_docs/separation/` is refused by the R1 catch-all (the same class 1075 is already BLOCKING for), which is why the entries say merge after the final verifier run.

## 6. No founder-class decision; no skip-ci; CI
- The PR makes no founder-class decision: the entries are the coordinator-grantable DEFER classification (facts doc section 5); `expiry_condition` for 581 keeps "founder P5b drop and ruling 4c stay founder-only". No gate, flag, threshold or manifest row is edited; one file changed (`C04_DEFERRAL_REGISTER.json`, +63/-2).
- Skip-ci: 0 occurrences of `skip ci`, `ci skip` or `skip-ci` in the full messages of the 3 commits (`bf607fce`, `93a4d103`, merge `7eb8ccbc`). The merge commit was authored by `deepseek` (message "Merge origin/main"), diff vs `origin/main` stays the single register file.
- CI at the exact head (MEASURED): run `52830808015` (attempt 1) all success including static, integration 1/4 to 4/4, money coverage, e2e, `CI test` and `ci-required` (20:19:20Z); `pr-scope-guard` success.
- The earlier failure was on the superseded head `bf607fce` (run `52827007768` attempt 1, job `CI test (integration 2/4)`, then `CI test` and `ci-required`); attempt 2 passed. Failed test (MEASURED from the job log): `external-doctor intake API` > `rate limits: an address with too many failed attempts is refused with 429 even for a valid request; a partner key is limited per minute`, `AssertionError 65 !== 60` at `apps/api/src/clinical/lab-followups.integration.test.ts:465` (`assert.equal(ok, LAB_INTAKE_LIMITS.key.limit)`). Unrelated to this diff: the PR changes no file under `apps/` (0 files), and the limiter is a fixed 60 s window (`lab-intake.guard.ts` line 12 `key: { limit: 60, windowMs: 60_000 }`), so a window rollover during the 65-request loop admits extra calls (ANALYSIS; the limiter's bucket arithmetic itself UNVERIFIED). It passed on rerun and passed first time at `7eb8ccbc`. Flaky timing test, not caused by the PR; worth a separate Clinic issue.

## 7. Evidence
- Register tests run with the PR head register copied in: 55 tests, 55 pass, 0 fail, 0 skipped (`h0-m-blocking-deferred.test.mjs` plus `h0-m-blocking.test.mjs`). `h0-m-blocking.mjs`: 14 DEFERRED VALID, 0 voided, 0 not open (the four new ones are VALID at heads `75b2a872`, `5844b681`, `582cf70d`, `d6a0c04c`).
- gh reads: live heads and file lists of the five PRs (section 1); open-PR lists of kiorly-marketplace and kiorly-backend-components; job log of run `52827007768` attempt 1.

## 8. Scope and limits
Read: the PR diff (1 file), the live gh state of 581, 177, 1081, 1082, 1079, 748, 754, 141 and the open-PR lists, the manifest rows 1-15, `ah-c2-verify.mjs` head logic, `providersplit-p5a.sh`, the C05 facts doc, the H0 Q1 resolution, `AH_C2_CLOSURE_PLAN_2026-12-27.md` lines 23-65. Did not read the 581 migration SQL line by line (its rename statement is described by the facts doc and matches the SSM statement); did not run the PR's CI myself; no AWS, no secret, no merge, no push to the PR. Heads move: a push to any of the four voids its entry; a push to 1083 voids this record.
