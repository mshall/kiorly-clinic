# Kimi capability matrix (measured)

- Owner: `claude-coordinator` (prepared by W385)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) on the founder workstation
- Versions: Kimi Code CLI 2.11.0 (`@moonshot-ai/kimi-code`), Kimi Code Desktop 1.8.0 (`/Applications/Kimi Code.app`, `com.kimi.code.desktop`), older chat app `com.moonshot.kimichat` 3.2.35 (not a coding runtime)
- Method: every row was run by W385 with the command shown, in a scratch repo outside this repo, or read from the official docs at `https://moonshotai.github.io/kimi-code/en/` (labelled DOCS). Nothing under `~/.kimi-code` was edited or its credentials read.
- Statuses: VERIFIED (run and observed), PARTIAL (works with a stated limit, or documented but not run), BLOCKED (needs an action not yet done), UNSUPPORTED (measured not to work or no interface). CLI install alone is not desktop integration.

| # | Capability | Status | Evidence |
|---|---|---|---|
| 1 | Terminal execution | VERIFIED | `kimi -p ... --output-format stream-json` ran `echo shellok && uname -s` (tool call `Bash`, result `shellok Darwin`) |
| 2 | Workspace file read/write | VERIFIED | `Write` tool created `hello.txt` (16 bytes) in the scratch repo |
| 3 | Git | VERIFIED | `git add`, `git commit`, `git log` run by Kimi in scratch repo; the demo task also pushes a branch and opens a PR (see demo section) |
| 4 | MCP client | VERIFIED | project `.kimi-code/mcp.json` with a local stdio server; Kimi called `mcp__echo__kiorly_echo` and got `MCP WORKS`. Headless runs need `KIMI_CODE_TRUST_WORKSPACE=1` (DOCS: untrusted project servers stay disabled). The six creative MCPs were not tested here: UNVERIFIED |
| 5 | Context management | PARTIAL | DOCS: automatic compaction near the window limit, `/compact`; config shows 1M windows. Compaction was not triggered in our runs |
| 6 | Session persistence and resume | VERIFIED | `kimi -p ... -S <session id>` recalled the file created in the earlier session; sessions persist under `~/.kimi-code/sessions` (not edited) |
| 7 | Concurrent sub-agents | VERIFIED (3), max UNCONFIRMED | 3 parallel `Agent` calls each slept 10 s: start times 1798149173.82, 174.06, 174.14 (spread 0.32 s), ends 183.8 to 184.2, wall time 15 s versus 30 s sequential, i.e. full overlap. DOCS give no maximum; we did not probe above 3. DOCS: Tower (experimental multi-worker mode) is one coordinator per workspace: not run, UNVERIFIED |
| 8 | Permission rules in print mode | VERIFIED | project `.kimi-code/local.toml` `[[permission.rules]] decision = "deny"` refused `touch denied-file.txt` in `-p` mode (file not created) while other commands ran. `--auto`/`--yolo` cannot combine with `-p` (DOCS) and the runner never uses them |
| 9 | Hooks | PARTIAL | DOCS: user-level `config.toml` only, fail open (errors never block). Not used; safety relies on deny rules, scope check and secret scan |
| 10 | Official desktop app | VERIFIED installed | `/Applications/Kimi Code.app` 1.8.0 (installed by the coordinator, signature checked by the coordinator). `kimi app <dir>` opens it on the folder as a project (rc 0; before the install it printed "Could not open Kimi Code desktop" because the old chat app is not it) |
| 11 | CLI sessions visible in the desktop app | UNSUPPORTED (measured) | `kimi app` on two folders that hold CLI `-p` sessions (`proj`: 4 sessions, `kimi-probe`: 1 session, ids visible with `kimi session list`) showed "No conversations yet" for both in the desktop sidebar. Interactive TUI sessions: UNVERIFIED. DOCS say nothing about desktop sharing of CLI sessions |
| 12 | Desktop automation or event interface for the runner | UNSUPPORTED | no documented interface; URL scheme `kimi-code://` is registered but undocumented and not probed; driving the UI is forbidden by the founder rules (no UI injection) |
| 13 | `kimi vis` | VERIFIED | binds 127.0.0.1 (auto port), serves `/api/sessions` with no authentication, lists CLI sessions including the demo session while it was still running (BK-03 session listed mid-run). LIVE for the session store. Stopped after the test; no listener left. Risk: no password, loopback only |
| 14 | `kimi web` | VERIFIED | `--json --no-open`, 127.0.0.1 only, 401 without the bearer token, session list API returns CLI `-p` sessions with the token. Stopped after the test; token never written to disk, logs or repo. `--host`, `--dangerous-bypass-auth` never used |
| 15 | `kimi rc` / mobile | PARTIAL (not run) | DOCS: official, same paid account, browser on any device, goes through Kimi's relay, about 3 devices, can take over a running CLI session with `/rc`. Not started by us: UNVERIFIED. No native mobile app is documented |
| 16 | ACP (`kimi acp`) | VERIFIED handshake | JSON-RPC `initialize` over stdio answered: agent Kimi Code CLI 2.11.0, `loadSession`, session list/resume/fork/close, `_meta.steering.supported: true`. Not used by the runner (print mode is simpler); available for a later steer-in-flight runner |
| 17 | Session export / fork | PARTIAL (not run) | `kimi export`, `kimi fork`, `kimi import-sessions` exist (`--help`); not run |
| 18 | Models | VERIFIED (config, coordinator) | `kimi-code/kimi-for-coding` (K2.8 Preview, 1M), `...-highspeed`, `kimi-code/k3`; desktop shows K2.8 Preview, Always Ask mode |
| 19 | Mailbox participation | VERIFIED | see demo: runner read the assignment, wrote ACK + claim, executed, wrote a runner-verified REPORT; fixture tests (16) cover claim race, replay, pause, scope, secrets |

