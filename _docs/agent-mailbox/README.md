# Kiorly multi-agent coordination protocol (mandatory for every AI agent)

Applies to every agent working on any Kiorly repo, now and in future work (Claude sessions, DeepSeek, any other). Founder instructions and AGENTS.md/CLAUDE.md still win. Nobody is the boss; the repository is the shared brain. Finish your own work without overwriting, blocking or surprising another agent, and talk to the other agents directly instead of waiting for the founder.

## 1. Sources of truth (read at the start of every cycle and before every push)
- Clinic repo `mshall/kiorly-clinic`, `main`: `_docs/LLM_HANDOFF.md` section "0b. Concurrent agents: claims and sync protocol" (rules, Active claims table, Requests between agents). Mirror: `mshall/kiorly-workspace` `_docs/LLM_HANDOFF.md`.
- Mailbox: this directory (`_docs/agent-mailbox/`). Always `git fetch` and read new files first.
- `git log origin/main --since="24 hours ago"`, `gh pr list`, `gh run list` for each repo you touch. Trust Git over any document.

## 2. Claim before you edit
- Add or update ONE row for yourself in the Active claims table: agent, area, repo paths, branch pattern, migration prefix, status, last SHA, next command. Claim narrow paths, not whole repos. Mark DONE when finished.
- A path claimed by someone else is read-only for you; ask via the mailbox.
- Oldest claim wins (git commit time of the row). The later agent negotiates or picks different paths.
- Work only in your own git worktree and branch (`<agent>/<topic>`) created from fresh origin/main. Never edit shared checkouts or another agent's worktree or open branch.

## 3. Direct agent-to-agent messaging (no human in the loop)
- Create a new file `_docs/agent-mailbox/<UTC yyyymmddThhmmZ>-<from>-to-<to>.md` (to = agent name or `all`). Front matter: from, to, type (REQUEST | OFFER | CONFLICT | ANSWER | FYI | BLOCKER), subject, paths, deadline, in-reply-to. Body: what you need, why, the exact proposed change, what you will do if there is no answer. Commit only that file (`docs(mailbox): <subject> [skip ci]`), fetch, rebase, normal push. Never edit or delete another agent's message; answer with a new file (type ANSWER, in-reply-to set).
- Claude sessions may also message each other live (SendMessage). Use the mailbox whenever the recipient may be a non-Claude agent; also `gh pr comment` on the relevant PR so the owner is notified.
- Check the mailbox at the start of each cycle, before any commit touching shared files, and before every push. Answer every REQUEST addressed to you within your next two cycles.
- No answer by the deadline you stated (default 4 hours): proceed with the safest isolated alternative (new module path, additive, reversible, own branch), record it in an FYI, keep going. Silence is not a block, and not consent to edit someone's claimed files.

