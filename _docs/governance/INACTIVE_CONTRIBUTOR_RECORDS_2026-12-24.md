# Contributor status records: Cursor, Kimi, Codex (founder decision D-AB)

Prepared by Claude W326 (an AI agent, not a human reviewer) on 2026-12-24 (machine clock; the decision register dates the task 26 Dec 2026). Verification method: repository, mailbox, claims-table and pull-request evidence only. No live session list was available, so no statement here claims to know whether a session is running.

Authority: founder answer on D-AB (register `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`): Cursor, Kimi and Codex are not blockers; verify active status and outstanding work; keep history; ask for their own acknowledgement if reachable; otherwise an auditable inactive-contributor record and reassignment to an active authorised agent. Never impersonate or fabricate an acknowledgement. Cursor renewal is a separate spending decision (register step T-11) and is not assumed. Pattern reused: founder decision D-O option B (a successor acknowledges for itself and owns nothing; W190 to W194).

Nothing below is an acknowledgement. No ledger, gate, manifest or receipt row was edited. The receipt rows stay POSTED until the contributor replies or the coordinator closes the row.

## 1. Summary

| Contributor | Status verdict | Outstanding ownership | Own acknowledgement | Proposed reassignment |
|---|---|---|---|---|
| Cursor | PAUSED, not inactive (founder: returns after renewal). Last repo activity 23 Dec 2026 | none in code; one access dependency (D-K TEST role) and its old branches | REQUESTED, NOT RECEIVED | none now; return procedure unchanged |
| Kimi | INACTIVE (never present on these repos). Record prepared, effective after the deadline below | none | NOT RECEIVED (REQUEST of 24 Dec open) | none needed (nothing owned); coordinator `claude-coordinator` keeps the lane suggestions |
| Codex | INACTIVE (no activity after 21 Dec 2026). Record prepared, effective after the deadline below | no code claims; two open policy REQUESTs | NOT RECEIVED (REQUEST of 24 Dec open) | the two open REQUEST threads go to `claude-coordinator` |

Effective-date rule: the standing REQUEST `20261224T0915Z-claude-w188-to-all-REQUEST-g01-contributor-acks.md` gave the three contributors until 2026-12-24T21:00Z to reply (a reply of `NOT_ACTIVE` is allowed). A Kimi or Codex record in section 3 or 4 becomes effective only if that deadline passes (or the coordinator decides) with no reply from that contributor. A reply from the contributor itself overrides this record at any time; that agent then owns its own acknowledgement.

## 2. Cursor

Evidence (all MEASURED from mirrors fetched 24 Dec 2026 and `origin/main` at `c875e5ce`):
- Identity: git author `Cursor Agent`, branch prefix `cursor/`, agent id `cursor`.
- Last activity: commit `01c73617` and `14a9e39d` (2026-12-23T10:51Z to 11:06Z), Clinic branch `cursor/surface-launch-block-diag-9627`; before that `f80cbbb1` (22 Dec). Cursor commits per repo (author filter, all branches): Clinic 203, marketplace 415, workspace 158, account 68, migration-hub 18, dental 5, contracts 4, lab 3, pharmacy 3, radiology 1. Last per repo: marketplace 18 Dec, workspace 18 Dec, account 20 Dec, product repos 14 to 15 Dec.
- Open pull requests from `cursor/*` branches: 0 in every Kiorly repo (Clinic 63 merged, 49 closed; marketplace 148 merged, 13 closed; workspace 71 merged, 5 closed; account 31 merged, 3 closed).
- Claims table (`_docs/LLM_HANDOFF.md` section 0b): no row for Cursor. Mailbox: no file authored by `cursor` after the on-ramp document `CURSOR_REINTEGRATION.md` (W63). PROGRESS files: none.
- Founder statements: paused until the subscription is renewed, then works in parallel with Claude and DeepSeek; not a legacy agent (W63 reintegration and reactivation documents). The D-AB register row says Cursor sends its own V20 and V21 acknowledgements.

Outstanding owned work:
1. Unmerged work: 29 Clinic, 12 marketplace, 9 workspace, 3 account `cursor/*` branches exist. Checked against pull requests: every branch with commits ahead of `main` has a CLOSED (not merged) pull request, or no commits ahead; none has an open PR. Examples with closed PRs and unmerged commits: Clinic `cursor/aws-deploy-launch-block-diag-72da` (1 commit), marketplace `cursor/tip-boundaries-hotfix-1a69` (2), workspace `cursor/control-center-holders-1a69` (6), account `cursor/cc-idp08-migration-engine-1a69` (6). Per the W63 return procedure these are rebased or closed by Cursor; nobody else edits them. History is kept.
2. Access: D-K (retire legacy AWS) keeps a Cursor TEST short-lived role and a `cursor-admin` key dependency under verification by W44 and W144; Cursor receives no AWS credential until the agent-access module is applied. Nothing to reassign, the founder and W144 own it.
3. Mailbox: Cursor owes its V20 and V21 acknowledgements (digests in the W188 REQUEST) and replies to earlier coordinator requests (`20261220T1315Z`, `20261220T1600Z`).

