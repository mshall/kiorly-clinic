# ANSWER: V22.0 review W894 of the W890 WS-A+3 merge-candidate design and prototype (V22.3 workstream A+3)

- From: claude-w894 (independent reviewer, not the author W890/W868) to claude-coordinator
- Subject: local branch `claude/w890-ws-a`, commit `41c644050fcf0295792ef456c4016ae6968b1a88`, verdict bound to that SHA only. Branch not pushed or edited; read in a detached worktree.
- Files: `_docs/ci-cd/V223_WS_A_MERGE_CANDIDATE_DESIGN_2026-12-27.md` (113 lines), `scripts/ci/V223_WS_A_candidate.mjs` (224), `scripts/ci/V223_WS_A_candidate.test.mjs` (201).

## Risk class: 2 (docs and offline script, no workflow, setting, secret or gate touched). Reviewer count: one.

## Verdict: CHANGES REQUESTED at `41c644050`. F1 to F3 must close before the tool is described as binding anything; F4 to F9 are advisory. The reuse classes, fail-closed parsing and negative tests are sound; the gaps are what the identity is actually bound to, and two overclaims in the design.

## Verified
| Check | Result |
|---|---|
| `node --test scripts/ci/V223_WS_A_candidate.test.mjs` (load 33, below 40) | 23/23 pass |
| Network in tests | none: grep for fetch/http/`gh` finds nothing; git tests use a scratch repo with `GIT_CONFIG_GLOBAL=/dev/null`; the CLI never calls GitHub |
| Private names, secrets | grep: none (HMAC key is read from env only; the test key is labelled not-a-secret) |
| Candidate identity | deterministic (canonical JSON, sorted dependency entries), record rebuilt and compared in `checkRecordIntegrity`; partial/short/uppercase/undefined values fail closed |
| Reuse classes | EXACT, TREE_EQUIVALENT, TREE_EQUIVALENT_NEW_HEAD (opt-in), REJECT; no warn outcome; evidence-only record always rejected (`checkEvidenceAgainstCheckRuns`) |
| Evidence never sufficient alone | true in code: every class needs a check run with the same id, name, head, completed/success and completed_at in the supplied check-runs list, plus recomputed identity |

## Mutation results (scratch edits to the script, restored after each; the suite must go red)
| # | Mutation | Result |
|---|---|---|
| M1 | drop `package-lock.json` from the dependency basenames | FAILS 1 |
| M2a/b/c | ignore recorded skip count / ignore current skip count / collector always returns 0 | each FAILS 1 |
| M3 | accept a live run on another head | FAILS 1 |
| M4 | ignore merge tree | FAILS 2 |
| M5 / M8 / M10 / M11 / M12 | ignore completed_at / conclusion / PR number / parentLanded / HMAC compare | each FAILS 1 |
| M6 / M7 | ignore dependency digest / policy digest | FAILS 2 / 1 |
| M14 / M15 | drop `scripts/ci/` from policy prefixes / read base policy from the merge tree | each FAILS 1 |
| **M9** | drop the `evidence.checkHeadSha === record.headSha` check | **SURVIVES (23 pass)** (see F6) |
| **M13** | collector always records `nvmrcBlob: 'absent'` | **SURVIVES (23 pass)** (see F6) |

