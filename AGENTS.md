# Agents

<!-- kiorly-handoff:begin -->
## Kiorly: read the Clinic handoff first
- Start with **`_docs/LLM_HANDOFF.md` in this repo** (Kiorly Clinic checkout). Kiorly-only scope revision: `_docs/final-product-maturity-2026-12-08/KIORLY_ONLY_UPDATE_REVISION_2026-12-12.md`. Full platform registries / handbook still live in workspace `mshall/kiorly-workspace` (`platform/traceability/`, `_docs/handbook/`, `_docs/founder-approvals/DECISIONS.json`) when you need them.
- **Active scope (12 Dec 2026):** Kiorly products only (Clinic+Nurse, Pharmacy, Lab, Dental, Radiology, staff app + shared libs). Kiorly marketplace / patient OS / platform Surgical Care are out of the active programme track.
- This repo: Kiorly Clinic (+ Nurse). A push to `main` deploys to the live pilot unless the message has `[skip ci]`. Prefer GitHub Actions for CI. Test: `npm run typecheck`, `npm run test:unit`, `npm run test:integration -w apps/api` (private DB and ports).
- Rules: no deploy without authorization, no real credentials or PHI, providers stay mock, never touch Dr Ahmed's live data, additive migrations, evidence labels only (BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED...), fetch and rebase before pushing, never force-push.
<!-- kiorly-handoff:end -->

## Multi-agent rule (mandatory)
- Before any work, read `_docs/agent-mailbox/README.md` and `_docs/LLM_HANDOFF.md` section 0b: claim your paths, use your own worktree and migration prefix, talk to other agents through the mailbox (and PR comments), never overwrite or force-push, one deploy at a time.

## Shared repos and worktrees (all agents)
- Every agent works on the same canonical repos (Clinic here, marketplace in `kiorex-v2/kiorex-platform`, product repos under `mshall`). Do not clone or copy a repo to make your own.
- Never edit the shared main checkout. Work in a git worktree of the same repo, created from `origin/main` with `git worktree add`.
- Worktree location: ONE root outside every repo: `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/<agent>-<task>`. Never create `.wt-*`, `_wt` or similar folders inside a repo root, `/tmp` or the home folder. Branch name: `<agent>/<task>`.
- Before creating one, run `git worktree list` and reuse a worktree for the same task. When your work is finished (PR merged or abandoned) you MUST delete your own worktree: `git worktree remove <path>` then `git worktree prune`, and delete your merged branch. A finished agent that leaves a worktree behind has not finished. Never remove another agent's worktree.
- Coordination (claims table, mailbox, one deploy at a time, no overwrite or force-push): `_docs/LLM_HANDOFF.md` section 0b and `_docs/agent-mailbox/`.