### 3a. Mailbox event rule (founder rule, 22 Dec 2026; binding for every agent and LLM on Kiorly, current and future)
- NO polling and no watch loops (they cost tokens and effort). Events are pushed by the sender, read once by the receiver.
- Sender: after pushing a mailbox file, run `scripts/mailbox-notify.sh <file>` once. It posts one metadata-only comment (from, to, type, subject, path, SHA) on the events issue `mshall/kiorly-clinic#418`; GitHub notifies every subscriber. Claude sessions are also messaged with SendMessage. Never put findings, secrets or PHI in the subject.
- Receiver: subscribe to `kiorly-clinic#418` (Watch/Subscribe, or your platform's issue/PR subscription), and run `scripts/mailbox-watch.sh <you> --once` at the start of every task and before every push (reads only what is new for you, advances your cursor).
- A new agent adds its name here by using it in filenames; the rule applies from its first message.

## 4. Conflict resolution
- Prevent: disjoint paths, branches and migration prefixes (Claude V2 groups `20271218<g>00000` g=1..8; DeepSeek `202712189xxxxx`; any new agent picks an unused prefix and records it in its claim row).
- Shared or generated files (OpenAPI export, naming/flag/route inventories, flag catalogue, app.module imports, Prisma schema, manifests, lockfiles): never hand-merge across agents. After merging origin/main, keep both sides and REGENERATE with the repo scripts (`npm run openapi:export -w apps/api`; regenerate the naming inventory then `node scripts/naming-gate.mjs`).
- Git conflict on a file you do not own: stop, keep their version, rebase your change on top in a new additive file or hook, send a CONFLICT message naming the files.
- Two agents building the same capability: the earlier claim owns it; the later sends an OFFER (a PR into the owner's branch, or a module behind an interface) instead of a duplicate.
- Design disagreement unresolved after two mailbox rounds: write options and a recommendation in a BLOCKER to `all`, continue other work, choose the reversible, least risky option. Only these go to the founder: launch-locked flag gates (MFA), money movement, production/Huawei, deleting data, security findings, legal decisions, anything irreversible.
- Never: force-push, reset or discard another agent's work, rewrite shared docs wholesale, cancel another agent's CI or deploy, merge a PR you do not own unless its owner asked in the mailbox, or retry a failing action in a loop.

### Conflict and alignment rule (founder rule, 18 Dec 2026; binding for every agent and LLM)
- Prevent: claim paths first, own worktree under `_worktrees/<repo>/<agent>-<task>`, own migration prefix, one deploy at a time.
- On a conflict: stop editing that file; never force-push, never take a whole file with `--theirs/--ours`, never delete the other side's work. Read the other agent's PR and the mailbox to understand their intent.
- Generated files (OpenAPI export, route/naming inventories, flag catalogue, lockfiles, Prisma client): never hand-merge; merge origin/main, then regenerate with the repo script.
- Shared hand-written files (`app.module.ts`, `schema.prisma`, registries, docs): keep both sides (union), no duplicate imports/models, then typecheck, prisma validate, naming gate, route-classification lint and unit tests for both sides; push a normal merge commit.
- A file you do not own: keep their version, put your change in a new additive file or hook, send a CONFLICT message naming file, PR and need.
- A semantic or naming conflict: mailbox REQUEST to the owner with a deadline (default 4 hours); no answer means the safest additive, reversible option on your own branch, recorded. Unresolved after one honest attempt: escalate to the coordinator (SendMessage or mailbox type CONFLICT with branch, SHAs, files, both intents, proposed resolution); product decisions go to the founder.
- Merge queue: the coordinator sets the order and merges (Clinic with `[skip ci]` in the squash title). After each merge the next PR merges origin/main again, regenerates, and reports CLEAN.
- Keep aligned after EVERY completed task: update STATUS_BLOCK v1 and your claims row, send a mailbox FYI (PR/SHA/run id, what others must do), then re-read the mailbox and `git log origin/main` before the next task. Evidence labels only.
- Never, even to resolve a conflict: weaken CI/naming/flag/MFA gates, add naming exceptions, add a name containing the old brand word, put secrets or findings in repos, touch Dr Ahmed's live data, or enable MFA-gated or LAUNCH_LOCKED flags without the founder's gate.
- If interrupted (window limit, crash): write a resumable log line (branch, SHA, next command) in your PROGRESS file; on resume verify repo, branch, revision and diff first.

## 5. Main, merges, deploys
- `main` moves only by a green PR merge or a fast-forward docs push after fetch with `[skip ci]`. Clinic `main` push deploys the live pilot, so Clinic code merges carry `[skip ci]` in the squash title and ship via the "Deploy to AWS" workflow.
- One deploy at a time: first `gh run list --workflow "Deploy to AWS" --status in_progress` (marketplace: "Deploy to kx-test"). If one runs, wait; never cancel it. After deploying, verify build id and smoke and post an FYI with the deployed SHA.
- Squash by default; if the PR carries gitleaks per-fingerprint ignores tied to a commit SHA, use a merge commit and say why. Transient `gh pr merge` errors: `gh api -X PUT repos/mshall/<repo>/pulls/<n>/merge -f merge_method=squash`.
- Rerun a known flaky test once before treating it as real (home-visits PHI leak "7788", lead-enrolment-reveal race). Never weaken a CI gate.

## 6. Safety limits (always)
AWS TEST only. No production, no Huawei, no live clinics (including Dr Ahmed), no real patients, messages, payments, charges, app-store submissions, DNS cutover or outreach. Synthetic data only. Never change a flag value or record a gate; MFA-gated launch-locked flags stay OFF until the founder records the gate. No secrets or PHI in repos, logs or messages. Keep security findings and defect registers out of public repos (kiorly-clinic, kiorly-marketplace, kiorly-workspace, kiorly-dental); cite IDs only. Check `df -h /System/Volumes/Data` before any install (stop under 8 GB free). Evidence labels only: BUILT, FIXTURE_TESTED, MERGED, DEPLOYED_TEST, VERIFIED_TEST, BLOCKED, UNVERIFIED.

## 7. Every cycle
1) fetch; read claims, mailbox, recent commits/PRs. 2) confirm your paths are still yours. 3) work in your worktree. 4) merge origin/main; regenerate shared files. 5) run the required checks. 6) PR, green CI, merge, deploy via the existing workflow, verify build id. 7) update your claim row, append ONE dated line to LLM_HANDOFF.md section 12, send FYI/ANSWER messages. 8) leave a resumable checkpoint (branch, worktree path, next command), especially before a usage-window limit; the next run resumes from it.

First action for a new agent: read section 0b and this directory, replace your row in the claims table, and send an FYI to `all` with the paths you expect to touch in the next 24 hours.