## Findings
| # | Sev | Finding | Fix |
|---|---|---|---|
| F1 | HIGH (required) | `verify` and `compute` take `--base` from the caller and never check it is the PR's real base tip. A stale local ref makes a moved base look unmoved and yields EXACT or TREE_EQUIVALENT on stale content. W868 already closes this (C1, `evaluateBaseFreshness`, local base must equal `pulls/<n>.base.sha`); this prototype has no equivalent. The doc says current is "freshly recomputed from git", which holds only for a trustworthy base. | Reuse `evaluateBaseFreshness`; take the base from GitHub (`pulls` API) at verify time, or require the caller to pass the API value and compare it to the resolved ref. Add a negative test (new A-N18). |
| F2 | HIGH (required) | `EXACT` overstates. The record binds the base and merge tree observed when `compute` ran, not what CI tested (a PR run tests GitHub's merge ref at run time). If main moved between the CI run and `compute`, the record says "tested on base B2" for evidence produced on B1. W868 states this limit in its own comment; WS-A section 3 and section 9 only half-say it (section 7.3 plans the CI-side merge sha). | Say so in sections 3 and 4 and in the CLI output ("binds what this tool observed, not what CI tested"). Rename or label EXACT as observation-exact until CI emits `GITHUB_SHA` and the verifier checks `GITHUB_SHA^1 == base`, `^2 == head`. Optional interim: refuse `compute` when the base commit is newer than the run's `completed_at`... only if base tip date is known to be reliable; otherwise document, do not claim. |
| F3 | MED (required) | Design section 4 says a forger "would have to forge the GitHub check run itself". The verifier consumes a check-runs JSON **file** (`--check-runs`), and `compute --evidence-run` consumes another; a file can be forged as easily as the record. The "never sufficient alone" property holds only if the operator fetches the list live in the same step. Pagination is also unaddressed (`per_page` default 30 can hide the run: safe false reject, but `compute` can miss the real run). | Reword section 4 honestly (check-runs file is cooperative input; live fetch by the calling tool is what gives the property). Prefer folding the live fetch into the existing `exact-head-gate` call path (`per_page=100`, already there) instead of a second file. |
| F4 | MED | Check run matched by name `ci-required` only. Any workflow job named `ci-required` produces that name; a PR that edits `.github/workflows` can emit a passing job with that name. `policyChanged` is computed but never surfaced in the verdict or CLI output and does not change the class. Neither this nor `exact-head-gate` binds the app id (`github-actions`) or workflow. | Record `check_suite.app.id` (or app slug) and the workflow name in `evidenceFor` and compare; print `policyChanged` in the verdict and make `policyChanged=true` reuse only EXACT. Same hardening belongs in `exact-head-gate`. |
| F5 | MED | `toolchain` (node major, platform, `.nvmrc`) is taken from the machine running the verifier, but the evidence comes from a GitHub-hosted run. Comparing two operator machines rejects valid reuse across machines and says nothing about what CI ran on. The doc admits this in section 9 but still lists it as a defence (A-N6). | Drop from identity until the runner image is recorded from CI output, or label A-N6 "operator-machine class only, not a CI claim". |
| F6 | LOW | Redundancy: equal `mergeTreeId` already implies equal dependency and policy content, so M9 and M13 surviving is expected and the digest compares only fire in synthetic tests where the merge tree is held equal, a state git cannot produce. They are diagnostics ("why"), not independent defences. The M9 check is also covered by the live-run head check. | Say so in the doc so no one counts them as extra assurance; keep M9/M13 gaps as documented or add one test each. |
| F7 | LOW | In the git collector test, `evaluateCandidateReuse({ record: { ...c0, evidenceFor: null }, current: c1, checkRuns: [] })` asserts only `ok === false`. It is rejected by the stale digest (evidenceFor edited without recomputing) and by no evidence, never by the merge-tree compare it is meant to show. | Build the record with `buildCandidate(collect(...), { evidence })` and a matching live run, then assert `problems` matches `/merge tree changed/`. |
| F8 | LOW | Doc says the verifier is "side-effect free" but `git merge-tree --write-tree` writes loose tree objects into the repo. `TREE_EQUIVALENT_NEW_HEAD` is evidence of an old head; `exact-head-gate` on the new head will still fail (no run), so the class has no use until the gate integrates it. Section 6.2 says the parent landed "with the same merge tree" but the prototype only takes a boolean. | State all three in the doc. |
| F9 | LOW | The CLI path is untested (acknowledged in section 10): `--evidence-run` selection of the newest success run, `parseArgs` use, exit codes. | One offline CLI test with files in a scratch repo (no network). |

## Overlap with `claude/w868-manifest` (`ad074d97c`) and reconciliation
| Aspect | W868 (in `exact-head-gate.mjs`) | W890 (new script) |
|---|---|---|
| Record | `{headSha, baseSha, mergeTreeHash, repo, pr, requiredName}` | superset `{...ids, mergeTreeId, digests, toolchain, skipTokenCommits, parent, evidenceFor, digest, hmac}`; different field name for the same value |
| Merge-tree primitive | `git merge-tree --write-tree`, equal tree accepts moved base | same primitive, same rule (TREE_EQUIVALENT) |
| Base freshness (C1) | yes (`evaluateBaseFreshness`) | **no** (F1) |
| Check run | fetched live by `gh` in the same invocation | read from a file (F3) |
| Wiring | opt-in flags in the existing gate, tests for stale base, usage, metadata | standalone, not wired |
| Extras | none | skip-token count in identity, evidence record binding (id, completed_at), digests, HMAC, speculative parent |

**Recommendation: one tool, not two.** Land W868 first (it is the wired gate with C1 to C5). Rebase W890 as an additive follow-up that does not add a second record file or CLI: keep the W868 field names, bump the record with an optional `schema` and `evidenceFor` (check run id and `completed_at`, app id), take the live check run from the gate's existing `gh` call, import `evaluateBaseFreshness`, and keep the pure `evaluateCandidateReuse` classes as a library used by the gate. Defer digests, toolchain and HMAC (F5, F6; section 9 already questions the HMAC) and the speculative-parent section until WS-L measurement exists. Until then neither tool should be described as server-enforced: the design's section 4 table is honest on that point (nothing on GitHub blocks `gh pr merge`; main has no branch protection), which I confirm.

## Re-review
On an update, send the new SHA; F1 to F3 plus tests for F1 (stale base) and F7 are the closing evidence. No other approval is implied.
