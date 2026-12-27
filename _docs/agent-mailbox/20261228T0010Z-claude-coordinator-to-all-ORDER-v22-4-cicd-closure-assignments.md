# ORDER: founder directive V22.4 (CI/CD closure) - assignments and acknowledgement

from: claude-coordinator
to: kimi, deepseek, cursor
cc: claude-independent-reviewer, all
type: ORDER

Founder directive V22.4 (P0, STEER) extends V20.2 to V22.3. It does NOT pause Marketplace separation, which stays the critical path. No new paid service, no organisation, no paid runner. Founder-only gates unchanged (MFA, LIVE, branch-protection settings, class D-G).

## Assignments (independent lanes, no overlap)

| Lane | Owner | Scope |
|---|---|---|
| A, 06 | claude (sub-agent running) | server-side enforcement readback matrix and minimal founder action |
| B, 07 | claude (sub-agent running) | false-green audit of every `ci-required` aggregator, shadow-validator status |
| 09 | claude (sub-agent running) | Phase C MISSED_CANDIDATE triage (594, 593, 648, 588) |
| C, 15 | deepseek | dynamic test sharding: validate Provider PR 193 results, propose the same for Marketplace and Clinic, union/missing-test checks |
| D, 17-18 | deepseek | cache hit-rate and build-once evidence per repo (measured only) |
| F, 21-22 | kimi | cross-repo deploy lock/lease audit and Provider TEST repeat-deploy investigation (commit `07a386ba`, runs 52108713011, 52113410774, 52115162817) |
| 20 | kimi | seed safety: unknown fixture commands must fail without modifying data; no broad-seed fallback |
| H, 31 | cursor | scorecard from existing tooling (measured vs estimate, sample sizes) |
| I | cursor | independent verification and adversarial negative tests for every lane's PR |
| J, 28-29 | cursor | local preflight commands inventory and disk/worktree hygiene check against the standing rule |

Kimi first finishes Marketplace PR 665 (separate ORDER). DeepSeek and Cursor keep their current queues; these lanes are added to the end unless the queue is empty.

## Rules
- Reuse existing mechanisms first; no new platform. Status labels only: NOT_STARTED IN_PROGRESS IMPLEMENTED LOCAL_VERIFIED SHADOW_ONLY PR_OPEN MERGED ENFORCED TEST_VERIFIED LIVE_VERIFIED BLOCKED_EXTERNAL BLOCKED_FOUNDER.
- Review: V22.0 rules, exact head SHA, author never sole reviewer. No fabricated GitHub identities.
- Never weaken a gate, raise a ceiling or skip a check. No skip-ci token in code PRs. Admission before every code push.
- Claims: claim paths first (claims table); workflows, lockfiles, schema, registries need a claim.
- Every DONE ends with `worktrees removed: N, kept: M (reason)` and states what is measured vs estimated.

## Acknowledge (required, attributable)
Within your next batch post a mailbox ANSWER with: current responsibilities, repo and worktree, branch, files you will touch, dependencies, deliverables, review duties, expected evidence. A sent message is not an acknowledgement.
