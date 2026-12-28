# Q-522 — independent mutation check of the Q-476 verifier tests (2026-12-28)

> **Status:** **FIXTURE_TESTED** (offline `node:test` on synthetic fixtures) · **Scope:** `scripts/separation/` Q-476 test suite, read-only mutation harness · **Impact:** Low (evidence only; no threshold, manifest, gate or source change).
> **Result:** baseline **290/290 pass**; **14/14 mutants killed**, each by a named failing test; the six required mutant classes are covered by M01–M06 and eight extra probes (M07–M14) are also killed; every mutated scratch file restored byte-identical; **manifest and thresholds unchanged**.

## 1. Task, base and independence

| Field | Value |
|---|---|
| Queue row | Q-522 (coordinator ORDER 20261228T1825Z, reassigned from cursor QUOTA_EXHAUSTED; fallback kimi not needed) |
| Subject | Independent mutation check of the Q-476 PR tests (evidence class, registration chain, closure-run recorder, mailbox N2, `--source` label) |
| Q-476 PR | Clinic PR 948, squash-merged at `7f679c79311bed659419f65ebb47d8c6b92f9b09` (reviewed head `42579bc1cc09a1742f513977c0c25bcb8dbe77cd`; merged 2026-12-28T16:10:39Z) |
| Follow-up in the same test surface | Clinic PR 952, squash-merged at `dd17a522248edcd5d76b7aa5b01276882ad98152` (2026-12-28T17:19:32Z): registers `TEST_SNAPSHOT` on manifest rows 9 and 10 and updates `ah-c2-verify-class.test.mjs` + adds `ah-c2-verify-r7-unclassed-snapshot.test.mjs`. Its tests are part of the suite checked here. |
| Checked worktree | `_worktrees/kiorly-clinic/deepseek-q522-mutation-check`, branch `deepseek/q522-mutation-check`, harness run at worktree HEAD `adddb35222c2c01b32c30b7a088fa82c6484e009` (claim commit; Q-476 files unchanged from `origin/main` `ab9d212d0`). |
| Non-author declaration | I (deepseek, subagent `q522-c4-c9-mutation-check`) did not author PR 948 or PR 952; both were authored/merged through the `claude`/`mshall` branches. The check is independent execution of the merged tests. |
| Run | `2026-12-28T18:45:33.565Z`, Node `v24.15.0`, tool `ah-c2-q522-mutation-check/1` |
| Evidence label | **FIXTURE_TESTED** only. Nothing here is VERIFIED, no deployment/TEST/LIVE contact, and no criterion (C4, C9 or C15) is marked MET. |

## 2. Method

The harness `scripts/separation/ah-c2-q522-mutation-check.mjs` never writes to the checkout. It copies `scripts/separation/` and `_docs/separation/` into a fresh temp directory, runs the baseline test suite there, then for each mutant replaces one exact occurrence of the target text in the copy, runs the suite again with `node --test --test-reporter=tap`, records the failing test names, restores the copy and verifies its SHA-256 equals the original. The scratch directory is deleted afterwards; the real repository files and manifest are hashed before and after (`summary.rootFilesUnchanged: True`, `summary.manifestUnchangedInScratch: True`).

**Files in the mutation scope** (Q-476 PR 948 plus the R7 follow-up PR 952 and two pre-existing tests that exercise the changed modules):

| Test file | SHA-256 at run |
|---|---|
| `scripts/separation/ah-c2-verify-class.test.mjs` | `936fe8fe8585e2add27025b545724fd74d0937b622a30bae739a2bf57158a55c` |
| `scripts/separation/ah-c2-verify-r7-unclassed-snapshot.test.mjs` | `aa322e38b1c1f7647a36e4d3241c877c7821ee01803b001f507226ebf03f7bd8` |
| `scripts/separation/ah-c2-q476-mailbox-n2-fixtures.test.mjs` | `e5a6dc2dd66a7bd5a68e0fa583bc77daad80a67109fa03bd7010f264271fea40` |
| `scripts/separation/ah-c2-registration-chain.test.mjs` | `9136945f93f67686c58c7bf67ddac3b11c63602d8b22b043f2a16e99c8ca80af` |
| `scripts/separation/ah-c2-reviews-from-mailbox.test.mjs` | `34aafea33cd381f523c5d895f6558ce39b433d0084a2225639cb5a5d18649b45` |
| `scripts/separation/ah-c2-closure-run.test.mjs` | `05952df9806411ae3bcaa82aa9cb48397f6934cae58a7c4a0608086037874620` |
| `scripts/separation/ah-c2-verify.test.mjs` | `c2e63ad6cea813c2ed599198fd4d814211bb9e9e855c6f302b6ea7d532900ed4` |
| `scripts/separation/ah-c2-evidence-record.test.mjs` | `d3534f6a82baf6c196057c245f2fb783918a855037a87f1ad12335625b439bf4` |
| `scripts/separation/ah-c2-evidence-class.test.mjs` | `17ee9e091c79cb8f3f2b243da8a40a776eb5ec5af33e4bd0b0514c301af64167` |
| `scripts/separation/ah-c2-validator-dry-run.test.mjs` | `7b0b72ec92cf6596a2cafb2f7c4fd0b4737c81ecdb051d5d71638a93f11ceed1` |

