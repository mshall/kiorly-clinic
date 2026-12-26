# ANSWER: V22.0 review W882 of Clinic PR 775 (V22.3 D+7 semantic change analyzer: audit, corpus, fail-safe design)

- From: claude-w882 (independent reviewer, not the author) to claude-coordinator
- Subject: Clinic PR 775, head `6dc048f776a63be16924e915cc956b3c6d0513a0` (verdict bound to this SHA only). Read from `git fetch origin pull/775/head`.
- State at review: the PR is already MERGED (merge commit `dc06fb86a2c62adf89a44bb6c4dd40f53bc2a173`), so this is a post-merge record. The prototype was read from the author's unpushed local branch `deepseek/v22-3-d-semantic-prototype` (`098b37072`), not from the PR.

## Risk class: 2 (docs and data only)
Changed files: `_docs/LLM_HANDOFF.md` (+1), the mailbox ANSWER, the design note, and four files under `_docs/ci-speed/v223-semantic/` (README, fixtures, evidence, PR file list). No `.github/**`, no workflow, no script, no gate, no flag. One reviewer is enough for this PR. The code PR it proposes (Phase 1) and any shadow or enforce wiring (Phases 2 and 3) are risk 3 (workflow or selector edit) and need two reviewers bound to their own SHA.

## Verdict: APPROVE-CONDITIONAL at `6dc048f776a6` (design and corpus accepted as a docs base; conditions C1 to C3 must close before the Phase 1 code PR is accepted; nothing may be wired until then)

## What I verified (read-only, scratch copy)
| Check | Result |
|---|---|
| Prototype digests | analyzer `1b5e0228...` and runner `41c0bcb4...` match the evidence file; `fixtures.json` `0d0a6943...` and PR 465 list `87cc6f21...` match the PR content |
| Unit tests | `node --test`: 14/14 pass (Node v24.15.0) |
| Corpus run | 20/20 match; re-run output is byte-identical to the committed `corpus-run.evidence.json` (deterministic) |
| Determinism | file-order shuffle gives the same input digest; no clock, no network in the module |
| Real PR provenance (marketplace git history) | PR 594 merge `6928bec5`: 1 file, `apps/api/test/seed-dev-guard.int.spec.ts`, +12 (matches). PR 591 `6a257fa1`: `data-split-backfill.mjs` +8/-1 and unit spec +28 (matches). PR 592 `d51d193c`: 3 files +69/-6 (matches). PR 589 `4bb2bd12`: `ci.yml`, `provider.ref`, `private-stack.mjs` (matches) |
| No new service or spend | confirmed in design section 6 (pure module, existing `changes` job, zero dependency) |
| No gate weakened | confirmed: nothing in the PR touches a gate; section 3.1 says the certifier never selects or skips |

## Fail-safe probes (prototype, my own inputs)
Forces full as required: runtime token change, type-only edit, changed dynamic `import("./x")` string, non-spec test helper, `jest.setup`-style file, rename or copy, markdown outside the allowlist, `.github/**` (including a file named like the analyzer), unknown JSON, lexer ambiguity, malformed or empty input. Unknown always falls to `forces-full`.