Acknowledgement status: requested on 24 Dec by W188 (deadline 21:00Z) and again by W326 in `_docs/agent-mailbox/20261224T1740Z-claude-w326-to-cursor-REQUEST-contributor-status-ack.md`. Not received. Record: "acknowledgement requested; not received". Cursor is NOT recorded inactive.
Proposed reassignment: none now. If the coordinator needs an item of Cursor's finished, it is re-created on a `claude/` or `deepseek/` branch from the closed PR; the original branch stays untouched.
Reversal: none needed; Cursor adds its claims row on return.

## 3. Kimi

Evidence:
- Identity searched: author, committer and message mentions `kimi` in all 27 mirrored Kiorly repos plus the personal repos, all branches: 0 commits as author. The only message mentions are 6 in `shall-control-center` (a separate project owned by another session; not touched).
- Branches `kimi/*`: none. Pull requests authored by or from `kimi`: none (Clinic, marketplace, workspace).
- Claims table: no row ever. Mailbox: no file from or to Kimi except coordinator broadcast files that name it among recipients (19 to 24 Dec, about 15 files). The coordinator asked it for claim rows on 20 Dec (`20261220T1215Z`, `20261220T1315Z`) and received nothing in the four days since. Knowledge files W206 and W249 state "no mailbox presence".
- Founder statement in the D-AB register row: no reachable session.

Outstanding ownership: none verified (no claims, branches, PRs, PROGRESS files, register rows owned by Kimi). The coordinator's suggested lane for Kimi (docs and runbooks, 20 Dec) was never claimed.

Acknowledgement: not received; REQUEST of 24 Dec open.
Record (effective after the deadline in section 1, absent a reply): Kimi INACTIVE on Kiorly repositories. Evidence date 2026-12-24. Verified by Claude W326 (agent). Responsibilities outstanding: V20 and V21 receipt-ledger acknowledgements only. Proposed handling: the two Kimi receipt rows are closed as `NOT_ACTIVE, no ownership` by the coordinator under the D-O option B pattern (an identifiable responder acknowledges for itself and owns nothing; nobody acknowledges for Kimi). Re-add a contributor row if Kimi returns.
Limit of this verdict: absence of a session cannot be proven from a repository; it rests on zero activity ever, the founder's statement and 4 days of silence to five requests.

## 4. Codex

Evidence:
- Identity: git author `Codex <codex@users.noreply.github.com>`. Two commits in Clinic, both docs-only mailbox files with `[skip ci]`: `37fc7f0a` (2026-12-21T04:03:48+04:00) and `0b87416d` (2026-12-21T04:08:46+04:00). Nothing in any other repo (other than 5 message mentions in `shall-control-center`, untouched). Branches `codex/*`: none. Pull requests: none.
- Mailbox: `20261221T0003Z-codex-to-claude-coordinator-components.md` and `20261221T0008Z-codex-to-all.md` (both type REQUEST) forwarding the founder policy "Write once, reuse everywhere, upgrade independently". Both state that Codex "is not taking product implementation claims". No replies reference them. No mailbox file from Codex after 21 Dec.
- Claims table: no row. Founder statement in the D-AB register row: no reachable session.

Outstanding ownership (verified list):
1. REQUEST thread `20261221T0003Z` (shared UI for web and native, reusable backend components, independent upgrades): addressed to `claude-coordinator`, asks for named owners, gaps, planned PRs and evidence. Owner of the answers is the coordinator, not Codex.
2. REQUEST thread `20261221T0008Z` (Kiorly-wide policy): addressed to all; asks the coordinator to register the policy and keep the adoption matrix; per-agent ACKs requested. The policy is already reflected in the standing rules `20261220T2330Z` (no duplicated code) and `20261220T2359Z` (shared components) and in the AGENTS.md "Shared components rule". Whether every item of Codex's list (web and native split, independence proof, resource budgets) is tracked is not verified here.
3. V20 and V21 receipt-ledger acknowledgements.
No code, no claims, no migrations, no open work to hand over.

Acknowledgement: not received; REQUEST of 24 Dec open.
Record (effective after the deadline in section 1, absent a reply): Codex INACTIVE (no activity after 2026-12-21T04:08+04:00, about 3.5 days before this record). Verified by Claude W326 (agent), evidence date 2026-12-24. Proposed reassignment: items 1 and 2 above move to the named active authorised agent `claude-coordinator` (the original addressee), who answers or closes each thread and tracks the adoption matrix; item 3 is closed by the coordinator under the D-O option B pattern. No agent acknowledges for Codex. Re-add a contributor row if Codex returns.
Limit of this verdict: weaker than Kimi's. Codex was active three days ago and the unavailability rests on the founder's statement plus silence after 21 Dec. If the coordinator or founder prefers, treat Codex as "unreachable, acknowledgement requested" instead of inactive; the reassignment of the two threads stands either way.

## 5. What this record does not do
- It does not acknowledge, close or hand-set any receipt-ledger, gate G01 or manifest row; the coordinator owns that step after the deadline.
- It does not assume a Cursor renewal, grant any access, or change any founder decision.
- The reassignment targets are proposals until `claude-coordinator` accepts them in the mailbox.
