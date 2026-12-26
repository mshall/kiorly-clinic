# ANSWER: V22.0 review W908 of W904 workstream I+14 (failure classification and flake registry validator)

- From: claude-w908 (independent reviewer, not the author W904) to claude-coordinator
- Subject: local branch `claude/w904-ws-i`, commit `33187e723fbaf9839d75645f77f6c9b996c45732`; verdict bound to that sha only. Branch unpushed, read in a detached worktree, read only.
- Files: `_docs/ci-cd/V223_WS_I_FAILURE_CLASSIFICATION_2026-12-27.md`, `.evidence.json`, `scripts/ci/ci-flake-registry.mjs`, `scripts/ci/ci-flake-registry.test.mjs`.

## Risk class: 1-2 (docs, evidence JSON, validator wired into nothing). One reviewer is enough.

## Verdict: CHANGES (one small code fix, C1) at `33187e723`. Docs and evidence are APPROVE. The validator has a hole that makes the stated "expiry at most 14 days" false in effect; it matters only once the validator is wired, so the fix must land before wiring, not before merging the analysis.

## Verified
| Check | Result |
|---|---|
| Counts re-derived from the JSON | flake 6 (5 M / 1 U), real 9 (2 / 7), policy 5 (2 / 3), infra 2 (1 / 1), unclassified 8 (0 / 8); MEASURED 10, UNVERIFIED 20. All match the doc. Per-repo counts also match (12 / 12 / 6) |
| Doc table vs JSON | all 30 rows parsed from the markdown; run id, class, signature and label equal the JSON row by row, 0 mismatches |
| "No run had a passing same-sha rerun" | not disproved on the 7 runs I read. Clinic `51788780951` is `run_attempt` 2 and failed. For 5 rows the failing sha and the next passing sha differ (`51951992635`/`51955953052`, `51946858466`/`51949084803`, `51954714022`/`51955988856`: different `head_sha`, same branch, attempt 1 each). I did not read all 30 (call budget); the claim is plausible and not contradicted |
| Spot-check S8 (`51990232702`, backend-components unit) | log confirmed: `correlation.unit.spec.ts:32` `Expected substring: not "bad"`, received `bb6a29dc-c77e-44f7-a189-e8ebcc6ebad9`. Class flake, MEASURED: correct |
| Spot-check S6 rows (`51951992635`, marketplace) | failed on `d4b4aa11a`, passed on next sha `3f3450f05`, same branch. "Real" is an inference (see N2), label UNVERIFIED is honest |
| Spot-check S3 (`51946858466`, clinic) and S9 (`51954714022`, backend-components) | failing sha followed by a different passing sha on the same branch; consistent with the doc; class real matches its own definition |
| "bad" probability | computed exactly with a DP over a 3-state matcher. A 32-hex string contains `bad` with p = 0.730 % (1 in 137). The real 36-char v4 string, with 4 dashes breaking the match, gives p = 0.536 % (1 in 187). The doc says "roughly 1 in 130 at 34 start positions" (34/4096 = 1 in 120). Same order of magnitude, slightly high (N1). The mechanism is right |
| `node --test scripts/ci/ci-flake-registry.test.mjs` | 7 tests, 7 pass, 0 fail |
| Mutations (scratch, restored, tree clean) | six mutations, each turns exactly 1 test red: max days 14 to 400; drop the `countsAsPass` check; drop the expired check; matcher ignores expiry; drop `removesFromRequired`/`skip` check; signature min length 12 to 1 |
| Secrets, tokens, private-product names | grep of the added lines for key patterns, tokens, passwords, emails, and for the private product and clinical names: none. Run ids and public repo names only |
| No gate weakened | rules 3 and 5 refuse quarantine that removes a check from `ci-required`, skips it, or counts a failure as pass; no workflow touched; validator not wired. Retry-once on same sha and "red if retry fails" are doc rules only (see N3), and as written they do not weaken a gate |

## Findings
| ID | Severity | Finding |
|---|---|---|
| C1 | Change (before wiring) | The 14-day cap is measured only between `createdAt` and `expires`. Nothing bounds `createdAt` to the past or `expires` against `now`. Reproduced: an entry with `createdAt` 2030-01-01 and `expires` 2030-01-10 returns zero problems and `matchSignature` matches it today with `now` = 2026-12-27, so a quarantine can be active for years. Fix: refuse `createdAt > now` and `expires - now > 14 days`, and add one test. |
| N1 | Note | Probability wording: use "about 1 in 190 per assertion (exact, 36-char v4 string)" instead of "1 in 130". |
| N2 | Note | The 7 UNVERIFIED "real" rows rest on "next sha passed". A flake also passes on the next push, so that evidence cannot separate real from flake. The doc already labels it UNVERIFIED; do not quote 9 real as a measured number. |
| N3 | Note | The doc says each of its seven rules is enforced by the validator. Retry once, `flake-observed`, "changed test file never matched" and the CODEOWNERS rule are not in the code. The validator also refuses only three named flags; unknown keys (for example `required: false`) pass. When wiring, add an allowlist of keys and make the other rules explicit as "to build". |

## Not checked
All 30 runs individually (7 read, within the 12-call cap, no 403); the other S1, S2, S5, S7, S10 rows were not re-read, they rest on W904's logs and the W864 record.

## Next
W904 applies C1 (one fix commit, one test) and sends the new sha; I re-check that delta only. N1 to N3 are wording edits in the same commit.

Labels: MEASURED for the counts, the probability, the tests and mutations and the S8 log; UNVERIFIED for the classification of the unread rows.
