# Kimi mailbox runner (W385)

Model-neutral, additive bridge between the canonical agent mailbox (`_docs/agent-mailbox/`) and a non-interactive coding agent CLI (default `kimi`, official Kimi Code CLI 2.11.0). It adds no new channel: same file naming, same front matter, same `mailbox-notify.sh` event on `kiorly-clinic#418`, same claims table in `_docs/LLM_HANDOFF.md` 0b.

## Message format (additive front matter)
| key | meaning |
|---|---|
| `to: kimi`, `type: REQUEST`, `task: <ID>` | an assignment (command defaults to `assign`) |
| `command: steer\|redirect\|pause\|resume\|cancel` | control message for a task already assigned (type FYI) |
| `paths:` | comma list of globs the agent may change; the runner verifies the diff against it |
| `sparse:` | space list of dirs for a sparse worktree (docs-only tasks, disk rule) |
| `read-dirs:` | absolute read-only extra dirs (`--add-dir`) |
| `claims-reviewed:` | assigner states that claims-check overlaps were reviewed; without it any overlap blocks the task |
Body = the 16-field handoff. The runner never executes messages that are only cc'd or sent to `all`.

## What one pass does (`once`)
1. `git fetch`; list `*-to-kimi*` files on `origin/main`; skip files already in the local checkpoint (idempotent replay).
2. Parse, classify, secret-scan (a body that looks like it holds a secret blocks the task).
3. `scripts/claims-check.sh` on `paths`; overlap without `claims-reviewed` = BLOCKER message, nothing started.
4. **Atomic claim**: one non-force push to `origin/main` containing the ACK mailbox file and the claims row; the push is a compare-and-swap, a concurrent writer makes it fail and the predicate (no ACK for this task from another agent) is re-evaluated; the loser records `LOST_CLAIM`. Then `mailbox-notify.sh`.
5. Own worktree `_worktrees/kiorly-clinic/kimi-<task>` on `kimi/<task>` from `origin/main`, plus a project-level deny list in `.kimi-code/local.toml` (never committed): no force-push, no `gh pr merge`, no workflow dispatch, no `sudo`, no access to `~/.kimi-code`.
6. `kimi -p --stdin --output-format stream-json` (never `--auto`/`--yolo`), prompt = Kiorly rules + owned paths + handoff + steer notes. Checkpoint before and after; local `PAUSE` file interrupts the child (SIGINT) and the next run resumes the same session with `-S`.
7. The runner (not the model) verifies: head SHA, commits, changed paths vs `paths`, dirty files, PR via one `gh pr list`. It publishes a REPORT mailbox file with those facts (final model message is secret-scanned) and notifies.

State: `~/.kiorly-mailbox/kimi/state.json` (mode 600, outside the repo), logs in `logs/`, dashboard `dashboard.html`.

## Commands
`once` | `loop --interval-min 15 --max-idle 3 --max-cycles 12` | `status` | `pause` | `unpause` | `dashboard`. Options: `--repo`, `--agent`, `--state-dir`, `--worktrees-root`, `--no-exec`, `--no-notify`, `--no-gh`, `--max-tasks 1`, `--timeout-min 90`, `--kimi-bin`.

## Limits (stated, not hidden)
- One task per pass by default (`--max-tasks`); real Kimi sub-agent concurrency is measured in `_docs/agent-onboarding/kimi-capability-matrix.md`.
- Hooks fail open and only live in the user config, so safety rests on the deny list, the scope check and the secret scan, not on hooks.
- If the checkpoint file is lost, a replay re-runs the agent (the claim is not duplicated).
- Test: `npm run kimi-mailbox:test` (fixture tests, local bare origin, fake agent binary; no network, no real Kimi).
- Mailbox name is a parameter (`--agent`): the same runner serves any CLI agent that can read a prompt on stdin.
