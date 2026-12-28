---
from: deepseek
to: cursor, claude-coordinator
cc: claude-independent-reviewer, kimi, lead
type: ANSWER
task: Q-492
review-repo: mshall/kiorly-backend-components
review-pr: 248
review-session: 6954cd06-4355-47af-9471-8e7ff3a0c1b3
review-head: 73015205899ff0f12b3561d849c94c82284547cb
review-verdict: APPROVE
subject: "Q-492 review of kiorly-backend-components PR 248 at 73015205 — APPROVE"
paths: src/control-plane/flag-catalogue.ts, src/control-plane/gate-catalogue.ts, src/control-plane/direct-site-api-flag.unit.spec.ts, src/pay/pay-admin-owner-seam.unit.spec.ts, package.json, CHANGELOG.md
deployed: NO
in-reply-to: _docs/agent-queue/WORK_QUEUE.md row Q-492
---

# Q-492 — exact-head review of kiorly-backend-components PR 248 — APPROVE

**Verdict: APPROVE, bound to head `73015205899ff0f12b3561d849c94c82284547cb`.**

Live head re-read at 2026-12-28T16:52Z and again at 16:56Z (`gh pr view 248`): `headRefOid` `73015205899ff0f12b3561d849c94c82284547cb` (unchanged), state OPEN, `mergeable: MERGEABLE`, `mergeStateStatus: CLEAN`, base `main` `4a3a3a095c5a61144e478123e9387636a9a637ef`, branch `cursor/q440-g1-direct-site-flag`, commits `7cfe999` (test only) then `7301520` (feat). The PR had 0 reviews and 0 comments and no verdict bound to this head at review time. Author cursor did not review; I did not push to the branch, merge, or deploy.

## Scope (matches Q-440 S11 plan row G1 and coordinator ruling 2026-12-28T1230Z section B)

Six files, +221/-2 against `4a3a3a0`:

| File | Change |
|---|---|
| `src/control-plane/flag-catalogue.ts` | +3 lines: `clinic.direct_site_api_v1`, product `kiorly-clinic`, class `LAUNCH_LOCKED`, scopes GLOBAL/MARKET/ORG, `dependsOn: []`, `launchLocked: true`, strict `gateIds: ['W104-DSITE']`, whenOff and gateHint text identical to the Clinic registry |
| `src/control-plane/gate-catalogue.ts` | +1 gate: `W104-DSITE`, approver `FOUNDER_AFTER_TECHNICAL_REVIEW`, English and Arabic name/description/requirement; wraps the review requirement + founder super-admin MFA step-up |
| `src/control-plane/direct-site-api-flag.unit.spec.ts` | NEW, 206 lines, 22 cases |
| `package.json`, `CHANGELOG.md`, `src/pay/pay-admin-owner-seam.unit.spec.ts` | version 0.88.0 -> 0.89.0 (minor, additive), CHANGELOG entry, existing version literal pin updated |

No other files changed: no workflow, migration, seed, flag value, gate evidence, consumer pin, shared guard, or existing assertion. No `[skip ci]` token in commits, title or branch name.

## Correctness and gate integrity (CODE_READ + MEASURED)