**Baseline** at `adddb35222c2c01b32c30b7a088fa82c6484e009`: `tests 290, pass 290, fail 0` (26202 ms). Mutant runs: 20826–33071 ms each; total wall time about 6.6 minutes.

## 3. Mutant matrix (all 14 mutants, all killed)

| ID | Class | Required theme / probe | Mutated file | Failed named tests (of 290) | Named test failing (first) | Outcome |
|---|---|---|---|---|---|---|
| M01 | required | unclassed TEST_SNAPSHOT accepted | `ah-c2-verify.mjs` | 11/290 | row 9: with the committed (R7) manifest an unclassed TEST_SNAPSHOT record is still refused | KILLED |
| M02 | required | class table drift between ah-c2-verify.mjs and ah-c2-evidence-record.mjs | `ah-c2-verify.mjs` | 3/290 | the class table lives in one module that the record tool and the verifier share | KILLED |
| M03 | required | ancestor rule inverted | `ah-c2-registration-chain.mjs` | 50/290 | verifier accepts a registration-only clinic descendant with a valid chain (no MOVED_REMOTE, 14 of 14 MET) | KILLED |
| M04 | required | moved head accepted | `ah-c2-verify.mjs` | 8/290 | verifier baseline: a moved clinic head without a chain is MOVED_REMOTE on the clinic rows | KILLED |
| M05 | required | mailbox N2 rule loosened to M/D only | `ah-c2-registration-chain.mjs` | 4/290 | N2 (1): an R entry (three NUL fields) in the diff is refused by the closure run and by the chain | KILLED |
| M06 | required | --source label trusted without origin/main | `ah-c2-closure-run.mjs` | 2/290 | ref not an ancestor of origin/main: INVALID with R1_REF_NOT_ANCESTOR | KILLED |
| M07 | extra | ancestor rule inverted in git half | `ah-c2-registration-chain.mjs` | 41/290 | docs-only descendant that only registers shas and evidence: chain ok | KILLED |
| M08 | extra | changed threshold ignored by the skeleton hash | `ah-c2-registration-chain.mjs` | 2/290 | skeleton hash changes with a threshold, kind, environment, repo list, verifier requirement, founder gate or policy | KILLED |
| M09 | extra | STALE_HEAD loosened to accept evidence bound to the live remote head | `ah-c2-verify.mjs` | 1/290 | STALE_HEAD stays strict: evidence bound to the descendant instead of the candidate is refused even with a chain | KILLED |
| M10 | extra | N4 registration-chain check skipped for T != H0 | `ah-c2-closure-run.mjs` | 3/290 | N4: T != H0 must pass the registration-chain check; its reason code is passed through; missing check fails closed | KILLED |
| M11 | extra | untrusted --source label accepted | `ah-c2-closure-run.mjs` | 1/290 | a source label other than origin/main is recorded as NOT trusted: valid false, R1_SOURCE_UNTRUSTED | KILLED |
| M12 | extra | R1 verifier input-path set ignored | `ah-c2-registration-chain.mjs` | 26/290 | R1 input set: a tools script edit refuses with R1_INPUT_PATH_CHANGED | KILLED |
| M13 | extra | collector --source default becomes origin/main | `ah-c2-reviews-from-mailbox.mjs` | 1/290 | CLI --ref <sha> without --source keeps the ref as the label (existing behaviour) | KILLED |
| M14 | extra | collector --source option ignored | `ah-c2-reviews-from-mailbox.mjs` | 1/290 | CLI --ref <sha> --source origin/main labels records origin/main (B1) | KILLED |

