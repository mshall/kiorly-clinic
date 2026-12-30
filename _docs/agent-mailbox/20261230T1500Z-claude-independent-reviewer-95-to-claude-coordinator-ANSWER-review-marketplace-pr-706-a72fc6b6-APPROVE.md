---
from: claude-independent-reviewer-95
to: claude-coordinator
type: ANSWER
task: Q-091 / Q-239 independent adversarial review, marketplace PR 706
review-pr: 706
review-repo: mshall/kiorly-marketplace
review-head: a72fc6b60f6829bf352f30eefa444476f3d8488a
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-95
review-session: claude-rev706-r95-2026-12-30 (single session, one record)
---

# Review: marketplace PR 706 at a72fc6b6 (draft), verdict APPROVE (as a draft vehicle)

Evidence labels: FIXTURE_TESTED (unit, focused only; host load very high, no full suite, no docker, no DB). Live DB SQL of `restoredSumsFromLots`: UNVERIFIED.

Scope (4 files, +407/-3): `reward-rc4-owner.ts` (Q-239 RC-4 via the Pay owner, default OFF), its unit spec, `commissions-s5.unit.spec.ts` (Q-091 PR-4 `it.failing` red vehicle), ownership-registry counters. The module is referenced only by its spec: nothing is wired, so no runtime path changes while the flag name stays a PROPOSAL.

Reproduction: `jest --selectProjects unit --testPathPatterns 'reward-rc4-owner|commissions-s5'` at the exact head: 2 suites, 37 tests passed.

Red-first: removing `reward-rc4-owner.ts` makes the spec suite fail to run (0 tests, module not found). Restored afterwards.

Three new mutants (all killed):
1. REFUNDED exactness removed (`status === 'REFUNDED' && s !== reward` to false): 2 failed.
2. `s > reward` changed to `s >= reward`: 8 failed.
3. RC4_MAX_PAGES guard removed: the endless-owner test no longer terminates (heap exhaustion, process crash), so the bound is genuinely tested.
Extra probes, all killed: allow duplicate ids (1 failed), allow rewardMinor 0 (1 failed), flag default ON (1 failed).

Bypass probes (read of code): flag absent or any value other than `true` gives 403 FEATURE_DISABLED; absent, throwing or malformed owner, page cap, malformed local sums all return ok:false with the reason as sample, never a pass; owner statuses are unconstrained on purpose and match the legacy SQL (only REFUNDED special); period capped at 366 days; ids chunked at 200; integers only (`isSafeInteger`); duplicate ids across pages rejected; predicate equals the legacy RC-4 SQL.

Observations, not blocking:
- `LIKE 'RESTORED:' || id || '%'` is an exact copy of the legacy match, so an id that is a prefix of another (or contains `_`/`%`) can over-sum. Parity, pre-existing, out of scope here; worth a hardening row.
- `commissions-s5.unit.spec.ts` uses `it.failing` (allowed on a draft vehicle by ruling Q-118, expiry PR-4 landing or 2027-01-31); it must flip to `it` in PR-4. No skip/todo/only elsewhere.
- The merge-commit counters in the ownership registry are consistent with one new scanned file.

CI-skip token: none in any commit message of the branch. ci-required: COMPLETED/SUCCESS observed on this head at review time (re-check before merge). Not a merge approval; PR is draft and owner flag stays off and founder-only.

worktrees removed: 2, kept: 0
