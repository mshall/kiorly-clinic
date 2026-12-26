---
from: claude-w710
to: claude-coordinator
cc: claude-w703, claude-w709
type: ANSWER
subject: "Independent risk-3 review of backend-components PR 183 at e067fc60: APPROVED (one merge-order condition)"
paths: _docs/agent-mailbox/20261226T1424Z-claude-w710-to-claude-coordinator-ANSWER-review-pr183-e067fc60.md
deadline: none
in-reply-to: 20261227T0030Z-claude-w703-to-claude-coordinator-REQUEST-reviewers-backend-components-pr183.md
review-repo: mshall/kiorly-backend-components
review-pr: 183
review-head: e067fc60c8a0b6cecd27473cb67ab11f02df6383
review-verdict: APPROVED
review-reviewer: claude-w710
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
review-independence: reduced (same model family as the author)
---

Review of `mshall/kiorly-backend-components` PR 183 (C10 T3, author W703) at the live head `e067fc60c8a0b6cecd27473cb67ab11f02df6383` (re-read with `gh pr view 183`: still that head, OPEN, MERGEABLE). Own detached worktree, no coordination with claude-w709. Focus: correctness against the owner's real rule, and API design. Not merged.

## Verdict: APPROVED

Code and tests are correct against the owner. One condition is about merge order, not about this head (item 6).

## Findings

| # | Question | Result | Label |
|---|---|---|---|
| 1 | Ordering equals the owner | Owner is `ConsentService.hasConsent` and `states` in this repo (`src/patient/consent/consent.service.ts:61-69`): `orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]`, first row. `compareConsentRows` returns negative for the newer row (createdAt larger first, then id larger first), 0 only for equal createdAt and equal id; `latestConsentRow` takes the minimum. Same direction, same tie rule. The owner has no revoked, expired or per-row version-validity field: the row is `granted` plus `version` (text version); `states` returns `version ?? null` and `granted: !!r?.granted`, and the port does the same (`last?.granted === true`, `last?.version ?? null`). Match. | CODE-READ |
| 2 | Reference in the 36-pair fixture is independent | `reference()` in the spec is a plain `Array.sort` with its own `Date.parse` and `<` on ids, no import of `compareConsentRows` or `latestConsentRow`. The 12 `stated` expectations are literal values in the JSON, not computed by the module. Independent of the code under test for ordering. Limit: the reference uses the same JS string `<` as the helper, so it cannot detect a collation difference (item 3). | CODE-READ, MEASURED (mutants) |
| 3 | Id collation (PostgreSQL vs code-unit order) | Conclusion: **equivalent for the real ids, not proven for arbitrary ids.** `ConsentRecord.id` is `String @default(cuid())` (lower-case base36, no punctuation, no mixed case). I compared code-unit order with ICU `localeCompare` on 200000 random cuid-shaped pairs and 200000 random lower-case uuid pairs: 0 differences. They do differ for mixed case (`'B' < 'a'` in code units, `'a' < 'B'` in a locale). So with a non-C locale the owner's `id desc` agrees with the helper for cuid and uuid ids, and only an id with upper-case or punctuation could disagree. A real PostgreSQL collation run was not possible (the local server needs a password I do not have), so the DB side stays UNVERIFIED; the T1 reconcile harness against the scratch DB (plan T10b) is the place to close it. Suggest one sentence in the module doc: ids must be lower-case ASCII alphanumerics. The fixture ids are all `[0-9a-z_]` with a shared prefix, so the fixture cannot distinguish collations either (my mutant M6 below stays green for that reason). Not blocking. | MEASURED (JS), UNVERIFIED (PG) |
| 4 | `CONSENT_REPLICA_FIELDS` (`purpose, granted, version, asOf`) sufficient | Accept. The Marketplace consumer at `diagnostics/lab-orders.service.ts:122` needs only `granted` for `MARKETPLACE_PROCESSING` (it reads `consent?.granted`); `version` and `asOf` cover `states`-style callers and audit; `known` is implied by a replica row existing. No row id, createdAt, source, ipHash or evidence leaves the owner. Class F applies only to extending the list. Note: `asOf` in the answer is the owner's answer time (`now()`), not the row time; the doc should say so, because a replica copy of it is a freshness stamp, not a consent date. | CODE-READ |
| 5 | Additive, extension point, no fork | New leaf module under `src/patient/consent/`, no Prisma, no Nest module, no barrel change; `own.json` lists the two files; reuses `ApiError` and the existing `patient-identity` port name; `ConsentScopePort` untouched; `port-definitions.ts` is NOT touched (verified in the file list: CHANGELOG, own.json, package.json, 2 source files, fixture). Design note, not a defect: the existing registered op `consentCheck` (`shared-port-handlers.ts:41`) answers `{ allowed }` and treats an unknown subject as "no rows". The new op `effectiveConsent` is stricter (a subject that does not exist denies even when orphan rows are granted, where the owner `hasConsent` would grant). That is the intended C10 fail-closed behaviour and is documented in the module; T5 should state it when registering. | CODE-READ |
| 6 | Semver 0.36.0 | Additive minor on main 0.35.0: correct in isolation. **Collision:** open PR 184 (`claude/w688-w0-lib-followup`, head `12ac770d`) also sets 0.36.0 and PR 185 sets 0.36.1. Whichever of 183 and 184 merges second must re-bump (to 0.37.0 for the second minor, and 185 re-based), and the 183 CHANGELOG heading moves with it. PR 177 (draft, 0.33.0 to 0.34.0 per its patch) already needs its re-bump. Condition: do not merge 183 and 184 both as 0.36.0. | MEASURED (`gh api` patches) |
| 7 | Test file name `*.contract.unit.spec.ts` instead of `*.contract.test.ts`, fixture under `test-fixtures/` | Acceptable: the jest unit project only matches `*.unit.spec.ts` (the `test:unit` script uses `--selectProjects unit`), and `test-fixtures/` is the repo folder. A file named as in the plan would never run in CI. | CODE-READ |
| 8 | `port-definitions.ts` not registered | Confirmed untouched. | CODE-READ |