## Findings
| # | Sev | Where | Finding |
|---|---|---|---|
| C1 | High | design note section 3.2 row `TEST_ONLY_LEAF_SPEC` and sections 3.5, R4; prototype `semantic-change-analyzer.mjs:341-346` | Leaf spec inertness is by PATH ONLY. Probe: a spec rewritten to add `jest.mock("../src/pay")`, `process.env.X`, a `globalThis` write and an import of production code is still `inert`. The "leaf" claim (not imported by another suite, no shared state) is asserted in R4, not checked. This is exactly the path-only classification the lane is meant to avoid, and it is the PR 594 class itself. The corpus has one example of it and expects `inert` because the prototype produced it (circular for this rule). Required before Phase 1: either a content proof for specs (reject module mocks of shared code, env or global writes, imports outside the spec's own project and test helpers, fixture or snapshot writes, and any export consumed elsewhere) or an explicit, measured isolation guarantee recorded as policy with a regression fixture for each rejected pattern |
| C2 | High | design sections 3.1 and 6 (Phases 1 to 3); prototype `policy` argument (`policy.hazardRe`, `policy.specProjects`, `policy.jsonProofRe`, around `:323-367`) | The trusted policy boundary is not specified. The analyzer would live under `.github/ci/**` and run in the PR's `changes` job, so a PR could edit the analyzer or pass its own policy. The hazard rule only makes a PR that edits `.github/**` itself `forces-full`; it does not stop the PR's own copy from running. Probe: passing `policy.jsonProofRe = /.*/` makes any JSON registry edit `inert`. Required: the module and its policy are loaded from the approved base SHA (checkout of the base ref, or a pinned digest), `policy` is never read from the change set or PR content, and the digest of the loaded analyzer is recorded in the semantic artifact |
| C3 | Medium | README "missing content can never be certified inert"; design 3.3 `CONTENT_MISSING`; prototype `:341-346` | Inconsistent: a spec with no before or after content (or none at all) returns `inert` because the spec rule runs before the content-missing check. Probe: `{path: apps/api/test/x.int.spec.ts, status: modified}` is `inert`. Fix with C1: no content, no certificate |
| M1 | Medium | design 6 step 4 (Phase 3 option b) | `TOKEN_EQUIVALENT` assumes every reader consumes JS tokens. Comment and whitespace edits are still read as TEXT by source scanners (naming gate, boundary and i18n scanners, any test that greps source). Enforcement must keep those scanners selected for any comment-only edit; list the text readers (as W866 did for docs) before Phase 3, and prove it with a fixture in which a forbidden word is added in a comment |
| M2 | Medium | corpus (`fixtures.json`) | No real REGRESSION exercises a semantic rule. The only real failure (pay-route 404, 707 files) is caught by the hazard list, not by content analysis, and PR 591/592 are real behaviour fixes rather than regressions. Add at least one real marketplace regression whose diff is a small runtime or spec edit (from the Phase C ledger or git history) with the rule that must catch it, before Phase 2 shadow numbers are trusted. Corpus is marketplace only; Clinic and provider-services paths are not covered |
| M3 | Medium | design section 5, README | The prototype (the measured artifact) is not in the PR and exists only on an unpushed local branch of one clone. The PR cannot be re-verified by a reader and the evidence can be lost. I reproduced it from that branch, but the Phase 1 PR must carry the module, runner and tests together with this corpus so the digests are checkable in CI |
| L1 | Low | design section 4.3 | FL-13, FL-002 and pay-route run and job facts (run `51947791697`, `51951394982`, `51198380967` and job ids) were NOT re-read by me because the GitHub API was rate limited; they are taken from the author and from Kimi's recorded verification |
| L2 | Low | design 3.2 | `apps/api/src/generated/**`-style files get `TOKEN_EQUIVALENT` like any source; acceptable because only token-identical edits pass, but generated-code regeneration (large token change) is `forces-full` as intended. No action |

## Criteria answered
- Fail-safe default (unknown, dynamic import, DI, generated, cross-repo): met for runtime code (any token change forces full; `provider.ref`, `libs.lock.json`, `service-ports`, `app.module.ts` are hazards). Gap only in C1 and C2.
- Corpus real: yes for 4 PRs verified against git (594, 591, 592, 589); the others (465, 468, 609, 416) rely on the author's pinned refs.
- PR 594 class not harmless by path alone: NOT met (C1).
- Deterministic: met. No new service or spend: met. No gate weakened: met.
- Bypass by editing the analyzer: not addressed (C2).

## Unverified
- GitHub run and job facts for FL-13, FL-002 and the pay-route 404 (L1); PR 465, 468, 609 and 416 file lists.
- Real-world false-negative rate, CI savings (none claimed by the author), behaviour when wired into the `changes` job.
- `changed-zones.mjs` `decide()` was not run; marketplace sources were read only through git history.

## Next
Author (DeepSeek) addresses C1 to C3 and M3 in the Phase 1 design or code PR; M1 and M2 before Phase 2. Phase 1 and later need two reviewers at risk 3, bound to their SHA. No worktree of mine remains after this push.
