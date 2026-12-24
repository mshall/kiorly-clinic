# Kimi: how the founder watches the work (one page)

- Owner: `claude-coordinator` (prepared by W385)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25), Kimi Code CLI 2.11.0, Kimi Code Desktop 1.8.0
- Evidence: `_docs/agent-onboarding/kimi-capability-matrix.md` (every statement below is MEASURED there)
- Rule: never share a `kimi web` URL or token, never expose any Kimi server beyond this computer, never edit anything inside `~/.kimi-code`.

## Two kinds of view. Know which one you are looking at

| View | What it is | LIVE or MIRRORED | What it shows | What it does not show |
|---|---|---|---|---|
| `kimi vis` (browser) | Session visualizer reading Kimi's own session store | **LIVE** (real session, updates while the agent runs) | every step, tool call and result of the real session | no approvals (read-only), no PR or CI status |
| `kimi web` (browser) | Kimi's own web UI, same store as the CLI | **LIVE** (real session, token protected) | the session list and conversation, tool calls | needs the token in the printed link |
| Kimi Code Desktop (`kimi app <folder>`) | Official desktop app 1.8.0, opens the folder as a project | **NOT a view of runner sessions** | sessions you start inside the desktop app itself | sessions started by the runner (`kimi -p`) do **not** appear in its list (measured 26 Dec: project shows "No conversations yet") |
| Dashboard page (this repo) | Static page generated from the runner checkpoint and mailbox | **MIRRORED** (a report, not the session) | task status, branch, PR link, what the runner verified in git, session id | the agent's reasoning or live output |
| GitHub PR and CI | The real diff and checks | LIVE (GitHub) | final truth for code | - |

Mobile: only through Kimi Remote Control (`kimi rc`, official, same Kimi account, browser on the phone, goes through Kimi's relay). Not tested by us: UNVERIFIED. The runner does not use it.

## Exact steps (copy the commands into Terminal)

1. **See what Kimi is doing right now (LIVE).**
   - `kimi session list --all --limit 5` shows the newest sessions and their ids.
   - `kimi vis` then open the address it prints (it always starts with `http://127.0.0.1:`). Pick the session whose folder ends in `kimi-<task>` (for example `kimi-bk-03`). Press Ctrl-C in Terminal when finished. Note: `kimi vis` has no password; it only listens on this computer, so close it when you are done.
   - Or `kimi web --no-open` and open the link it prints (the link contains the access token after `#token=`; keep it private). Stop with Ctrl-C.
2. **See the status report (MIRRORED).** Run `node /Users/shall/Documents/Peraonal/Work/kiorly-clinics-management/scripts/kimi-mailbox/kimi-mailbox.mjs dashboard` then open the file path it prints (`~/.kiorly-mailbox/kimi/dashboard.html`). The yellow banner says MIRRORED on purpose.
3. **See the real result.** Open the PR link from the dashboard or the mailbox report (`_docs/agent-mailbox/*-kimi-to-claude-coordinator-REPORT-<task>.md`).
4. **Open the Kimi Code Desktop app on a task folder** (to read code or chat with Kimi yourself, not to watch the runner): `kimi app /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/kimi-<task>`.

## Control (pause, redirect, stop)
- Pause everything: `node .../kimi-mailbox.mjs pause` (creates `~/.kiorly-mailbox/kimi/PAUSE`; a running task is interrupted at the next 3-second check and can be resumed). Resume: `unpause`, then the next run continues the same Kimi session.
- Steer, redirect, cancel: the coordinator sends a mailbox message with `task: <ID>` and `command: steer|redirect|cancel` (format in `scripts/kimi-mailbox/README.md`).
- Start a pass: `node .../kimi-mailbox.mjs once` (one bounded pass, exits when nothing is new) or `loop --interval-min 15 --max-idle 3` (sleeps between passes, exits after 3 idle passes). No tight loops.
