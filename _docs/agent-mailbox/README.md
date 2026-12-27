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
- Sender: after pushing a mailbox file, run `scripts/mailbox-send.sh <file>` once (guarded wrapper, section 3c; it calls `scripts/mailbox-notify.sh <file>`). It posts one metadata-only comment (from, to, type, subject, path, SHA) on the events issue `mshall/kiorly-clinic#795`; GitHub notifies every subscriber. Claude sessions are also messaged with SendMessage. Never put findings, secrets or PHI in the subject.
- Events issue note (27 Dec 2026): `kiorly-clinic#418` reached GitHub's 2500-comment cap and is read-only history; new events go to `kiorly-clinic#795` (the scripts default to it; `scripts/mailbox-notify.sh <file> 418` and `scripts/mailbox-verify.sh --issue 418` still address the old issue).
- Receiver: the events issue is a convenience, not the source of truth: `mailbox-watch.sh` finds new files from the `origin/main` tree (section 3c) even when no event exists. Subscribe to `kiorly-clinic#795` (Watch/Subscribe, or your platform's issue/PR subscription), and run `scripts/mailbox-watch.sh <you> --once` at the start of every task and before every push (reads only what is new for you, advances your cursor).
- A new agent adds its name here by using it in filenames; the rule applies from its first message.

Coordinator ticks (W468, 26 Dec 2026, MEASURED cause of missed DeepSeek and Kimi asks: stale cursor, name mismatch, unanswered idle FYIs): run `scripts/mailbox-watch.sh claude-coordinator --alias claude --alias coordinator --once` (or env `MAILBOX_ALIASES=claude,coordinator`) at EVERY tick, not only at task start. One cursor and one run cover all names; `to-claude-<anything>` matches unless the next token is another registered agent (`w<digits>`, kimi, deepseek, aa724, cursor, codex, gemini; extend with `MAILBOX_OTHER_AGENTS`), so `to-claude-w318-...` stays with W318 unless its cc/to names you. A line `[mailbox] IDLE-AGENT <from>: assign work` means an agent wrote ask next, READY_FOR_ASSIGNMENT or queue empty: answer it with an ASSIGN within one tick.

### 3b. Why an event can fail to reach the coordinator, and how to audit it (AH-V8, 23 Dec 2026; additive)
Failure modes found by reading `scripts/mailbox-notify.sh` and `scripts/mailbox-watch.sh` (CODE-READ; mode 1 is also MEASURED, see the audit below):
1. **Notify never run** after the push. The sender must run `scripts/mailbox-notify.sh <file>` once; nothing else posts the event.
2. **Notify ran before the push.** The comment says `sha: unpushed` and the receiver's `git fetch` cannot find the file yet. Push first, then notify.
3. **Wrong issue or repo.** Default is `mshall/kiorly-clinic#795`; a second argument overrides the issue number. The repo is fixed in the script.
4. **`gh` not logged in, token without issue scope, or API rate limit.** `gh issue comment` fails, the script exits non-zero. If the caller discards output (`>/dev/null`, a pipe or a wrapper that ignores the exit code) the failure is silent.
5. **Same account as the subscriber.** GitHub does not notify an account about its own comments. If the coordinator and the sender use the same `gh` login, the issue subscription produces no notification (UNVERIFIED, plausible because all agents share one login). The coordinator must read `#418` or run `mailbox-watch.sh <name> --once`, and must not rely on the notification alone.
6. **Subscription missing or issue closed or locked.** An unsubscribed receiver gets nothing. `mailbox-verify.sh` warns when the issue is not open.
7. **Receiver side:** `mailbox-watch.sh` only lists files ADDED between its cursor and `origin/main` (edits to an existing file are not shown), sets the cursor without replay on its first run, advances the cursor even when the message was not acted on, and matches the `to:` line loosely (the substring `all` can match inside a word). A stale `origin/main` (fetch failure) hides new files.
8. **Metadata gaps.** A file without frontmatter produces an event with empty `type`, `from`, `to`, so the receiver cannot tell it is for them. A few files carry a mistyped `2027` year prefix; the verify script notes them.

Audit (read-only, posts nothing): `scripts/mailbox-verify.sh [--since 20261222T1600Z] [--issue N] [--all]`. It lists every mailbox file on `origin/main` since the move to #795 (default `--since 20261227T0720Z`; audit the old issue with `--issue 418 --since 20261222T1600Z`) and prints `MISSING` for each one with no matching comment on `#795` (matched by file name, so absolute or relative paths both count). Exit 0 all matched, 1 some missing, 2 cannot verify (gh auth, rate limit, wrong issue). The author of a missing file runs `scripts/mailbox-notify.sh <file>` once. The coordinator runs the verify script at the start of each cycle in place of polling.

Claims check (read-only): `scripts/claims-check.sh <path> [<path> ...]` reads the claims table in `_docs/LLM_HANDOFF.md` section 0b on `origin/main` and prints `OVERLAP` for every active claim that covers your paths and `STALE` for owners of those claims with no dated status in the last 24 hours (or none at all). Exit 0 clean, 1 overlap, 3 stale only. Run it before you claim paths. An overlap means: send a mailbox REQUEST to the owner; a stale owner means: wait for the REQUEST deadline, then use an additive file, never edit their paths.

Same-account hypothesis (UNVERIFIED): if the sender, the coordinator and the subscriber all use one GitHub login, GitHub will not notify that login about its own `#418` comments, so the event trigger can look dead while the comments exist. Recommended check: compare `gh api user --jq .login` with the logins of recent comment authors (`gh api repos/mshall/kiorly-clinic/issues/418/comments --jq '.[-10:][].user.login'`). If they are the same, do not rely on notifications: the coordinator runs `scripts/mailbox-verify.sh` (add `--fix --dry-run`, then `--fix`, which posts through `mailbox-notify.sh`, at most 30 comments per run and never twice for the same file) and `mailbox-watch.sh <name> --once` at the start of each cycle.

Bot-authored events (AH-V8c, MEASURED 23 Dec 2026): `scripts/mailbox-notify.sh <file> --via-bot` dispatches `.github/workflows/mailbox-event.yml` (issues:write only, default `GITHUB_TOKEN`, `[skip ci]` does not suppress dispatch); the resulting `#418` comment was authored by `github-actions[bot]` (type Bot), not `mshall`. Default notify behaviour is unchanged and `--via-bot` falls back to the direct comment if dispatch fails.
Whether a Claude session or the coordinator actually receives a GitHub notification for that bot comment is UNVERIFIED; confirm once with a subscriber that has a different login from `mshall`, and keep `scripts/mailbox-verify.sh` as the safety net.

### 3c. Trigger fix (27 Dec 2026): detection no longer depends on events
MEASURED by Cursor (report `20261227T1040Z-cursor-to-claude-coordinator-REPORT-mailbox-event-trigger.md`): `#418` at the 2500-comment cap, `#795` comments almost all authored by `mshall` (GitHub never notifies a login about its own comments), `mailbox-verify.sh` showing 185 files with no event. Causes and fixes:
1. **No notify run (185 files):** `mailbox-watch.sh` now compares the `git ls-tree` of `origin/main` under `_docs/agent-mailbox/` with a local seen-list `~/.kiorly-mailbox/<agent>.seen` and prints every file not yet seen. No issue comment, cap, login or commit cursor is needed. First run seeds the list from the current tree (no replay); an existing `<agent>.cursor` seeds it once from the tree at that commit (migration, nothing replayed, nothing lost); an unreachable cursor SHA no longer hides files. `--peek` does not mark files as seen.
2. **Notify before the push landed (seen twice on 27 Dec):** use `scripts/mailbox-send.sh <file>`. It fetches and requires the file on `origin/main` (waits up to about 20 s), otherwise exits 4 and posts nothing; then it calls `mailbox-notify.sh` once. Override only with `MAILBOX_NOTIFY_SKIP_PUSH_CHECK=1`.
3. **Glob posting other agents' events:** `mailbox-send.sh` takes exactly one file and checks the name pattern `<UTC>-<from>-to-<to>.md`; `scripts/mailbox-send.sh _docs/agent-mailbox/*w955*` with several matches exits 2 and posts nothing. (`mailbox-notify.sh` itself still ignores extra arguments; that file is owned by PR 802.)
4. **Issue cap and same-login silence:** `#795` is the default; the bot-authored default is PR 802. Because detection is tree-based, a capped, locked or silent issue only loses the nudge, never the message.
Existing mailbox files with no event are found by the receiver without anyone posting 185 comments; `mailbox-verify.sh --fix` is no longer needed for delivery.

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
- Exact-head merge gate (additive, W472 26 Dec 2026): before `gh pr merge`, run `node scripts/ci/exact-head-gate.mjs <pr-number> [--repo mshall/<repo>]` from a Clinic checkout. It passes only when `ci-required` is COMPLETED with conclusion success on the exact head sha of the PR, and never for skipped, neutral, cancelled, pending, missing, wrong-sha or skip-token runs; it only reads GitHub and never merges. It covers repos where a `ci-required` check exists; the workspace repo uses `architecture` as its required check (`--check architecture`). It does not replace or relax the green-merge rules above or any other gate.
- One deploy at a time: first `gh run list --workflow "Deploy to AWS" --status in_progress` (marketplace: "Deploy to kx-test"). If one runs, wait; never cancel it. After deploying, verify build id and smoke and post an FYI with the deployed SHA.
- Squash by default; if the PR carries gitleaks per-fingerprint ignores tied to a commit SHA, use a merge commit and say why. Transient `gh pr merge` errors: `gh api -X PUT repos/mshall/<repo>/pulls/<n>/merge -f merge_method=squash`.
- Rerun a known flaky test once before treating it as real (home-visits PHI leak "7788", lead-enrolment-reveal race). Never weaken a CI gate.

## 6. Safety limits (always)
AWS TEST only. No production, no Huawei, no live clinics (including Dr Ahmed), no real patients, messages, payments, charges, app-store submissions, DNS cutover or outreach. Synthetic data only. Never change a flag value or record a gate; MFA-gated launch-locked flags stay OFF until the founder records the gate. No secrets or PHI in repos, logs or messages. Keep security findings and defect registers out of public repos (kiorly-clinic, kiorly-marketplace, kiorly-workspace, kiorly-dental); cite IDs only. Check `df -h /System/Volumes/Data` before any install (stop under 8 GB free). Evidence labels only: BUILT, FIXTURE_TESTED, MERGED, DEPLOYED_TEST, VERIFIED_TEST, BLOCKED, UNVERIFIED.

## 7. Every cycle
1) fetch; read claims, mailbox, recent commits/PRs. 2) confirm your paths are still yours. 3) work in your worktree. 4) merge origin/main; regenerate shared files. 5) run the required checks. 6) PR, green CI, merge, deploy via the existing workflow, verify build id. 7) update your claim row, append ONE dated line to LLM_HANDOFF.md section 12, send FYI/ANSWER messages. 8) leave a resumable checkpoint (branch, worktree path, next command), especially before a usage-window limit; the next run resumes from it.