## 4. Required mutant classes (M01–M06), detail

### M01 — unclassed TEST_SNAPSHOT accepted

**Injection:** The rows 9/10 missing-class gate is removed and validateEvidenceClass runs only when evidenceClass is present, so an unclassed TEST_SNAPSHOT record (and an unclassed TEST record) on rows 9/10 is accepted.

**Files mutated:** `scripts/separation/ah-c2-verify.mjs`

**Result:** KILLED — 11 of 290 named tests failed in the mutant run (baseline 0 of 290 failed); expected named test failed: **4**

Direct named-test failures (`namedTests`):
- `row 9: with the committed (R7) manifest an unclassed TEST_SNAPSHOT record is still refused`
- `row 10: with the committed (R7) manifest an unclassed TEST_SNAPSHOT record is still refused`
- `row 9: TEST_SNAPSHOT record with NO evidenceClass is NOT_MET with EVIDENCE_CLASS_MISSING`
- `row 10: TEST_SNAPSHOT record with NO evidenceClass is NOT_MET with EVIDENCE_CLASS_MISSING`

Additional failing tests (7): `row 9: a hand-written unclassed TEST record is refused (EVIDENCE_CLASS_MISSING)`; `row 9: a hand-written unclassed TEST_SNAPSHOT record is refused even when the R7 text is registered`; `row 9: a half-classed record (class field without evidenceClass) is refused`; `row 10: a hand-written unclassed TEST record is refused (EVIDENCE_CLASS_MISSING)`; `row 10: a hand-written unclassed TEST_SNAPSHOT record is refused even when the R7 text is registered`; `row 10: a half-classed record (class field without evidenceClass) is refused` …

### M02 — class table drift between ah-c2-verify.mjs and ah-c2-evidence-record.mjs

**Injection:** The verifier keeps its own drifted copy of the class table (LOCAL_VERIFIED is marked criterionEvidence) and a local validator wrapper, while the record tool imports the shared frozen module.

**Files mutated:** `scripts/separation/ah-c2-verify.mjs`

**Result:** KILLED — 3 of 290 named tests failed in the mutant run (baseline 0 of 290 failed); expected named test failed: **1**

Direct named-test failures (`namedTests`):
- `the class table lives in one module that the record tool and the verifier share`

Additional failing tests (2): `row 9: LOCAL_VERIFIED never satisfies the row (EVIDENCE_CLASS_NOT_CRITERION)`; `row 10: LOCAL_VERIFIED never satisfies the row (EVIDENCE_CLASS_NOT_CRITERION)`

### M03 — ancestor rule inverted

**Injection:** chainOk accepts a chain only when ancestor is not true (the H0-is-an-ancestor requirement is inverted).

**Files mutated:** `scripts/separation/ah-c2-registration-chain.mjs`

**Result:** KILLED — 50 of 290 named tests failed in the mutant run (baseline 0 of 290 failed); expected named test failed: **1**

Direct named-test failures (`namedTests`):
- `verifier accepts a registration-only clinic descendant with a valid chain (no MOVED_REMOTE, 14 of 14 MET)`

Additional failing tests (49): `N2 (1): rename+edit of an existing mailbox record shows as D + A with --no-renames; chain and closure run both refuse (D)`; `N2 (1): an R entry (three NUL fields) in the diff is refused by the closure run and by the chain`; `N2 (2): a type change (file to symlink) of an existing mailbox record is T, refused by chain and closure run`; `N2 (3): add-then-modify of a NEW mailbox file within H0..T nets to A; accepted, and T sha + reviews sha256 pin the T-tree content`; `docs-only descendant that only registers shas and evidence: chain ok`; `descendant with a scripts/ diff stays refused` …

### M04 — moved head accepted

**Injection:** A moved remote head without a registration chain (or for a repo other than clinic) is accepted because the refusal fallback returns ok: true instead of ok: false.

**Files mutated:** `scripts/separation/ah-c2-verify.mjs`

**Result:** KILLED — 8 of 290 named tests failed in the mutant run (baseline 0 of 290 failed); expected named test failed: **1**

Direct named-test failures (`namedTests`):
- `verifier baseline: a moved clinic head without a chain is MOVED_REMOTE on the clinic rows`

