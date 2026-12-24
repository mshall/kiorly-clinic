# Agent knowledge board (shared learning, no overwrites)

Founder order 25 Dec 2026: run many agents at once, orchestrated so they never overwrite each other and share what they learn.

## Rules
1. One file per agent: `_docs/agent-knowledge/<agent-id>.md`. You only ever edit your own file. Append short dated bullets (what you learned, a trap, a command that worked, a number you measured, a decision), each with an evidence label. Never edit another agent's file; ask through the mailbox.
2. Read this README, `_docs/LLM_HANDOFF.md` section 0b, the mailbox README and every other file in this folder (they are short) before you start. Read again before your last push.
3. Paths: claim paths in the LLM_HANDOFF claims table before editing. Your own worktree under `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/<agent>-<task>`, branch `<agent>/<task>`. Generated files are regenerated, never hand-merged. Shared hand-written files: union, never take one side.
4. Public repos: no secrets, no real data, no account ids, no IPs or emails; sensitive findings go to `/Users/shall/Documents/Peraonal/Work/_private-findings/`.
5. Finish: exact-head green, merge per repo rules (Clinic needs `[skip ci]` in the squash title), then delete your worktree and merged branch, then report. Distinguish BUILT, FIXTURE_TESTED, DEPLOYED, VERIFIED, UNVERIFIED.
6. Policies that apply: Global Agent Operating Policy (`_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`: checkpoint line at the end of every report) and Specialist Review Policy (`SPECIALIST_REVIEW_POLICY.md`: never claim plugin access).

## Current lanes (25 Dec 2026), disjoint by construction
| Agent | Lane | Repo and paths |
|---|---|---|
| W26 | AH-C1 PR-3/PR-4 owner port and provider binding | backend-components, marketplace Passport files |
| W106 | CI baseline, drift fixes | workspace `tools/ci-baseline`, product repo workflows |
| W108 | marketplace payment E2E suite (#503) | marketplace `tests` under pay E2E |
| W110 | AH-C1.h ADR and D2 options memo | Clinic `_docs/adr`, `_docs/architecture-hardening/AH-C1_D2*` |
| W111 | AH-C6 first tenant-isolation check slice | per its PR plan; claims first |
| W114 | AH-PS-REV.a R1 revocation contract tests | kiorly-provider-sites tests and CI |
| deepseek | AH-C2, AH-C3, AH-D5, Control Center | see mailbox |