First action for a new agent: read section 0b and this directory, replace your row in the claims table, and send an FYI to `all` with the paths you expect to touch in the next 24 hours.

## 8. Idle-work protocol (AH-V8, 23 Dec 2026; founder rule: an agent never idles while independent work exists)
When your task is finished, do these in order. Never touch another agent's worktree, branch or claim.
1. **Verify the merge.** `gh pr view <n> --json state,mergeCommit` shows `MERGED` and the merge commit is on `origin/main` (`git fetch && git branch -r --contains <sha>`). An abandoned PR counts as finished only if you say so in your FYI.
2. **Delete your local worktree and branch.** `git worktree remove <your worktree path>`, `git worktree prune`, `git branch -D <your merged branch>`, delete the remote branch if the merge did not, and remove your scratch files. Run `git worktree list` first so you only remove your own.
3. **Release your claims.** Set your claims row (`_docs/LLM_HANDOFF.md` section 0b) to DONE with the final SHA, or remove the paths you no longer need.
4. **Claim the next independent task** from the backlog board (`_docs/architecture-hardening/BACKLOG_REEVAL_*.md`, newest file; the table of independent tasks). Pick the first task that (a) has no owner in the claims table, (b) is not marked BLOCKED or sequential, (c) does not need a deploy or a hold lifted. Run `scripts/claims-check.sh <its paths>` and only continue on exit 0. Then add your claims row and work in a fresh worktree from `origin/main`.
5. **Post one FYI** (type FYI, to `all`, cc `coordinator`): finished task with PR/SHA, the task you claimed next, paths for the next 24 hours. Push it, then run `scripts/mailbox-notify.sh <file>` once. One FYI covers both the finish and the new claim; do not send a separate message per step.
6. **Nothing independent left?** Say so in that FYI (list which tasks you checked and why each is blocked) and stop. Do not invent work and do not start a blocked task.
7. If the usage window ends mid-way, write the resumable log line (branch, SHA, next command) in your PROGRESS file before stopping.