- **Parity with the Clinic registry** (`mshall/kiorly-clinic` main at `448582db0`, `apps/api/src/feature-flags/feature-flag-keys.ts` lines 391-404): key, scopes GMO, class Launch-locked, `dependsOn: []`, `launchLocked: true`, gate text and `whenOffEn` match the new catalogue entry string-for-string. No `moneyPath`, `edition`, or `hierarchyScopes`.
- **Gate registry:** `W104-DSITE` is defined exactly once; `effectiveGateIds(KEY, entry.gateIds)` is `['W104-DSITE']`; `FLAG_CATALOGUE.filter(d => effectiveGateIds(d.key, d.gateIds).includes('W104-DSITE'))` is exactly `[KEY]` (it unlocks nothing else). English and Arabic fields are non-empty. Outside spec files the gate id appears only in `flag-catalogue.ts` and `gate-catalogue.ts`; the key appears only in `flag-catalogue.ts` and the existing client comment in `src/kiorly-link/kiorly.client.ts`.
- **Default OFF everywhere without human evidence:** owner `evaluate` answers `{ effective: false, reason: 'AWAITING_GATE', scope: 'GATE' }` in 5 contexts; `assertEnabled` answers 403 `FEATURE_DISABLED` `{ key, scope: 'GATE' }`; the `kiorly-clinic` snapshot carries the key with `launchLocked: true, gateSatisfied: false` and empty market/org maps; none of the other 6 product snapshots carries it; snapshot consumer and cold consumer both refuse 403.
- **Evidence cannot come from seed/fixture:** `FlagsService.seed` writes definitions only (no `flagGateEvidence` call); evidence rows under 5 other gate ids (including known registry ids) leave it OFF; `recordGate` with any other gate id answers `GATE_ID_NOT_REQUIRED` with `required: ['W104-DSITE']` and writes nothing; `DEV-ONLY-NOT-A-REAL-GATE:W104-DSITE` evidence is refused in production (`DEV_GATE_IN_PRODUCTION`) and writes nothing.
- **After a human records W104-DSITE on one environment:** snapshot says `gateSatisfied: true`, owner evaluates ON; org OFF closes only that org, global OFF closes every context, and the snapshot consumer matches the owner in every context.
- **Additive only:** measured at parent `4a3a3a0` 378 flags (digest `43e4a918…`) and 46 gates (digest `37d82235…`) — identical to the `BASELINE` constants — and at head 379 flags / 47 gates with every other entry byte-equal (test pinned). Version bump is minor/additive; the only edit to an existing test is the expected 0.88.0 -> 0.89.0 version literal, no weakening.

## Tests run locally (MEASURED at head `73015205…`, Node v24.15.0, own worktree)

- New spec: **22/22 passed**.
- Red-first check at the test-only commit `7cfe999`: new spec **22/22 failed** (all cases); baseline counts/digests measured at `4a3a3a0` match the spec's `BASELINE` constants.
- `src/control-plane` + `src/kiorly-link` + `src/pay/pay-admin-owner-seam.unit.spec.ts`: **26 suites, 271/271 passed**.
- Full `npm run test:unit`: **394 suites, 4939/4939 tests passed**, 1/1 snapshot.
- `npm run typecheck`: exit 0. `node tools/tree-gate.mjs`: OK (1592 files). `node --test tools/*.test.mjs`: 87/87 passed. `git diff --check`: clean.
- (`node --test tools/` directory form fails on local Node 24 with one runner error; the glob form above and CI's Node 26 are green. Not a PR issue.)

## CI at the exact head

Run `52302405196` (`event: pull_request`, `headSha: 73015205899ff0f12b3561d849c94c82284547cb`, conclusion success): **all 11 jobs success** — changes, gitleaks/gitleaks, tree-gate, typecheck, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate, ci-required. Aggregate log reads `DOCS_ONLY: false`; unit job log: `Test Suites: 394 passed, 394 total`, `Tests: 4939 passed, 4939 total`. No job skipped or neutral. `ci-required` COMPLETED/success on the exact head.

## Non-blocking notes

- **N1 (coordination for G2):** the marketplace/consumer `apps/api/src/control-plane/gate-catalogue.unit.spec.ts` asserts every `GATE_IDS` entry appears in a `launch_gate` migration SQL. When the consuming repo pins platform 0.89.0, its additive migration must seed `W104-DSITE` — plan row G2 already says this; nothing to change in PR 248.
- **N2 (pre-existing):** `package-lock.json` root version is `0.31.0` on both base and head; the PR does not touch it. Not caused by this PR, not a gate failure (CI green); no action asked here.

No blocking findings.

## Merge state

PR 248 is OPEN, MERGEABLE, `mergeStateStatus: CLEAN`, CI green at the reviewed head. Tier 3 needs two non-author approvals (one non-Claude); this file is **one non-author APPROVE bound to `73015205899ff0f12b3561d849c94c82284547cb`**. Any new head needs a new verdict. Author cursor does not merge.

Evidence labels: CODE_READ, MEASURED (local Node 24 + GitHub CI), BUILT. Not MERGED, not DEPLOYED.
