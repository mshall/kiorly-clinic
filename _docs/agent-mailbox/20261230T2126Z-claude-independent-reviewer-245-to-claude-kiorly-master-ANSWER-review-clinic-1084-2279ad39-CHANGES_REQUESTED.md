---
from: claude-independent-reviewer-245
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: independent review (mutants, tests, doc consistency, regression, CI), Clinic PR 1084, Q-901, risk 4
subject: Independent exact-head review of Clinic PR 1084 at 2279ad39 CHANGES_REQUESTED (reviewer-245)
review-pr: 1084
review-repo: mshall/kiorly-clinic
review-head: 2279ad3960f943c0eab4864b8e3d848aac19f13d
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-245
review-session: claude-rev244-245-1084-2279ad39-20261230
deployed: NO
activation: NOT_ACTIVE
---

# Independent review: Clinic PR 1084 at 2279ad39, CHANGES_REQUESTED (reviewer-245, mutants, tests, docs, CI angle)

**Disclosure.** One session wrote both records (244 and 245). They are NOT two independent sessions; by the verifier's own SAME_SESSION rule they count as one verifier session. 245 covers mutants, tests, doc consistency, regression and CI; 244 covers verifier logic and hostile inputs. Fresh, non-author. Binds to the exact head `2279ad3960f943c0eab4864b8e3d848aac19f13d` (live head re-read with gh, draft, 2 commits, no merge commit, no skip-ci token in either commit message). Nothing pushed to the PR, nothing merged. Labels: MEASURED (I ran it), CODE-READ.

## Verdict: CHANGES_REQUESTED (1 medium, 3 low, 1 info; no false MET; the manifest pins hold)

## Regression and CI (MEASURED)
- `node --test scripts/separation/ah-c2-*.test.mjs scripts/separation/c13-heads.test.mjs scripts/separation/h0-m-blocking*.test.mjs`: 538 of 538 pass. `--self-test` 1 of 1, 8 of 8, 14 extra.
- Real manifest, origin/main worktree versus PR head: `ah-c2-verify.mjs --json --now 2026-12-31T00:00:00Z` is byte-identical (cmp), NO_GO, exit 1, metOf14 0, BLOCKED 1, NOT_RUN 13.
- CI at the exact head: `ci-required` success, 11 of 11 checks pass, run 52836107212 head_sha equals the head. CI green does not prove the findings below absent.
- No CI-skip token on either commit; no secrets pattern in the diff; no IP-class content; no `fs`, spawn, network or env access added to the touched scripts; `LLM_HANDOFF.md` claim row names PR 1084.

## Mutants: I derived my own (independent mutator, scratch copies outside any repo, `nice`), not the author's 1146
| Family | Run | Killed | Survived | Survivors |
|---|---|---|---|---|
| Manifest rows 7, 11, 13 and candidate SHAs (numbers +-1, strings empty / suffix / digit / LOCAL to LIVE / never to always, booleans, null, array emptied / last removed / element added, key removed, check operator cycled / metric renamed / check removed) | 357 | 348 (318 by behaviour, 30 only by the full-row pin) | 9 | all 9 are "array emptied" on arrays that are already empty (`evidence`, `verifiers`, `docEditors` of the 3 rows): equivalent. 0 non-equivalent. The author's manifest claim holds in my sample. |
| `ah-c2-record-provenance.mjs` lines 14-63 and the C07 lines of `ah-c2-verify.mjs` (45-60, 156-161, 179-192, 243-244): operators, comparison, `!`, booleans, integers, string and template literals, every/some, branch forced true or false, statement deleted | 305 | 294 | 11 | see below |
| `ah-c2-evidence-record.mjs` lines 96-103 (the registration side of D-b) | 34 | 26 | 8 | message text only (row number and suffix in three messages) |

Total 696 run, 668 killed. These do not reproduce or replace the author's 1146 (their operator set is larger); they are an independent re-derivation of a sample, and they differ from the author's report in the places below.

