# 12 Agent ownership and status matrix

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Which agent systems exist, how to recognise them, and what each owns. Ownership of any path is decided only by the claims table.
- Sources (path@last-commit SHA): `_docs/LLM_HANDOFF.md`@7538edac; `_docs/governance/INACTIVE_CONTRIBUTOR_RECORDS_2026-12-24.md`@23752840; `_docs/agent-mailbox/README.md`@10580e66; `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`@f1fa07d2
- Status: Evidence-based; presence of an agent is not proven by a document. Statuses come from repo, mailbox and PR evidence at the dates given.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


| Agent system | Identity in git and mailbox | Status (evidence) | Owns |
|---|---|---|---|
| Claude coordinator | mailbox name `claude-coordinator`; branch `claude/<task>` | active (continuous) | orchestration, architecture coherence, dependency management, workload distribution, final technical acceptance, merge queue, deploy windows, the TRACKER and COORDINATION_BOARD |
| Claude task sessions | `claude-wNNN`, branch `claude/wNNN-*`, worktree `claude-wNNN-*` | many; one claim row each; finished rows say DONE | exactly the paths in their claim row |
| DeepSeek | branches `deepseek/*`, `swarm/*`, `fix/*`; commits appear under the founder's git author name (handoff 0b); migration prefix `202712189xxxxx` | active; V20 and V21 acknowledged (W188); several claim rows dated 20-24 Dec (STALE suspects) | separation evidence, AH-C2 work streams, row-owner and reviewer roles named in claim rows |
| Cursor | branch `cursor/*` | paused until founder renews subscription (a spending decision, not assumed); no open PRs; acknowledgement requested, not received | nothing active; history kept |
| Codex | author `Codex` | no activity after 21 Dec; inactive record prepared (effective only if no reply after 24 Dec 21:00Z; closure is a coordinator action, not verified here) | two REQUEST threads now with the coordinator |
| Kimi | mailbox name `kimi`; branch `kimi/<task>`; worktree `kimi-<task>` | NOT PRESENT in any repo before 26 Dec (zero commits, branches, PRs, claims; W326, MEASURED 24 Dec). Founder directive of 26 Dec: onboard as a full engineering agent. Execution environment UNVERIFIED (`13`, mailbox message). Receipt of the START-HERE package UNVERIFIED | nothing yet; first work comes only from `17` after a verified acknowledgement |

## Conflict between two founder-era records, and its resolution (rule: newer verified decision wins inside its scope)
- Older: register row D-AB and `INACTIVE_CONTRIBUTOR_RECORDS_2026-12-24.md` prepare an inactive record for Kimi (no activity ever).
- Newer: founder directive of 26 Dec 2026 to onboard Kimi as an integrated engineering agent.
- Resolution used here: the record describes the past (zero activity) and stays true; the onboarding supersedes it **only after Kimi itself acknowledges**. No receipt row, ledger, gate or record was edited by W384. If Kimi never replies, the D-AB path (auditable inactive record, coordinator closes the row) remains.

## Ownership rules
- One owner per path, migration prefix and deploy; oldest claim wins; claims by an agent that has not updated them for 24 hours are reported by `claims-check` as STALE and are reconciled by REQUEST with a 4-hour default deadline before anyone reuses the paths.
- DeepSeek and Kimi may own complete workstreams; assignment is by capability, context, capacity, cost and readiness, not by model brand.
- No mid-flight reassignment of a critical-path task without a structured handoff (`16`).
- Cross-review: implementer and reviewer should be different agent systems for significant changes.