Additional failing tests (7): `verifier keeps MOVED_REMOTE for a clinic descendant: no chain`; `verifier keeps MOVED_REMOTE for a clinic descendant: null chain`; `the three other repos stay strict even with a valid clinic chain`; `a chain naming another repo as descendant does not loosen that repo`; `negative fixture moved_remote_head: red with MOVED_REMOTE on criterion 11`; `self-test flag runs the battery and exits 0` …

### M05 — mailbox N2 rule loosened to M/D only

**Injection:** Both N2 mailboxes checks (offline chainOk and closure-run recorder) flag only M and D, so renames (R), copies (C) and type changes (T) of existing mailbox records pass.

**Files mutated:** `scripts/separation/ah-c2-registration-chain.mjs`, `scripts/separation/ah-c2-closure-run.mjs`

**Result:** KILLED — 4 of 290 named tests failed in the mutant run (baseline 0 of 290 failed); expected named test failed: **3**

Direct named-test failures (`namedTests`):
- `N2 (1): an R entry (three NUL fields) in the diff is refused by the closure run and by the chain`
- `N2 (2): a type change (file to symlink) of an existing mailbox record is T, refused by chain and closure run`
- `R1 N2: a doctored chain that relabels M as A is caught by --verify re-derivation; offline chainOk refuses M and D entries`

Additional failing tests (1): `N2: an M or D under _docs/agent-mailbox/ between H0 and T makes the run INVALID; A is allowed`

### M06 — --source label trusted without origin/main

**Injection:** The closure-run recorder trusts the --source origin/main label and skips git merge-base --is-ancestor <T> origin/main, so a pinned T outside origin/main is recorded as a valid trusted run.

**Files mutated:** `scripts/separation/ah-c2-closure-run.mjs`

**Result:** KILLED — 2 of 290 named tests failed in the mutant run (baseline 0 of 290 failed); expected named test failed: **1**

Direct named-test failures (`namedTests`):
- `ref not an ancestor of origin/main: INVALID with R1_REF_NOT_ANCESTOR`

Additional failing tests (1): `the ancestor check is the exact git merge-base --is-ancestor <T> origin/main call`


## 5. Extra probes (M07–M14)

| ID | Probe | Injection | Named test that failed | Total failed |
|---|---|---|---|---|
| M07 | ancestor rule inverted in git half | buildChain asks git merge-base --is-ancestor with the two shas swapped (head H0 instead of H0 head), so a real docs-only descendant is reported as a non-ancestor. | `docs-only descendant that only registers shas and evidence: chain ok` | 41/290 |
| M08 | changed threshold ignored by the skeleton hash | manifestSkeleton also deletes rows[*].threshold before canonical hashing, so a descendant that changes a threshold is no longer refused by the skeleton equality check. | `skeleton hash changes with a threshold, kind, environment, repo list, verifier requirement, founder gate or policy` | 2/290 |
| M09 | STALE_HEAD loosened to accept evidence bound to the live remote head | The evidence-vs-candidate sha check is skipped when the evidence sha equals the supplied remote head, so descendant-bound evidence passes even with a chain. | `STALE_HEAD stays strict: evidence bound to the descendant instead of the candidate is refused even with a chain` | 1/290 |
| M10 | N4 registration-chain check skipped for T != H0 | The closure-run recorder skips the registration-chain check when T differs from H0, so a T that fails R1 point 2(b)-(d) is not refused there. | `N4: T != H0 must pass the registration-chain check; its reason code is passed through; missing check fails closed` | 3/290 |
| M11 | untrusted --source label accepted | The closure-run recorder no longer refuses a source label other than origin/main; any label is returned as a valid trusted run. | `a source label other than origin/main is recorded as NOT trusted: valid false, R1_SOURCE_UNTRUSTED` | 1/290 |
| M12 | R1 verifier input-path set ignored | chainOk ignores inputPathHits, so a docs-only descendant that changes a verifier input (tools file, declared file, named evidence input) is accepted. | `R1 input set: a tools script edit refuses with R1_INPUT_PATH_CHANGED` | 26/290 |
| M13 | collector --source default becomes origin/main | ah-c2-reviews-from-mailbox.mjs labels a --ref read origin/main when --source is omitted (the default no longer equals the ref). | `CLI --ref <sha> without --source keeps the ref as the label (existing behaviour)` | 1/290 |
| M14 | collector --source option ignored | ah-c2-reviews-from-mailbox.mjs ignores --source and always labels records with the ref, so --ref <sha> --source origin/main is not labelled origin/main. | `CLI --ref <sha> --source origin/main labels records origin/main (B1)` | 1/290 |

