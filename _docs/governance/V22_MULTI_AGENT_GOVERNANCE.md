# V22.0 multi-agent engineering governance (founder P0, 26 Dec 2026)

Status: ADOPTED as a standing directive; enforcement tooling is NOT_STARTED unless a row below says otherwise. This file is a link-only summary; the founder text is the source. It extends, never duplicates, the existing mechanisms (claims table, mailbox, exact-head-gate, CI fitness, `GLOBAL_AGENT_OPERATING_POLICY.md`).

## Principles (permanent)
- No author approves their own work; every material change gets an independent review; self-review stays mandatory.
- Evidence beats agent claims; green CI alone is not proof; never fabricate results, approvals or independence.
- Never weaken a gate to get green; founder-only, legal, clinical and financial gates are unchanged.
- No calendar waits pre-launch (see `GLOBAL_AGENT_OPERATING_POLICY.md` section 15).
- The private local-only product keeps its own deploy restrictions and is never described in public files.

## Risk levels and review count
| Level | Examples | Independent reviews |
|---|---|---|
| 1 Low | docs, copy, minor visual | 1 light |
| 2 Standard | routine features, internal APIs | 1 full |
| 3 High | boundaries, migrations, shared components, auth, infra, contracts, deploy workflows | 1 independent, deeper review, plus rollback check |
| 4 Critical | ledger, payouts, identity, clinical data, consent, tenant isolation, destructive DB ops | 1 qualified independent, deepest review: negative-path, recovery and the existing human gates |

Amended by the founder ruling 31 Dec 2026 (`_docs/governance/REVIEW_POLICY_SINGLE_INDEPENDENT_2026-12-31.md`): ONE qualified independent reviewer is enough at every level; higher risk means deeper review and stronger evidence, not more AI reviewers. The earlier two-reviewer count for levels 3 and 4 is removed. Mandatory human, specialist, clinical-safety, security-signature and financial dual-control approvals are unchanged and no agent may issue them.
Mixed scope takes the highest level. The author never downgrades risk.

## Review routing (initial, adapt with evidence)
Claude work: DeepSeek or Kimi reviews. DeepSeek work: Claude or Kimi. Kimi work: Claude or DeepSeek. Cross-family review is strongly preferred (high risk especially) but not mandatory. A same-family reviewer is allowed when a cross-family one is unavailable, only if it is a separate agent with clean context that had no part in writing, designing or directing the change, inspects requirements, code, security and tests itself, may request changes freely, produces its own evidence and binds approval to the exact head SHA; at high risk it adds deeper review, negative tests and stronger evidence. A supervisory agent that directs a local model's work is not independent of that work. The record states `review-independence: SAME_FAMILY_INDEPENDENT` or `CROSS_FAMILY_INDEPENDENT`; a different session name alone is not independence. Reviewer pool: claude, deepseek, kimi, cursor (and their numbered reviewer sub-names); ChatGPT/Codex is not in it. Aliases of one session count once. Local free model (Ollama) is level 1: drafts and tests only, never a reviewer of record.

## Review record (one per review, bound to exact SHAs)
Repository, PR, task id, author agent, reviewer agent and session, risk level, base SHA, reviewed head SHA, merge-candidate SHA, findings, tests independently run, verdict, evidence links, timestamp. Mailbox form (Q-321, 28 Dec 2026): a verdict file that a closure criterion relies on carries front matter `criterion: C<n>`, `review-repo`, `review-session`, `review-head` (40-hex exact head) and `review-verdict` (APPROVE, CHANGES_REQUESTED or COMMENT; COMMENT is not recorded as evidence); without them the producer `scripts/separation/ah-c2-reviews-from-mailbox.mjs` yields 0 records. Details: `_docs/agent-mailbox/README.md` section 3d; earlier files are not rewritten. A new head invalidates the approval. The record must come from the trusted base branch, never from the PR branch. GitHub account model: one shared personal account, so engineering reviews are NOT native GitHub approvals and are never presented as such.

## States
PLANNED, CLAIMED, IMPLEMENTING, SELF_REVIEW, READY_FOR_REVIEW, IN_REVIEW, CHANGES_REQUESTED, RE_REVIEW, APPROVED, CI_VERIFIED, MERGED, DEPLOYED_TEST, VERIFIED_TEST, DEPLOYED_LIVE, VERIFIED_LIVE, BLOCKED, PARTIALLY_VERIFIED, CLOSED. Skipping a state needs a written reason.

## Workstreams, owners and honest status (26 Dec 2026)
| WS | Scope | Owner | Status |
|---|---|---|---|
| A | repo discovery and baseline (PR volume, review coverage, CI P50/P95, queue, failure rate; unknown stays UNKNOWN) | DeepSeek | ASSIGNED, not acknowledged |
| B | cross-agent review orchestration | Claude subagent | NOT_STARTED |
| C | risk classification and enforcement | Claude subagent | NOT_STARTED |
| D | architecture and cross-repo governance (extend fitness) | Claude subagent | NOT_STARTED |
| E | retrospective review from the real V20.2 baseline (find it, do not invent it) | Kimi + DeepSeek | ASSIGNED, not acknowledged |
| F | independent test engineering | Kimi | ASSIGNED, not acknowledged |
| G | CI performance and cost | DeepSeek | ASSIGNED, not acknowledged |
| H | agent scorecards (implementation, review, coordination separately; no vanity metrics) | Claude subagent | NOT_STARTED |
| I-K | security/privacy readiness, onboarding, propagation to repos | Claude subagent | NOT_STARTED |
| L | independent validation of the governance system itself | a reviewer who did not build it | NOT_STARTED |
Capacity: Claude has 4 subagents; work starts in the order the separation critical path allows. Cursor and Codex: UNREACHABLE (no verified access).

## Communication status ladder
SENT, DELIVERED, ACKNOWLEDGED, ASSIGNED, IN_PROGRESS, COMPLETED, UNREACHABLE. Only evidence moves a row up.

## Known enforcement limits (honest)
No GitHub organization, so no native required-reviewer rule; the gate is an engineering check on the trusted base plus the mailbox record. Branch protection stays as is.
- Enforcement tooling (W604, V22.1 item 13): `scripts/ci/safe-merge.sh` (fail-closed merge wrapper bound to the exact head and to review records on the trusted base) and the main-push guard in `.githooks/pre-push`. Runbook, review record format and limits: `_docs/runbooks/SAFE_MERGE.md`. Client-side hooks can be bypassed with `--no-verify`; the wrapper protects only agents that use it.