## LIVE versus MIRRORED (short)
LIVE (real session): `kimi vis`, `kimi web`, `kimi session list`, resuming with `kimi -S <id>` in the task worktree, GitHub PR and CI. MIRRORED (report about the work): the dashboard page and the mailbox REPORT file. Not a view of runner sessions: the desktop app list (row 11).

## Demo (BK-03, acceptance of the bridge, 26 Dec 2026)
Task BK-03 (localization parity measurement, read-only report) was assigned from the `claude-coordinator` identity as a 16-field mailbox file, delivered by the runner, executed by Kimi and verified by W385 independently.

| Step | Evidence |
|---|---|
| Assign | mailbox file `20261224T2202Z-claude-coordinator-to-kimi-ASSIGN-BK-03.md` on `origin/main` (f2c2dc71); event sent with `mailbox-notify.sh` |
| Receipt and ACK | runner read it from `origin/main`, wrote `*-kimi-to-claude-coordinator-ACK-BK-03.md` (commit 14561ebe, 12 s after start) |
| Atomic claim | the same commit inserted the claims row `Kimi BK-03 (runner kimi)`; one non-force push (git compare-and-swap); race test: 2 agents, 1 winner |
| Execute | own worktree `_worktrees/kiorly-clinic/kimi-bk-03` on `kimi/bk-03` (sparse), 97 tool calls, ~12 min, exit 0; no auto-approval mode; deny list active |
| Report | runner-written REPORT (commit bebf52ec): status UNDER_REVIEW, 4 changed paths, outside scope none, PR 610 |
| PR | `mshall/kiorly-clinic` PR 610, head 897067a0, 4 new files, not merged by Kimi |
| Independent verification (W385) | diff read; `node --test scripts/i18n-parity-report.test.mjs` 10/10 pass; script run twice, byte-identical; spot count of `apps/web/src/locales/*.json` leaves reproduced (en 6818, fr and es 6838 = +20 plural variants, 0 missing, ar 0 missing) |
| CI | PR 610 CI running at time of writing (changes and pr-scope-guard passed; test jobs pending); merge only on exact-head green by the coordinator |
| Deploy | none; docs and a standalone script: not deployable (implementation only, TEST n/a, LIVE n/a, activation n/a) |

Findings about the run: Kimi stayed inside its owned paths, refused to write mailbox/tracker files as instructed, labelled `npm run typecheck` as not runnable in the sparse tree instead of claiming it, and marked per-key draft status UNVERIFIED instead of inventing a marker. One thing to watch: it added a `Co-authored-by` trailer naming the founder to its commit; attribution trailers are a coordinator decision (see REQUEST in the W385 mailbox FYI).