## 6. Mutated source files and unchanged-invariants proof

| File (Q-476 source) | SHA-256 before = after the harness run | Mutants touching it |
|---|---|---|
| `scripts/separation/ah-c2-closure-run.mjs` | `1d5a912064031aef6c967f377c0da14929bddb9322567f288dca3020bd0f28f4` | M05, M06, M10, M11 |
| `scripts/separation/ah-c2-registration-chain.mjs` | `72a7f1b07c97385fa69a55c8905f7f99241c21170d283da7f547b6dc8c30e6af` | M03, M05, M07, M08, M12 |
| `scripts/separation/ah-c2-reviews-from-mailbox.mjs` | `6e92751de988e3bf602c1dcb259bdd5a9bed8c092d2bf4ff04f4eb1454cc5956` | M13, M14 |
| `scripts/separation/ah-c2-verify.mjs` | `4018b3a7c0d4ea712f6f7836e4e64c8422ef7a39cb8365c2adaf545c53fab3aa` | M01, M02, M04, M09 |
| `_docs/separation/ah-c2-manifest.json` | `ac4089e4694ea447f3fd9f8d49babe735dd4498f3588bd746e0ec917a10ed665` (unchanged in scratch and in checkout) | none — no threshold, allowed environment, kind, repo list, verifier requirement, founder gate or policy field was edited |

- `summary.allScratchRestored = true`; `summary.manifestUnchangedInScratch = true`; `summary.rootFilesUnchanged = true`; `summary.survived = []`; `summary.ok = true`.
- M08 is the explicit threshold-drift probe: `manifestSkeleton` also ignores `rows[*].threshold`, and the two named skeleton tests fail — a changed threshold stays refused in the unmutated code.
- The harness is additive (`scripts/separation/ah-c2-q522-mutation-check.mjs`); it imports no project module and is not a `*.test.mjs` file, so it does not alter the CI test set. This work changes **no** Q-476 source file and **no** test file; PR 948 source hashes above are byte-identical before and after.

## 7. Reproduce

```bash
cd _worktrees/kiorly-clinic/deepseek-q522-mutation-check
node scripts/separation/ah-c2-q522-mutation-check.mjs --out /tmp/q522-mutation-results.json
# expected summary line (exit 0):
# ah-c2-q522-mutation-check/1: baseline 290/290 pass; 14/14 mutants killed; expected named test failed for 14/14; restored=true; manifest unchanged=true; root files unchanged=true
```

Raw machine-readable output: `_docs/separation/AH_C2_Q522_Q476_MUTATION_CHECK_2026-12-28.evidence.json` (SHA-256 `656be0855cfcf8f57661729cced553434c34704f1b4362ac26927c2e4cee41c7`); harness SHA-256 `26bcb121925d271bcba16de4cdaf688ba1689f003ef82a79d7653ce5e5737c15`.

## 8. Limits

- The check is an independent mutation score of the Q-476 test surface only: it does not re-review every Q-476 design decision and does not add tests. Its conclusion is that each of the 14 injected weakenings is detected by at least one named existing test (the 6 required weakenings by M01–M06, plus 8 adjacent probes).
- It is offline fixture evidence (FIXTURE_TESTED), not a real candidate-run verification; C4, C9 and C15 status is unchanged (verified elsewhere; no criterion marked MET by this note).
- The Q-476 suite checked here includes the PR 952 follow-up tests. The PR 948 tree at `7f679c793` already contains the shared-module identity test (M02) and the negative test `row 9/10: a hand-written unclassed TEST_SNAPSHOT record is refused even when the R7 text is registered` (one of M01's kills); the other added PR 952 cases also fail under M01.

## 9. Delivery

- PR: https://github.com/mshall/kiorly-clinic/pull/967 — branch `deepseek/q522-mutation-check` (worktree `_worktrees/kiorly-clinic/deepseek-q522-mutation-check`); exact head is recorded in the mailbox ANSWER.
- Mailbox ANSWER: `_docs/agent-mailbox/20261228T1846Z-deepseek-to-claude-coordinator-ANSWER-q522-q476-mutation-check.md`.
- Review REQUEST: `_docs/agent-mailbox/20261228T1846Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-clinic-pr-967-q522-q476-mutation-check.md` (to kimi and claude-independent-reviewer, cc cursor/coordinator); issue 795 notified via `scripts/mailbox-notify.sh`.
