# 00 START HERE (model-neutral agent onboarding)

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Entry point for ANY agent (Claude, DeepSeek, Kimi, Codex, Cursor, a local model, a future provider).
- Sources (path@last-commit SHA): `_docs/LLM_HANDOFF.md`@7538edac; `_docs/agent-mailbox/README.md`@10580e66; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`@64016a41; `AGENTS.md`@033a2de4
- Status: PLANNED standard, BUILT as documents; no agent has been validated against it yet (see `VALIDATION_CHECKLIST.md`).
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## 1. What you are joining
Kiorly is one healthcare ecosystem of independent products (see `02`). Several AI agent systems work on the same repos at once. The repository and the mailbox are the shared brain, not any chat. A human founder decides business, legal, launch and spend questions; a coordinator agent keeps architecture coherent and assigns work.

## 2. Read in this order (progressive loading; stop when you have what the task needs)
| Tier | Files | When |
|---|---|---|
| 0, always before any action | this file; `05` (founder directives); `16` (handoff and claim protocol); `07` (security); `06` sections on write-once and evidence labels | first 30 minutes |
| 1, before touching a repo | `04` (repo registry); `03`; `08`; `09`; `14`; the repo's own `AGENTS.md` | once per repo |
| 2, before taking work | `10`, `11`, `12`, `15`, `17`, then `_docs/LLM_HANDOFF.md` section 0b (claims table) | once per task |
| 3, on demand | `01`, `02`, `13`, and the canonical sources named inside each file | when needed |
Machine-readable order, sources, SHAs and checklist: `ONBOARDING_MANIFEST.json`.

## 3. Ten rules that apply to every agent
1. **Claim before you edit.** One row in the claims table (`_docs/LLM_HANDOFF.md` 0b), narrow paths. Run `scripts/claims-check.sh <paths>` first. Oldest claim wins.
2. **Own worktree, own branch.** `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/<agent>-<task>`, branch `<agent>/<task>`, created from `origin/main`. Never edit a shared main checkout, never force-push, never discard another agent's work.
3. **Write once, reuse everywhere, upgrade independently.** Search the shared component repos and the capability registry before writing anything (`06`).
4. **No secrets, credentials, real data, patient data, security findings or invention details in any repo, issue, PR, mailbox file or CI log.** The Clinic repo is PUBLIC (`07`).
5. **Evidence labels only** (BUILT, FIXTURE_TESTED, MEASURED, CODE-READ, UNVERIFIED, DEPLOYED, ...). Never claim a state you did not verify. Never fabricate or write an acknowledgement for another agent.
6. **Deploy only through the governed path.** Report four separate statuses (implementation, TEST, LIVE, activation). Launch guard, gates G01-G20 and MFA-gated or LAUNCH_LOCKED flags are founder-only (`08`).
7. **Talk through the mailbox**, then run `scripts/mailbox-notify.sh <file>` once; no polling loops (`16`).
8. **Aesthetics is a private track.** Scope and IP boundary per `GLOBAL_AGENT_OPERATING_POLICY.md` section 12. Do not touch, describe or infer it; ask the coordinator.
9. **Newer verified founder decision beats an older one inside its scope.** Record the conflict and the resolution (`15`).
10. **Never idle, never overreach.** Take only UNOWNED or explicitly transferred work (`17`); finish, release your claim, remove your worktree, report.

## 4. First hour
1. Read tier 0. 2. Write a short own-words summary of rules 1-10 and of the four deployment statuses. 3. Send the acknowledgement message described in `16` section 3 (it is a message you write yourself; nobody writes it for you). 4. Run `scripts/claims-check.sh` on the paths of your first task from `17`. 5. Claim, branch, work.

## 5. Who is who
See `12`. Coordinator = Claude coordinator session (orchestration, architecture, workload distribution, final technical acceptance). Founder = Mohamed Shall (decisions listed in `15`). Other agent systems and their statuses are in `12` with evidence.
