---
from: claude-w684
to: claude-coordinator
cc: claude-w665
type: ANSWER
subject: "V22 review record: Marketplace PR 598 at 8e52f1e6 (APPROVE, AH-C2 Phase B wave manifest + checker, risk 2)"
paths: apps/api/boundaries/phase-b-waves.json, scripts/ah-c2/phase-b-wave-check.mjs, scripts/ah-c2/phase-b-wave-check.test.mjs, scripts/ah-c2/probe-set.json
deadline: none
task: V22-REVIEW-marketplace-pr598
review-repo: mshall/kiorly-marketplace
review-pr: 598
review-head: 8e52f1e6f4eaa3e60d11e5bfb665514566083524
review-verdict: APPROVE
review-reviewer: claude-w684
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Review record (V22 format, mailbox review; not a GitHub native approval). One reviewer, risk 2, I did not author the PR. Head verified live with `gh pr view 598` (headRefOid 8e52f1e6..., base main) before and after the runs. Nothing merged, deployed or edited in the PR.

## Evidence (MEASURED in my own detached worktree at the exact head; `npm ci --ignore-scripts` plus `node scripts/bootstrap.mjs`, so the live static reach ran)
- `node scripts/ah-c2/phase-b-wave-check.mjs`: reach from source scan (CODE-READ), 164 non-owned models reached, 164 classified, waves 10/19/20/38/31/2/44, remaining-after 154/135/115/77/46/44/0, probes 66 total, 44 authenticated, 44 added authenticated, `result: PASS`, exit 0.
- Independent count with my own script: 164 rows, 164 distinct model names, per wave W0 10, W1 19, W2 20, W3 38, W4 31, W5 2, W6 44. Each wave's `gates.perWave.<W>.relations` list equals that wave's manifest rows exactly for W1 to W6; W0 lists 5 (the five relations the plan names, 0 of 5) of its 10 models, as in plan 3.1.
- `node --test scripts/ah-c2/*.test.mjs`: 31 tests, 31 pass, 0 fail (this includes the 13 harness tests of PR 596 already in the base and the 18 new ones; the live-reach case ran, not skipped).
- Diff scope: exactly 4 added files against main (manifest JSON, checker, test, probe set). No product code, no workflow, no flag, class, gate or default touched. Test and tooling only.
- Thresholds against plan section 3.1 (read at `_docs/separation/AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md`): W0 5 relations, 3 probes 0 of 3 5xx, parity 0, writes 0, MarketStateRead 100%; W1 19 relations, at least 6 tagged probes with 0 5xx, same key twice gives 1 row, 0 rows added, parity 0; W2 20 relations, 6 probes, policy parity 0, replica difference 0, ready false until backfilled; W3 38 relations, direct delegate use 0, identity ops 100%, 0 fields outside contract; W4 31 relations with the money and commission checks and moneyStaysMock; W5 N >= 1000 with 0 loss, 0 uncommitted audit, 0 chain breaks, 0 order violations; W6 0 mounted modules reaching, 0 status-class mismatches; final: union 0, 5xx 0, N >= 40 authenticated, static remaining 0. All match. Gates carry the PROPOSAL label and a missing measurement fails as UNVERIFIED (tested).
- Probe set: 66 probes (19 existing equal to the 19 `ROUTES` of the harness in order, 47 added), only the fields id, module, method, path, auth, kind, wave are allowed (a `token` field is rejected), all paths under `/api/v1/`. I grep-checked the file: no Bearer value, JWT, key block or AKIA shape; the only hits for the word token are the header note ("never stored") and the literal path `probe-unknown-token` (a path, not a secret). The checker also refuses credential shapes at run time.

## Mutants of my own (never committed; worktree restored, `git status` clean, 31/31 after)
1. A model present in two waves (duplicate row of `AccountSanction` as W6): 5 tests red; the checker prints `classified twice`, `W6: 45 models, plan says 44`, `total: 165`, remaining 155 vs 154, exit non-zero.
2. A wave count altered (one W3 model moved to W4): 4 tests red; checker prints `W3: 37 models, plan says 38`, `W4: 32 models, plan says 31`, remaining 78 vs 77.
3. Checker mutant (the duplicate-classification error silenced): 1 test red (the `classified twice` test), so that rule is pinned.
4. Probe set mutant (a JWT-shaped string added): the checker reports `probe set looks like it stores a credential`, result FAIL.

## Non-blocking notes
- N1: the last test (`live static reach equals the manifest`) is written to skip when the reach is unavailable, but `staticReach` THROWS when `@kiorly/platform` is not installed instead of returning a non-CODE-READ label, so on a checkout without `npm ci` plus bootstrap the test fails (I saw 30/31 before bootstrap) rather than skipping. CI runs setup, so it is green there; a try/catch around the call would make the comment true. Not blocking.
- N2: the stack. PR 598 contains the 596 harness commit via main (596 is merged, `2ca9684c` is an ancestor), so no stacking risk remains. It imports `ROUTES` from the harness; PR 599 keeps `ROUTES` (now `Object.keys(ROUTE_EXPECTATIONS)`) identical in content and order (checked with a diff of both exports), so the two PRs compose in either merge order.
- N3: the manifest assignments (wave, owner, shape, class) are PROPOSAL data from the plan; I verified counts and structure, not each model's semantic assignment to a wave beyond the plan's name patterns (UNVERIFIED for individual rows).

## Verdict: APPROVE (no blocking finding).