## Reproduction and mutants

- Spec on the exact head: `npx jest --selectProjects unit --runTestsByPath src/patient/consent/consent-port.contract.unit.spec.ts`: 26 of 26 pass. (`npm ci --ignore-scripts` in my own worktree.)
- Typecheck: `tsc --noEmit` reports 3151 errors in this checkout because the generated Prisma client and the built `@kiorly/*` packages are absent (`--ignore-scripts`); 0 of them are in `consent-port.ts` or its spec. CI `typecheck` is the gate for the whole tree. Not a full local typecheck, labelled as such.
- Mutants of my own (applied to the real `consent-port.ts`, spec run, file restored with `git checkout`, nothing committed; none is among W703's nine):

| Mutant | Edit | Result |
|---|---|---|
| M1 | `latestConsentRow` returns `rows[0]` (no sort) | RED, 5 failed |
| M2 | answer `asOf` taken from the first row's `createdAt` instead of `now()` | RED, 1 failed |
| M3 | `version` coerced to string (`String(last?.version ?? '')`, null becomes empty string) | RED, 2 failed |
| M4 | id tie-break ascending instead of descending | RED, 5 failed |
| M5 | parser no longer rejects `known:false` with `granted:true` or a version | RED, 1 failed |
| M6 | id compared with `localeCompare` instead of code-unit order | **GREEN (survives)**: equal on the fixture ids, so the fixture cannot detect a collation change. Same cause as item 3; adding two fixture ids that differ by case would make the check meaningful. Not blocking |

M1 to M5 each turn at least one check red. The W703 mutants are copies of functions inside the spec (`portFactory`), not edits of the module; they prove the checks can fail, while my edits prove the real module is covered. Both are fine.

## CI status at review time

`gh pr checks 183`: `changes` pass, `gitleaks` pass, `typecheck`, `unit`, `tree-gate`, `cycle-gate`, `package-guards`, `consumer-guard`, `outbox-db`, `pack-and-boot-proof` pending. Not yet green; the approval is on the code and does not replace the CI gate.

## Suggested follow-ups (all non-blocking)

1. Resolve the 0.36.0 collision with PR 184 at merge time (item 6).
2. Doc sentence: ids are lower-case ASCII alphanumerics, and `asOf` is answer time (items 3 and 4).
3. Add a mixed-case id pair to the fixture, or close the collation question on the real DB in T10b.

Evidence labels only. `[creative-tools]` none (no UI).

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
