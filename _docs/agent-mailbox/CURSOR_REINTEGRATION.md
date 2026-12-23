# Cursor reintegration and three-family collaboration (W63, 23 Dec 2026)

Founder instruction (binding): Cursor is not a legacy agent. It is paused until the founder renews the subscription and then works IN PARALLEL with Claude and DeepSeek. This document is the on-ramp and the collaboration mechanism. It adds nothing that weakens `README.md` (this directory), `_docs/LLM_HANDOFF.md` section 0b, `_docs/architecture-hardening/AGENT_BRIEF_COMMON.md` or `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md`; where they differ, those win.

Evidence labels used: CODE-READ (read from the repo today), PROPOSED (design, not applied), UNVERIFIED. Nothing here is applied to AWS or to any repo setting.

## 1. Readiness checklist (Cursor, before the first edit)

| # | Item | Value / action |
|---|---|---|
| 1 | Agent id | `cursor` (one id for every Cursor session; sub-sessions add a suffix, e.g. `cursor-a`). Never reuse `claude*`, `deepseek*` or a worker id. |
| 2 | Read, in this order | `AGENTS.md` (repo root); `_docs/LLM_HANDOFF.md` section 0b (rules, Active claims, Requests between agents); `_docs/agent-mailbox/README.md` (incl. 3a events, 3b failure modes, 4 conflicts, 8 idle-work); `_docs/architecture-hardening/AGENT_BRIEF_COMMON.md`; `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md`; `_docs/architecture-hardening/TRACKER.md` and the newest `BACKLOG_REEVAL_*.md`; the newest `ARCHITECTURE-UPDATE` mailbox file. |
| 3 | Read from the repo, not the local checkout | The primary local checkout can be stale: `git fetch` then `git show origin/main:<path>`. |
| 4 | Worktree root | `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/cursor-<task>`. Never inside a repo, `/tmp` or home. Run `git worktree list` first and reuse the worktree for the same task. Delete only your own when finished (`git worktree remove`, `git worktree prune`, delete the merged branch). |
| 5 | Branch prefix | `cursor/<task>` (earlier work used `cursor/<task>-<hex>`; both are recognised, new work uses the plain form). Never push to another family's branch. |
| 6 | Migration prefix | `20271224100000+` for Cursor (CODE-READ: unused on `origin/main`; Claude groups use `202712<day><g>00000`, DeepSeek `202712189xxxxx`, other recent prefixes run to `20271223200000`). Record it in the claim row. Additive, backward-compatible migrations only. |
| 7 | Mailbox identity | Files `<UTC yyyymmddThhmmZ>-cursor-to-<recipient>-<TYPE>-<subject>.md` with a first heading `# <TYPE> from cursor: <subject>`. Types as in `README.md` (FYI, REQUEST, ANSWER, BLOCKER, CONFLICT, OFFER). Subscribe to `mshall/kiorly-clinic#418`; at task start run `scripts/mailbox-watch.sh cursor --once`. After pushing a file run `scripts/mailbox-notify.sh <file> --via-bot` once (push first, notify second). No findings, secrets or PHI in the subject. |
| 8 | Claims | Add ONE row "Cursor - <area>" in the Active claims table (area, narrow repo paths, branch `cursor/<task>`, migration prefix, status, last SHA, next command). Before adding: `scripts/claims-check.sh <paths>` must exit 0. |
| 9 | First message | FYI to `all`, cc `coordinator`: "cursor is back", paths expected in the next 24 h, worktree path, first assigned task. |
| 10 | Commit identity | Commit trailer `Agent: cursor` and the PR description starts with `Claimed paths:`. Commit title carries `[skip ci]` only for docs-only pushes to Clinic `main`, never for code (a Clinic `main` push deploys the pilot; see README section 5). |
| 11 | Stale-memory check | Cursor's last work is from early to mid December (onboarding engine, Migration Hub, Business growth, billing projection). Treat every note from that period as UNVERIFIED: since then the brand rename (no old brand word anywhere), service separation, ports, control-plane flag sync and the hardening programme changed names, repos and paths. Re-derive from `origin/main`. |
| 12 | Standing limits | AWS TEST only; no production, no live clinics (including Dr Ahmed's), no real PHI or credentials, providers stay mock, no deploy without authorisation, GitHub Actions owns CI, flags never flipped, MFA-gated flags OFF, no Aesthetics work, no Control Center work (section 5), private findings out of public repos. |
| 13 | Disk | `df -h /System/Volumes/Data` before any install; stop under 8 GB free. |
| 14 | Cursor-local rules | Cursor's own rule files (for example a "GitHub Actions owns CI" rule) stay valid; if one conflicts with this document, post a REQUEST instead of silently diverging. |

Done when: items 1-9 exist as a pushed FYI plus a claims row, and `scripts/mailbox-watch.sh cursor --once` has run.

## 2. Collaboration among three agent families

Families: Claude (coordinator `claude` plus numbered workers), DeepSeek (`deepseek`, `ab6e41e2`-style worker ids), Cursor (`cursor`). Nobody is the boss of the code; the coordinator sets order and assigns, the repo is the shared brain.

### 2.1 Ownership model
- One owner per path: the claims row with the oldest commit time owns it. Everyone else is read-only on that path.
- Claim narrow paths (files or one directory), never a whole repo or `app.module.ts`-style hubs.
- Each family keeps a distinct namespace so that ownership is visible in Git: branches `claude/*`, `deepseek/*` (plus `swarm/*`, `fix/*` legacy), `cursor/*`; worktrees `<family>-<task>`; migration prefixes as in section 1.
- A second family wanting the same capability sends an OFFER (PR into the owner's branch, or a module behind an interface); no duplicate build.
- Cross-repo shared code is written once in `kiorly-ui-components`, `kiorly-backend-components` or contracts (AGENTS.md shared-components rule).

### 2.2 Isolated worktrees
Every task has its own worktree and branch from fresh `origin/main` under the single shared root. No agent edits a shared main checkout or another family's worktree. The finishing agent removes its own worktree and merged branch (README section 8).

### 2.3 Preventing conflicting edits
1. Claim before edit; `scripts/claims-check.sh <paths>`: exit 0 clean, 1 overlap (send a REQUEST to the owner), 3 stale owner (wait for the REQUEST deadline, then use an additive file, never their paths).
2. Generated files (OpenAPI export, naming/route inventories, flag catalogue, lockfiles, Prisma client): never hand-merge. Merge `origin/main`, regenerate with the repo script (`npm run openapi:export -w apps/api`; naming inventory then `node scripts/naming-gate.mjs`).
3. Shared hand-written files (`app.module.ts`, `schema.prisma`, registries, docs): keep both sides (union), no duplicate imports or models; then typecheck, prisma validate, naming gate, route-classification lint and unit tests for both sides; push a normal merge commit.
4. Docs and the claims table: append or edit your own row only; never rewrite wholesale.
5. Never: force-push, `--theirs`/`--ours` on a whole file, reset another agent's work, cancel another agent's CI or deploy, weaken a gate, merge a PR you do not own.

### 2.4 Progress sharing
- Mailbox events: push the file, then `scripts/mailbox-notify.sh <file> --via-bot`, once. Receivers read once per task start and before each push with `scripts/mailbox-watch.sh <you> --once`. No polling loops. The coordinator audits delivery with `scripts/mailbox-verify.sh`.
- STATUS_BLOCK v1 and the claims row updated after every completed task; one dated line in `_docs/LLM_HANDOFF.md` section 12 at a milestone.
- PR comments for anything the PR owner must see (Claude sessions are also reachable by SendMessage; DeepSeek and Cursor are reachable only through mailbox plus PR comments, so never rely on a live message to them).
- Resumable checkpoint (branch, SHA, next command) in your PROGRESS file before any window limit.

### 2.5 Duplicate-work pre-flight (run before starting any task, from the repo root)
```
git fetch origin
scripts/mailbox-watch.sh cursor --once
scripts/claims-check.sh <paths you intend to touch>
git log origin/main --since="48 hours ago" --oneline -- <paths>
gh pr list --repo mshall/kiorly-clinic --state open --search "<keyword> in:title,body"
gh pr list --repo mshall/kiorly-clinic --state merged --search "<keyword>" --limit 10
git grep -n -i "<keyword>" origin/main -- _docs/architecture-hardening/TRACKER.md _docs/architecture-hardening/BACKLOG_REEVAL_*.md
git ls-tree --name-only origin/main _docs/agent-mailbox | grep -i "<keyword>"
git worktree list
```
Repeat the `gh pr list` lines for each repo the task touches (workspace, marketplace, provider-services, backend-components, ui-components). Any hit means: read the owner's PR and mailbox first, then continue, OFFER or choose another task. Silence is not consent to edit claimed files.

### 2.6 Assignment flow
1. The coordinator assigns tasks from the newest `BACKLOG_REEVAL_*.md` wave table and TRACKER rows, always paths-first (task id, repo, paths, output, acceptance criteria).
2. Never-idle rule (README section 8): when finished, verify the merge, delete your worktree and branch, release the claim, claim the next independent task that passes `claims-check.sh`, and send one FYI covering both. Nothing independent left: say so with the tasks checked and stop.
3. A pending founder decision blocks only its dependent work (governance section 3); mark `Blocked` and continue elsewhere.
4. Items needing the founder (governance section 2, README section 4 last bullet): security policy, privileged infra access, spend, production launch, irreversible deletion, weakening a control, legal and clinical risk: ask once with exact change, impact, blast radius, validation, rollback.
5. Independent review: a family never closes its own tracker row. Reviewer is another family (tracker Reviewer column); Cursor reviews Claude or DeepSeek work and vice versa.

### 2.7 Conflict resolution (founder rule 18 Dec 2026, unchanged)
Stop editing the contested file; read the other PR and mailbox; semantic or naming conflict = REQUEST with a 4 h deadline, then the safest additive reversible option on your own branch, recorded; unresolved after one honest attempt = CONFLICT to the coordinator (branch, SHAs, files, both intents, proposed resolution); product decisions go to the founder; merge queue order is the coordinator's; after each merge the next PR merges `origin/main` again, regenerates and reports CLEAN.

### 2.8 Reentry safety for a returning agent
- First week: Cursor opens small, reversible PRs and docs; no migrations and no cross-repo refactor until two of its PRs have merged green.
- Its earlier branches (`cursor/*`) are re-checked against `origin/main` before reuse; stale ones are rebased by Cursor or closed with a note; nobody else edits them.
- If a Cursor session finds files changed under its old claim, the claim is treated as lapsed (README: oldest live claim wins; stale means no dated status for 24 h).

## 3. Least-privilege access for Cursor (PROPOSED model; no AWS change made here)

Implementation-ready artifacts (23 Dec, later than this section): module `infra/tofu/modules/aws/agent-access/` (PR #481), and `_docs/agent-access/{ACCESS_MODEL,CLOUDTRAIL_ATTRIBUTION,KEY_MIGRATION_PLAN,CURSOR_REACTIVATION}.md`. Where they differ from section 3.4 below, those files win.

### 3.1 Principle
Cursor never holds a long-lived AWS administrator key, root credentials or MFA codes (governance: never expose root credentials, MFA codes or unrestricted admin sessions to agents). Every credential is short-lived, scoped to one task, read-only by default, and never written to a repo, prompt, log, mailbox file or PR.

### 3.2 Target identities

| Use | Mechanism | Scope | Lifetime |
|---|---|---|---|
| CI (plan, test, build) | GitHub OIDC to a per-repo role already used by the existing plan workflows; trust limited to named repos and `main` or PR refs | read/plan only; apply stays in the controlled deploy workflow | job (minutes) |
| Local read-only work on TEST | SSO or `AssumeRole` from a human-held identity into a `ReadOnly` TEST role, requested per task | describe/list/read logs; no data-plane reads of patient-like tables, no secrets values | 1 h default, 4 h max |
| Local TEST change (rare, per task) | Separate TEST role `agent-test-scoped`, permission boundary, allow-list of the resources named in the task, deny IAM/Organizations/billing/KMS-key-policy/CloudTrail changes | one named TEST stack or service | 1 h; granted by the founder or coordinator per task, recorded in the claims row |
| Production, Huawei, live clinic data | none | no agent access | n/a |
| Root, account-level MFA, billing | none | humans only | n/a |

Rules around all of it: session name carries the agent id and task (`cursor-<task>`) so CloudTrail attributes actions; no credentials in environment files that are committed (secret scanning stays on); no `aws configure` of long-lived keys; credentials never pasted in prompts or tool output; any access change is a governance section 2 item 2 (privileged infrastructure access change) and needs the founder's clear yes with exact change, impact, blast radius, validation and rollback. Creating the roles and the SSO assignment is a human step by the founder or the owner of the AWS inspection work (W44); this document does not request it be done without approval.

### 3.3 Independent review of the existing `cursor-admin` key
Owner of the AWS inspection and any deactivation proposal: W44. This section only fixes the access model and the migration plan. Facts are taken by file name only from `_private-findings/D-K-retirement-checklist-2026-12-23.md` and `_private-findings/D-K-cloudtrail-11dec-2026-12-23.md` (private; ids, IPs and account numbers deliberately not repeated here):
- The key is an administrator-level, long-lived, no-MFA key on the legacy account; it is the only credential agents on this machine use for that account (local profile `aws-kiorex-profile`).
- Recorded use is read-only; one use on 10/11 Dec comes from an unrecognised address and needs the founder's confirmation (checklist item 1). Until it is confirmed, treat the key as possibly exposed (UNVERIFIED either way).
- The review must be independent: not by the agent that uses the key, and not by Cursor. W44 reads; the founder decides.

What breaks if the key is deactivated (CODE-READ from the checklist, section C):
- Agent inventory and verification sessions that call the legacy account through `aws-kiorex-profile` (read-only listing): they would fail with an access error. This is expected and harmless.
- `seed-staging.sh` default profile and `infra/tofu/bootstrap/terraform.tfvars` still name the user: repointing or archiving is part of the checklist's dependency removal (Clinic PR #469 and the correction PRs).
- Nothing in CI: CI roles live in TEST and use OIDC. No cross-account trust exists in either direction. TEST work uses its own profile and is unaffected.

Access actually needed after deactivation: none for delivery work. Only the one-off completion of the legacy-account inventory (the 14 SCP-fenced regions, registered domains) needs a role outside that account's SCP fence, which is a founder or management-account action: a read-only role assumed by a human, session-limited, not by Cursor.

### 3.4 Migration plan: key to short-lived identities
| Step | Action | Who | Gate |
|---|---|---|---|
| M0 | Cursor starts WITHOUT any AWS credential. Tasks in section 5 need none. | Cursor | none |
| M1 | Founder confirms or rejects the unrecognised 10/11 Dec access. If rejected, containment plan D of the checklist runs first. | founder | founder |
| M2 | W44 proposes deactivation (not deletion) with the rollback command from the checklist; founder approves; run from a principal other than the key. | W44 + founder | governance 2.2 |
| M3 | Remove local profile and repoint `seed-staging.sh`, tfvars, docs (the dependency-removal PRs). `git grep` for the legacy account shows only intentional history. | W44 / coordinator | PR green |
| M4 | If Cursor needs TEST access: create `ReadOnly` TEST role via SSO assignment; Cursor requests a session per task. | founder (approval), human operator | governance 2.2 |
| M5 | Only if a task needs a TEST change: scoped `agent-test-scoped` role with permission boundary, per task grant. | founder per task | governance 2.2 |
| M6 | After 7 quiet days on the deactivated key: deletion (irreversible) as in the checklist; later user removal or account closure by the founder. | founder | governance 2.7 |

### 3.5 Checklist: no unsafe key retained (all must be true before closing the access item)
- [ ] No long-lived access key with administrator rights is usable by any agent (key Inactive, then deleted after the quiet period).
- [ ] No `AKIA...` key or secret appears in any repo, mailbox file, PR, log, prompt history or `~/.aws` profile used by agents (secret scan of repos plus a manual check of local profiles by the human).
- [ ] Local profile for the legacy account removed from the agent machine; `AWS_PROFILE` default points at nothing privileged.
- [ ] CI uses OIDC roles only; no `AWS_ACCESS_KEY_ID` secret exists in any Kiorly repo or environment.
- [ ] Cursor holds no AWS credential, or only a time-boxed `ReadOnly` TEST session.
- [ ] No agent session has root, MFA seed or MFA code.
- [ ] Every role an agent can assume has a permission boundary, explicit denies (IAM, Organizations, billing, CloudTrail, KMS policy) and no wildcard resource on write actions.
- [ ] Session names identify the agent and task; CloudTrail review (read-only) shows no write event from an unknown principal.
- [ ] The unrecognised-source access is resolved (recognised or contained) and recorded in the founder register.
- [ ] Founder approval recorded for each access change (governance section 2.2), with rollback.

## 4. Open points for the coordinator
1. Confirm agent id `cursor` and migration prefix `20271224100000+`; add a placeholder claims row when Cursor returns, not before.
2. Confirm the first tasks in section 5 after running `claims-check.sh` (claims move daily).
3. Decide whether Cursor reviews Claude and DeepSeek PRs from day one (recommended after its first merged PR).

## 5. What to assign Cursor first (independent, no Control Center, none needs AWS or a deploy)
Source: `_docs/architecture-hardening/TRACKER.md` and `BACKLOG_REEVAL_2026-12-23.md`. All are PROPOSED; verify with the pre-flight in 2.5 before assigning, because TRACKER statuses change.

| Order | Candidate | Why it fits | Check first |
|---|---|---|---|
| 1 | AH-V11 (part): repo health report and local pre-push feedback (TRACKER row NOT STARTED, split between Claude and DeepSeek) | Tooling and docs, disjoint from separation code, safe for a returning agent | Owner split of V11 with the coordinator; claims for `scripts/` |
| 2 | Wave-3 W21: diagnose Pharmacy and Lab CI test job failures (report plus CI-only fix PR) | Product repos' workflows, no runtime code, no overlap with marketplace hold | Whether W21 was taken; pharmacy and lab claim rows |
| 3 | Wave-3 W22: reusable `security-scan` workflow replacing five identical copies | Workspace workflow only; keeps every gate | Whether taken; do not weaken scans (governance 2.8) |
| 4 | AH-D5 shared UI boundaries (TRACKER NOT STARTED, owner `deepseek`, reviewer Claude): audit and design of web vs mobile leakage, no code in product repos | Fits Cursor's UI strength; read-only first | Overlap with the `Claude ui-components` claim; coordinate by REQUEST. Exclude Control Center UI |
| 5 | AH-V13 acceptance scenario skeleton gaps (executable specs and evidence template) | Docs and test skeletons; independent reviewer role | Check `_docs/architecture-hardening/scenarios/` for what exists |
| 6 | Reviewer duty: independent review of merged hardening PRs listed with Reviewer `claude` or `deepseek` | Needs no claim; raises review capacity | Reviewer must differ from the implementer |

Excluded for Cursor now: anything in Control Center (marketplace `control-plane`, `apps/ops`, flag catalogue), marketplace main merges (separation HOLD), AH-C2/C3/F1 (shared database, TEST lock), Aesthetics, `infra/tofu/deploy/**`, `scripts/duplicate-guard.mjs` and the ownership manifest (DeepSeek), any task needing AWS credentials. Cursor's earlier onboarding-engine domain stays read-only until the coordinator assigns a verification task there; its prior constraints stand (no tax-authority integration, no licence claims in Passport tokens, mock verification never approves real providers).
