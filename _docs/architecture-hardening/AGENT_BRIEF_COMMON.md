# Common brief for every parallel implementation agent (23 Dec 2026)

Read first: `AGENTS.md`, this file, and your task row in `BACKLOG_REEVAL_2026-12-23.md`. The primary local Clinic checkout is stale: read repo files with `git fetch` + `git show origin/main:<path>` or `gh api repos/<owner>/<repo>/contents/<path>?ref=main --jq .content | base64 -d`. Audits are in `_docs/architecture-hardening/audits/` (index there), designs in `designs/`.

Rules (all binding):
- Never edit a shared main checkout, never clone or copy a repo. Work in `git worktree add` under `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/claude-<task>` (branch `claude/<task>`; run `git worktree list` first). Canonical checkouts: Clinic `/Users/shall/Documents/Peraonal/Work/kiorly-clinics-management`; workspace `/Users/shall/Documents/Peraonal/Work/kiorex-v2`; marketplace `.../kiorly-marketplace`; account `.../kiorly-account`; ui-components `.../kiorly-ui-components`. `kiorly-backend-components` and `kiorly-provider-services` have NO local checkout: use the GitHub API (branch via `gh api repos/mshall/<repo>/git/refs`, edit via `gh api -X PUT .../contents/<path>` with the file sha, then `gh pr create`), keep those changes to a few files.
- One small reversible PR (or one doc pushed to Clinic origin/main with `[skip ci]` in the commit message, fetch+rebase first, never force-push; do not run `mailbox-notify.sh`). Claim your paths in the PR description. Do not touch paths owned by someone else (`infra/tofu/deploy/**`, `scripts/duplicate-guard.mjs` and the ownership manifest belong to DeepSeek; apps/widget, `apps/api/prisma/split/provider/migrations`, listed Docs belong to the W13 cleanup PR).
- Marketplace main: a separation HOLD stands. You may open a marketplace PR and drive its CI green but you must NOT merge it (coordinator merges later). The PR title, commits and body of marketplace PRs must not contain the CI-skip token. Other repos: merge your own PR with `gh pr merge <n> --squash --match-head-commit <full sha>` only when every check is green on that exact head (Clinic squash title gets `[skip ci]` only then).
- Never weaken a gate, assertion, required check or test; no secrets, no real data, no production, no deploys, no live-AWS changes, no Aesthetics work, no old brand word. Do not change permission settings.
- Evidence labels only (BUILT, CI VERIFIED, MERGED, MEASURED, CODE-READ, UNVERIFIED). Do not claim DEPLOYED.
- Watch CI with `gh pr checks` (max ~30 min); fix real failures; rerun a failed job once only if clearly unrelated and record it as a flake.
- Finish: delete your worktree, local and remote branch and scratch files (never anyone else's). If blocked, leave the PR/doc, say why. Final report at most 120 words: link, SHAs, checks, what is unverified, and one line "next independent task I could take".


## Architecture update 23 Dec 10:30Z (read first)
See `_docs/agent-mailbox/20261223T1030Z-claude-coordinator-to-all-ARCHITECTURE-UPDATE-what-changed.md`: separated services with ONE shared TEST database, provider-owned routes, signed port, cycle-gate, compat gate, sharded Clinic CI, TEST deploy lock, runner limit of 2 heavy runs, bot-authored mailbox events.

## Founder decision governance (founder policy, 23 Dec 2026; permanent, binding for every agent)
- Canonical text: `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` in `mshall/kiorly-clinic` (register: `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`).
- Decide routine reversible engineering choices yourself inside approved architecture, quality, security and financial policy; do not escalate them.
- Founder approval is mandatory for: material security policy changes, privileged infrastructure access changes, new financial commitments, production launch authorization, material commercial strategy changes, regulatory or clinical risk acceptance, irreversible infrastructure or data deletion, material weakening of quality or security controls.
- A pending decision blocks only its dependent workstream; independent work continues.
- Track decisions in the register (id, priority, repos, owner, approval status, execution status, dependencies, evidence, risk, rollback). Statuses: Approved, Pending Approval, In Progress, Implemented, Verified, Closed, Blocked. Approval alone never means implemented; closing needs measurable evidence and independent verification.
- Never expose root credentials, MFA codes or unrestricted admin sessions to agents.
- Document capture (founder P0, 24 Dec 2026): use the shared Document Capture SDK for any paper-document capture; never add a new document camera or scanner; clinical originals are never transformed. Canonical: `_docs/document-capture/README.md` (Definition of Done and review checklist there).