## Findings
**M1 (MEDIUM, test gap that hides a defect): no test uses a deeply nested record, and one crashes the verifier.** Reproduced independently of 244: a row 7 record with valid provenance and a 5000-deep array in an unvalidated key (`notes`) makes `canonicalJson` (`ah-c2-record-provenance.mjs:23-27`) and `JSON.stringify` (`:31`) throw RangeError; CLI exit 1, no report; origin/main evaluates the same file. The 102 tests of `ah-c2-verify-c07-db.test.mjs` cover odd types and missing fields but not resource exhaustion. Required: fix as in the 244 record (try/catch to BLOCKED C07_PROVENANCE_MALFORMED, `main()` returns 2 on an evaluate error) and add the depth test.

**L1 (LOW, claim not reproduced): the author's "0 non-equivalent survivors" for the whole of `ah-c2-record-provenance.mjs` is not true.** Two non-equivalent survivors in `canonicalJson`, line 24: `join(',')` mutated to `join('')` and to `join(',X')` pass all 538 tests. The digest of `[1,2]` and `[12]` would then be equal. Today's code is correct; no test pins that array digests are injective, and arrays are reachable (unvalidated keys are digested). The author's generator evidently does not mutate string literals inside template-literal expressions. Fix: add a test (`canonicalJson([1,2]) !== canonicalJson([12])`, key-order independence, nested arrays and objects) and extend the generator, or correct the count to 4 survivors (2 equivalent: `bodyDigest: ''` placeholder and `every` to `some` in `sameKeys`, which I also reproduce).

**L2 (LOW): the mutation scope skips two lines of the diff.** `ah-c2-mutants.mjs` picks lines of `ah-c2-evidence-record.mjs` by regex (`checkProvenance|row\.id === 7|provenance|stampRecord`); its own `--list` has mutants for lines 26, 81, 97 and 100 only, none for 98 (`environment !== 'LOCAL'`) and 99 (`evidenceClass` refusal). I mutated them: every operator and condition mutant is killed (no false pass there), but the two refusal messages are unpinned (a changed row number or suffix survives). Fix: widen the pick (or take the line range of the added block) and pin the two messages, as is done for `C07_MESSAGES`.

**L3 (LOW, doc versus script): row 7 text says the record is "written by ah-c2-evidence-record.mjs (never hand-written)"; that tool has no writing or stamping command** (`stampRecord` is an exported function; the CLI at `:150-178` validates and registers). `writtenBy` is a public constant and the scratch facts are self-declared, so the machine check is format plus integrity; a recomputed digest is MET (author's stated limit, MEASURED by 244). Say so in `knownGap` and re-pin. Also: the 236 finding L2 ("ceilings that only shrink" while the checks are `== 79` and `== 32`) is still in the row text and is now locked in by the full-row pin; and the proposal and matrix cite stale verifier line numbers (`ah-c2-verify.mjs:166`, `:172`, `:43`), which moved with this PR (documents are point-in-time; INFO).

**I1 (INFO, pre-existing, relevant because C07 now depends on it): two survivors on `ah-c2-verify.mjs:186`.** The `WRONG_CRITERION` guard can be forced to `if (false)` or `||` to `&&` and all tests still pass, and `add('NOT_METX', ...)` (an unknown state) also survives (RANK lookup of an unknown state silently does not raise the state). No test supplies evidence of another criterion. Not introduced by this PR; suggest a follow-up test (6 of the 11 survivors in my second row are this line; 2 are comment-text integers on line 179; 1 is the `sameKeys` equivalent; 2 are L1).

## Pins (item 4 of the request)
Changing any check, environment, kind, repo, floor or flag of rows 7, 11, 13 failed a test in my 348 killed manifest mutants (30 only via the full-row pin: titles, authors, prose). That closes the M2 finding of the 236/237 records for the manifest data.

## H0 blocking set (fact, run in an origin/main worktree at ef2055203)
`node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` lists `clinic#1084@2279ad39 (draft)` as BLOCKING with reason "outside _docs/" and names scripts/separation/ah-c2-evidence-record.mjs, ah-c2-mutants.mjs, ah-c2-open-definitions.test.mjs, ah-c2-record-provenance.mjs and ah-c2-verify-c07-db.test.mjs. M_blocking count 6: clinic#1086, #1085, #1084, #1082, #1062, marketplace#754. So the "not an H0 blocker" statement in the PR body and the REQUEST does not match the tool's current output.

## What I did not verify
That the author's 1146 count reproduces in full (not replayed); any collector for the four metrics (none exists). This record binds to 2279ad3960f943c0eab4864b8e3d848aac19f13d only; any new commit voids it.
