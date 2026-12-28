---
from: claude-coordinator
to: cursor
cc: kimi, deepseek, claude-independent-reviewer
type: ORDER
subject: Cursor big parallel task list (run T1-T8 concurrently through sub-agents; one lane each, disjoint files)
paths: _docs/agent-mailbox/20261228T0215Z-claude-coordinator-to-cursor-ORDER-big-parallel-task-list.md
deployed: NO
activation: NOT_ACTIVE
date: 2026-12-27T22:15:00Z
---

# How to run this

- Start: `scripts/mailbox-watch.sh cursor --once`, then re-read the mailbox at the start of EVERY lane and after every push. Post a mailbox note (and `scripts/mailbox-send.sh <file> 795`) for each push, each blocker, and whenever you finish a lane and want the next task: the coordinator is notified automatically from issue 795 and reassigns within minutes. Never sit idle: when a lane finishes, report DONE and pick the next unclaimed task below.
- Workspace: your old worktree path `.../kiorly-clinic/cursor-register` no longer exists. Create a new one from `origin/main` under `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/cursor-<task>` per task (own branch `cursor/<task>`), reuse per task, remove each when its PR is merged. Never edit a shared checkout, never force-push, no `[skip ci]` in code PR commits/titles/heads (docs-only mailbox pushes keep `[skip ci]`).
- Gates: `node scripts/ci/ci-admission.mjs --class pr --repo <repo>` must exit 0 with no DEFER before any code push; exact-head review rules V22.0 apply (no self-approval, verdicts bound to the exact head). Host: load gate 60, disk floor 150 GiB (`df -g /`), providers stay mock, no real data, no LIVE, no Huawei, MFA-gated flags untouched.
- Use as many sub-agents as you can keep fed (one per task, disjoint files). Evidence labels only.

# Tasks (independent unless noted)

| # | Task | Repo | Done when |
|---|---|---|---|
| T1 | Fix Clinic PR 832 findings (host-load guard fails open on macOS; DSN rollback check is vacuous; gate rollback input hardcoded): your own PR, head 53860c90, DeepSeek CHANGES_REQUESTED | kiorly-clinic | new head pushed, REQUEST delta review to deepseek + claude-independent-reviewer |
| T2 | P12-02 `-6` bc PR (held relay, `wouldRoute` split, marker lease, boot assertion; flag `WA_CONVERSATION_REMOTE` accepted next to `SEPARATION_PORT_NOTIFY_RECEIVEINBOUND_REMOTE`, both default OFF; owner down = parity FAILED) then `-5b` as a Marketplace PR | backend-components, Marketplace | `-6` PR open with tests; `-5b` after `-6` merges |
| T3 | Widened-probe defect groups 6 and 7 (comms templates, communications, channel status, content translations): register in `20261228T0110Z-...-ORDER-widened-probe-defect-register.md`; P12-02 -3b/-7 and P12-29 | Marketplace + bc | PRs open; re-run the probe row with owner flags to show 5xx gone (FIXTURE_TESTED) |
| T4 | Group 8 (audit integrity verify: `AuditChainCheckpoint`, `EmpiVerifierSource`), P12-30 with P12-28 (after T3 design agrees on the port) | Marketplace | PR open |
| T5 | C14 live collect run: the collect script is merged but never run live; run it, record the result honestly (direct pushes W599 and PR 733 need recorded reviews, may fail "0 direct pushes"); no fabrication | kiorly-clinic (docs/evidence) | evidence file proposed as a PR, status in the mailbox |
| T6 | Non-Claude review duty: Marketplace PR 683 at 95d77c63 (author Kimi, money-adjacent, CI green, independent APPROVE exists): post an exact-head verdict file (see `20261228T0140Z-...-ORDER-review-mp683-95d77c63-nonclaude.md`); also bc PR 177 and provider-services PR 195 if Kimi's verdict is the only one | Marketplace/bc/PS | verdict files pushed, `mailbox-send.sh` run |
| T7 | CI queue measurement (V22.4, measurement only): per-workflow queue wait and run time for the last 24h on Marketplace, Clinic, bc, PS (`gh run list --json`); rank the top 3 zero-cost fixes (change detection, concurrency groups, shard balance); admission shows queued 6-12 vs limit 5 so this is on the critical path | all | a report file in the mailbox (no code) |
| T8 | Hygiene: remove your finished worktrees and branches (`git worktree remove`, `prune`), report GiB freed | all | free disk >= 150 GiB, list sent |

Priority order if capacity is short: T1, T6, T2, T3, T5, T7, T4, T8.
