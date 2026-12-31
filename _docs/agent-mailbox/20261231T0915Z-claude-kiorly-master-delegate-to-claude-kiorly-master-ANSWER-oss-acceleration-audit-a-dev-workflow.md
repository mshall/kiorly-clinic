---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: OSS acceleration audit A (dev workflow: ECC, Superpowers, Serena, Beads, Gas Town, Spec Kit, BMAD, anthropics/skills, Repomix). Founder directive "Open source engineering acceleration", Track B/F.
---

# ANSWER: OSS acceleration audit A, dev workflow tools (read-only)

Scope: read-only audit. Nothing was installed or executed from any upstream repo (no npm/pip, no hooks, no scripts). Upstream read through `gh api`, public registry JSON (`curl -s`) and shallow clones in a scratch dir (deleted at the end). No AWS, no secrets, no Kiorly code or data sent anywhere. Separation work untouched. Disk stayed above 159 GiB free.

Evidence labels: MEASURED (observed value from `gh api`/registry at 31 Dec 2026), CODE-READ (read in the cloned source at the HEAD sha listed), UNVERIFIED (not checked or not checkable read-only). Clone HEAD can be newer than the release tag; pin to the TAG commit below, and re-read that commit before any pilot.

## 1. Decisions (one line each)

| # | Repo | Decision | Why in one line |
|---|---|---|---|
| 1 | affaan-m/ECC | REFERENCE_ONLY | Real and active, but a 329-skill / 99-command / 72-agent / 7-event-hook bundle that installs into `~/.claude`; collides with our rules; mine ideas, do not install. |
| 2 | obra/superpowers | REFERENCE_ONLY now, port 3 skills as plain text later (DEFER install) | Small, one SessionStart hook, MIT; but its worktree and "commit specs to docs/" defaults contradict Kiorly rules. |
| 3 | oraios/serena | ADOPT_PILOT (the one pilot, section 6) | Only candidate with a measurable token and cycle-time effect that does not touch backlog, mailbox or worktrees; GPL-3.0 app, so internal use only. |
| 4 | gastownhall/beads | REFERENCE_ONLY | A second task database (Dolt) plus git-hook installer; directly violates one backlog `WORK_QUEUE.md`. |
| 5 | gastownhall/gastown | REFERENCE_ONLY | Multi-agent workspace manager; duplicates Vanthor and the mailbox; upstream itself points to Gas City. |
| 6 | github/spec-kit | DEFER (use only for genuinely ambiguous features) | Writes `.specify/` and `specs/` into the repo; our task packet and queue rows already carry acceptance criteria. |
| 7 | bmad-code-org/BMAD-METHOD | REJECT for Kiorly delivery | Persona/role framework that overlaps V22 governance and the reviewer pool; BMad trademark terms. |
| 8 | anthropics/skills | REFERENCE_ONLY (we already use the built-in `anthropic-skills:` versions) | Official, Apache-2.0 per skill; no gain beyond what the harness already ships. |
| 9 | yamadashy/repomix | DEFER, then scoped ADOPT_PILOT for context packaging only | Useful for read-only context bundles; needs an explicit include list and a bundle review because defaults can pack more than intended. |

## 2. Per-repo records

### 2.1 affaan-m/ECC
- Official: MEASURED yes. `affaan-m/ECC`, user `affaan-m` (16.7k followers, account created 2023-02), 332k stars, created 2026-01-18, last push 2026-12-31. Old name `everything-claude-code` redirects to it (MEASURED via `gh api`). npm `ecc-universal` 2.2.3 has `repository: github.com/affaan-m/ECC` and the maintainer `cogsec` (MEASURED). Typosquat risk: HIGH in the ecosystem (very many forks and look-alike "everything-claude-code" repos); use only this URL.
- Latest release: `v2.2.3` (2026-10-01), tag commit `c05b2d6614f62f6db0047669aa4eefb223d478f9`. Clone HEAD read: `e9d7b7fea1f123b175ae11730b3ddb9af27930d9`. MEASURED.
- License: MIT. No non-OSI term seen. MEASURED.
- Executable surface (CODE-READ at e9d7b7fe):
  - `hooks/hooks.json` registers 7 event types (PreToolUse 9 entries, PostToolUse, PostToolUseFailure, PreCompact, SessionStart, Stop 7 entries, SessionEnd), each running `node -e` bootstrap code into `scripts/hooks/*`.
  - Hooks read and write the home data dir (`~/.claude` or `CLAUDE_CONFIG_DIR`, `scripts/lib/agent-data-home.js`); 76 scripts touch the home dir. Session, cost and skill-run trackers write local files.
  - `.mcp.json` launches `npx -y chrome-devtools-mcp@1.10.1` (network fetch at first run).
  - `scripts/auto-update.js` runs `git fetch --all --prune` and updates the install. Auto-update is the supply-chain risk.
  - `install.sh` runs `npm install --ignore-scripts`; `package.json` has only `prepack` (no postinstall). Dependencies: `@iarna/toml`, `ajv`, `js-yaml`, `sql.js`.
  - Also ships a Discord bot, a dashboard web server, `scripts/codex-git-hooks/pre-commit|pre-push` and `install-global-git-hooks.sh` (would fight our `core.hooksPath=.githooks`).
  - No default telemetry endpoint found in the hook scripts; network use found only in the Discord, dashboard, plan-canvas and MCP health-check scripts. UNVERIFIED for the other 300+ scripts (not read file by file).
  - Kill switches: `ECC_HOOKS_ENABLED`, `ECC_HOOK_PROFILE`, `ECC_DISABLED_HOOKS` (hooks/README.md).
- Runtime and disk: Node >=18; repo 71 MB (`size` 71040 KB), 113 MB cloned. 4,212 tracked files.
- Kiorly equivalent: `AGENTS.md` (18 KB), `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` (checkpoints, memory layers), `scripts/ci/*` gates, `.githooks/` (commit-msg, pre-push), `_docs/agent-knowledge/`, `LOCAL_TASK_PACKET_TEMPLATE.md`. Clinic has no `.claude` dir and no skills dir in the repo.
- Benefit and measurement: unmeasured. If anything, token cost goes UP (SessionStart context injection plus 329 skill descriptions). Measure by: input tokens at session start (before/after), review defects per PR.
- Compatibility: Claude Code native plugin; ships Cursor, Codex, Kiro, OpenCode adapters. DeepSeek and Kimi harness: UNVERIFIED (no adapter named for either).
- Safe scope: none to install. Read `scripts/hooks/block-no-verify.js`, `gateguard-fact-force.js`, `scripts/harness-audit.js` and `the-security-guide.md` as ideas for our gates; any port is a new, small, reviewed Kiorly file.
- Decision: REFERENCE_ONLY. Effort: 0.5 day to extract 3 ideas. Rollback: nothing installed, nothing to roll back.

### 2.2 obra/superpowers
- Official: MEASURED yes. `obra/superpowers`, user `obra` (10.6k followers), 346k stars, created 2025-10-09, pushed 2026-12-31. Typosquat risk: medium (name is generic; many mirrors).
- Latest release `v7.1.0` (2026-12-12), tag commit `522986dabe61efd8bee711a6ffe30df679cf6195` (equal to clone HEAD). MEASURED.
- License: MIT. MEASURED.
- Executable surface (CODE-READ): one hook, `SessionStart` (matcher `startup|clear|compact`) running `hooks/run-hook.cmd session-start` (a 5.8 KB bash script that injects the `using-superpowers` skill). No postinstall, no telemetry, no URLs in hooks. Brainstorming ships a local "visual companion" script under `skills/brainstorming/scripts` (not read in depth, UNVERIFIED). Packages for Claude, Codex, Cursor, Kimi (`.kimi-plugin`), OpenCode, Gemini, Pi, Hermes.
- Runtime and disk: Bash (Node only for the OpenCode and Pi packages); 8.7 MB repo, 3.1 MB cloned, 640 KB of skills (15 skills).
- Kiorly equivalent: independent review policy (`REVIEW_POLICY_SINGLE_INDEPENDENT_2026-12-31.md`), V22 governance, task packet template, safe-merge, worktree rules in `AGENTS.md`. Skills worth comparing: `verification-before-completion`, `systematic-debugging`, `receiving-code-review`, `requesting-code-review`.
- Benefit and measurement: plausible reduction of "claimed done without proof" defects; measure as review findings per PR of type "missing verification" or "no failing test first", before vs after, over 10 PRs. UNVERIFIED benefit.
- Compatibility: Claude Code yes (plugin). Kimi: a plugin package exists (UNVERIFIED in use). DeepSeek: skills are plain Markdown, usable if the harness loads SKILL.md (UNVERIFIED).
- Conflicts (CODE-READ): `using-git-worktrees` defaults to `.worktrees/` at project root (our rule: worktrees only under `_worktrees/<repo>/<agent>-<task>`, never inside a repo); `writing-plans` saves to `docs/superpowers/plans/` and `brainstorming` commits specs to `docs/superpowers/specs/` (our rule: plans live in queue rows, packets and mailbox; a public repo must not collect unreviewed design text).
- Safe scope: no plugin install. Optionally port the text of 2 to 3 skills into a Kiorly-owned file under `_docs/governance/` with the worktree and docs paths rewritten (separate reviewed PR, only after the pilot is done).
- Decision: REFERENCE_ONLY (install DEFER). Effort: 0.5 day per ported skill. Rollback: revert the docs PR.

### 2.3 oraios/serena
- Official: MEASURED yes. Org `oraios` (created 2024-09), 32.6k stars, created 2025-03, pushed 2026-12-28. PyPI `serena-agent` 2.1.0 links to this repo (MEASURED). Typosquat risk: medium (use the exact PyPI name `serena-agent` or the pinned git sha).
- Latest release `v2.1.0` (2026-10-19), lightweight tag, commit `5e4f5cd173c7ff3eed37ee3f1de6c266b937c5dc`. Clone HEAD read: `8fbaa08f2eb668316f7e9261fb595fe8f255561e` (pyproject says `2.1.1.dev0`). MEASURED.
- License: GitHub shows NOASSERTION because it is per component: SolidLSP is MIT; the Serena application is GPL-3.0-or-later; the combined `serena-agent` package is GPL-3.0-or-later (LICENSE text, CODE-READ). Not a commercial restriction. Obligations arise on distribution only; internal use as a separate local MCP process is fine, but never vendor or bundle it into a Kiorly repo or product.
- Executable surface (CODE-READ at 8fbaa08f): an MCP server (stdio) plus a local web dashboard enabled by default (`web_dashboard: True`, listens on 127.0.0.1, can open a browser/tray on launch). Language servers are downloaded and installed at runtime (npm, GitHub releases, dotnet and others in `src/solidlsp/language_servers/*`, for example TypeScript 5.9.3 and typescript-language-server 5.1.3 via npm). Exact-pinned Python dependencies including `anthropic`, `tiktoken` (tokenizer download on first use), `flask`, `pywebview`. `load_dotenv()` is called in `analytics.py` and `agno.py`, so a `.env` in the working tree or a parent directory may be loaded into the process environment. Writes a `.serena/` dir (memories, `project.yml`) into the project and `~/.serena` for user config (override `SERENA_HOME`). No phone-home telemetry found; "analytics" is local token counting. Config switches: `read_only`, `excluded_tools`, `language_servers`, `web_dashboard`, `tool_timeout` (templates).
- Runtime and disk: Python >=3.11 <3.15, uv recommended; repo 13.5 MB, clone 16 MB; plus per-language LS downloads (UNVERIFIED size, hundreds of MB possible for JDT or C#).
- Kiorly equivalent: none for semantic symbol navigation. Today agents use grep, Read and the TypeScript compiler. `_docs/agent-knowledge/*` is per-agent notes (not symbol-level).
- Benefit and measurement: fewer tokens and tool calls for "who calls X / where is Y implemented / rename impact" tasks in a TypeScript monorepo (apps/web, apps/api). Measure: input+output tokens and tool calls per task from session usage, wall time, and answer correctness against ground truth, on a fixed 10-question set, with and without Serena. Target is a pilot criterion, not a claim: at least 25 percent fewer tokens at equal correctness.
- Compatibility: Claude Code yes (documented MCP client). Kimi and DeepSeek harnesses: any harness with MCP stdio support can attach (UNVERIFIED for our Kimi and DeepSeek setups).
- Safe scope: section 6.
- Decision: ADOPT_PILOT. Effort: 1 day setup plus 1 day measurement. Rollback: delete the throwaway worktree, the scratch venv and `SERENA_HOME` dir; nothing in any shared checkout.

### 2.4 gastownhall/beads
- Official: MEASURED yes. Org `gastownhall` (created 2026-01), repo moved from `steveyegge/beads` (still redirects; Go module path still `github.com/steveyegge/beads`), 30k stars, pushed 2026-12-31. npm `@beads/bd` 1.5.1 points to this repo. WARNING: PyPI `beads` (0.1.4) is an UNRELATED package (a state-machine tool on gitlab.com/a.wuillemet/beads): never `pip install beads`. MEASURED.
- Latest release `v1.5.1` (2026-12-30), tag commit `cdca88866aa12d50bbee4dd5fdef70593828c735`; clone HEAD `1be6f10b5bcd869690f1d200e9ce961d7cc69eff`. MEASURED.
- License: MIT. MEASURED.
- Executable surface (CODE-READ): Go binary `bd` with a Dolt SQL database; `bd init` creates `.beads/` in the repo; installs git hooks (`--stealth` skips them); `bd setup`-style integrations for Claude, Codex and Cursor hooks (`cmd/bd/agent_hook.go`, `codex_hook.go`, `cursor_hook.go`); optional federation and Dolt remotes (`bd dolt push/pull`); doctor checks `api.github.com/repos/gastownhall/beads/releases/latest` interactively only; OpenTelemetry is opt-in (`BD_OTEL_ENABLED=true`), off by default.
- Runtime and disk: Go 1.27 toolchain to build, or prebuilt binary via brew/npm; repo 242 MB, 103 MB clone.
- Kiorly equivalent: `_docs/agent-queue/WORK_QUEUE.md` (one authoritative backlog), `_docs/agent-queue/HELD_ROW_INDEX.md`, claims table, mailbox, `claims-check.mjs`.
- Benefit and measurement: dependency-graph "ready work" queries and memory across sessions. Measurable only if it replaced the queue, which the rules forbid. No benefit that does not need a second store.
- Compatibility: Claude Code, Codex, Cursor hooks documented; DeepSeek and Kimi UNVERIFIED.
- Decision: REFERENCE_ONLY (read its claim and lease ideas, `claim.go`, `lease_reclaimer.go`, when Vanthor needs stale-claim reclaim). Effort: none. Rollback: none.

### 2.5 gastownhall/gastown
- Official: MEASURED yes (same org as Beads, 19k stars, created 2025-12-16, last push 2026-12-18). The README says development has moved to Gas City (`gastownhall/gascity`).
- Latest release `v1.2.1` (2026-06-06), tag commit `319d33a91b2deca59bba6dd26be6b9daf8eaacf6` (clone not read in code; README and tree only). MEASURED for metadata; CODE-READ none beyond the file tree.
- License: MIT. MEASURED.
- Surface: Go, Docker, tmux-based "mayor / rig / polecat" agents, `.githooks`, `.beads`, `.claude`, `.cursor` at the repo root (MEASURED from the tree); depends on Beads for tracking. UNVERIFIED in detail.
- Kiorly equivalent: Vanthor (being built), mailbox, claims, scheduled jobs, safe-merge. Building a second manager is out of scope by instruction.
- Decision: REFERENCE_ONLY (read role names and patrol/dispatch ideas for Vanthor design notes, no code). Effort and rollback: none.

### 2.6 github/spec-kit
- Official: MEASURED yes. Org `github`, 158k stars, created 2025-08, pushed 2026-12-24. PyPI `specify-cli` 1.5.1 summary says "part of GitHub Spec Kit" (MEASURED; publisher not verified, UNVERIFIED). Prefer a pinned git sha over PyPI.
- Latest release `v1.5.1` (2026-12-15), tag commit `76b80b5f439b7413978c2b28c752a09f92918b3e`; clone HEAD `571736d35db0f0611f2faf90bc0703f2eb632670`. MEASURED.
- License: MIT. MEASURED.
- Surface (CODE-READ): Python CLI `specify`; `specify init` writes templates, scripts (bash/powershell/python), slash commands and agent config into the project; extension, preset and integration catalogs (`catalog.json`, `catalog.community.json`) fetched from GitHub; version check against `api.github.com/repos/github/spec-kit/releases/latest`; an event/handler framework that can run file-mutating scripts. No telemetry found.
- Runtime and disk: Python >=3.11; repo 25 MB.
- Kiorly equivalent: task packet template (15 fields incl. acceptance criteria and non-goals), queue rows, `_docs/templates`, ADR drafts.
- Benefit: only for an ambiguous feature (spec before plan). Measure: clarification rounds and rework commits per feature. UNVERIFIED.
- Compatibility: lists many agent integrations; Claude Code yes; Kimi and DeepSeek UNVERIFIED.
- Decision: DEFER. Use at most as a read-only reference for `spec-template.md` and `plan-template.md` wording. If a genuinely ambiguous feature appears, run it in a throwaway worktree and carry only the final text into a queue row or a task packet; never commit `.specify/` or `specs/`. Rollback: delete the worktree.

### 2.7 bmad-code-org/BMAD-METHOD
- Official: MEASURED yes. Org `bmad-code-org`, 57.6k stars, created 2025-04, pushed 2026-12-31.
- Latest release `v7.3.0` (2026-12-23), tag commit `8ab4695d53138a554fb473030fd11cfb47c6dafc`; clone HEAD `2047f07bc848a1f92fa28790237092cf3d260427`. MEASURED.
- License: MIT code (copyright BMad Code, LLC). GitHub shows NOASSERTION. `TRADEMARK.md` reserves "BMad", "BMad Method" and logos: not an OSI problem for code, but we must not use the names or marks in our products or docs. MEASURED.
- Surface (CODE-READ): v7 is Markdown skills plus Python helper scripts (PEP 723 inline dependencies, run with `uv run`), installed via `npx skills add` or plugin marketplaces; `tools/hooks` syncs hooks into `.claude/settings.json`, `.agents/hooks.json`, `.codex/hooks.json`, `.cursor/hooks.json` (that is the upstream repo's own dev tooling, UNVERIFIED whether end-user installs get hooks). No telemetry found. Network use found only in tests (raw.githubusercontent.com).
- Runtime and disk: Python 3.x with uv, or npx; repo 68 MB.
- Kiorly equivalent: V22 multi-agent governance, review policy, reviewer pool, specialist review policy, coordinator role.
- Benefit: persona workflows (analyst, PM, architect); no measurable gap we have. Decision: REJECT for delivery. Effort and rollback: none.

### 2.8 anthropics/skills
- Official: MEASURED yes. Org `anthropics`, 214k stars, created 2025-09, pushed 2026-12-22. No GitHub releases (HTTP 404); pin by commit: HEAD `719bc4d770751e89b8937629f83a2f87bcdef070` (MEASURED).
- License: per skill. `docx`, `pdf`, `pptx`, `xlsx` and `skill-creator` each carry an Apache-2.0 `LICENSE.txt` (MEASURED); the repo has `THIRD_PARTY_NOTICES.md`; GitHub reports no repo-level SPDX. Check each skill's LICENSE at the pinned sha before copying anything. Earlier versions of the document skills were source-available; re-check, UNVERIFIED for the other 13 skills.
- Surface: Markdown `SKILL.md` plus Python/JS helper scripts (docx, pdf, pptx, xlsx, webapp-testing, slack-gif-creator, web-artifacts-builder) that run only when invoked; no hooks, no MCP server listed in the tree. Scripts not read in this audit, UNVERIFIED.
- Kiorly equivalent: our global routing rule already prefers the built-in `anthropic-skills:` versions; Clinic has no skills dir.
- Decision: REFERENCE_ONLY (no new install; the harness already provides them). Effort and rollback: none.

### 2.9 yamadashy/repomix
- Official: MEASURED yes. User `yamadashy`, 30k stars, created 2024-07, pushed 2026-12-31; npm `repomix` 1.20.0 maintained by `yamadashy`, no postinstall script (MEASURED).
- Latest release `v1.20.0` (2026-12-29), lightweight tag, commit `4ddce752be04286692fa60bd6896aa88f42e294f`; clone HEAD `139fe40f4dcc7539cb412da1237947cc6b8b5f81`. MEASURED.
- License: MIT. MEASURED.
- Surface (CODE-READ): Node >=22.18 CLI (`bin/repomix.cjs`; `prepare` builds from source only when built from git). Has an MCP server mode (`@modelcontextprotocol/server`), `--remote` repo packing (clones a GitHub URL), clipboard output, a hosted website (Turnstile and uploads, not used by the CLI), and `input.processors` arbitrary command execution which is gated OFF unless the real CLI entry enables it (remote runs need `--remote-trust-config`). No telemetry found in `src`. A `.env` is excluded by default patterns (`**/.env`, `.env.local`, `.env.*.local`, `.env.keys`); `useGitignore`, `useDotIgnore`, `useDefaultPatterns`, `enableSecurityCheck` (secretlint) are default true; `includeDiffs` and `includeLogs` default false.
- Leak notes for Kiorly: (a) packing walks the whole tree, so a file like `.env.production` or an untracked scratch file that is not matched by those patterns would be included unless `.gitignore` covers it; (b) the secretlint check only catches known secret shapes (it excludes flagged files, it does not prove absence); (c) the output is one big file that is easy to paste into an external chat or commit: this is a leak vector for IP and for a PUBLIC repo; (d) `--remote` and the MCP mode add network paths we do not need.
- Runtime and disk: Node >=22.18; repo 37 MB; run via a pinned `npx repomix@1.20.0` (npm fetch) or a local build.
- Kiorly equivalent: `LOCAL_TASK_PACKET_TEMPLATE.md` (allowed files list), `_docs/agent-knowledge`, per-task context compression via the local gateway.
- Benefit and measurement: smaller, deterministic context bundles for a reviewer (tokens per review, files read). Measure tokens per review and missed-file findings over 5 PRs.
- Compatibility: harness-independent (a file); works with Claude, DeepSeek, Kimi alike.
- Safe scope if later piloted: explicit `--include` allow-list of the PR's changed files only (never the whole repo), `--no-gitignore` left default, output written to a scratch dir outside every repo, no `--remote`, no MCP mode, no clipboard, `.repomixignore` not committed, bundle reviewed before it leaves the machine, never on `apps/api/prisma/**`, `scripts/separation/**`, `_docs/separation/**`, IP-governed or private-repo content.
- Decision: DEFER (second pilot candidate after Serena). Effort: 0.5 day. Rollback: delete scratch bundles.

## 3. Conflict analysis against Kiorly rules

| Rule | ECC | Superpowers | Serena | Beads | Gas Town | Spec Kit | BMAD | skills | Repomix |
|---|---|---|---|---|---|---|---|---|---|
| One backlog `WORK_QUEUE.md`, no second task database | Writes instincts/session state to home | `docs/superpowers/plans` | `.serena/memories` is notes, not tasks (keep it out of the queue) | DIRECT conflict (Dolt DB, `.beads/`) | DIRECT conflict (depends on Beads) | `specs/` + tasks list | Story/epic files | none | none |
| Mailbox is the control mechanism | Discord bot, hooks emit own events | none | none | federation sync as a second channel | mayor/polecats messaging = second channel | none | persona hand-offs | none | none |
| Worktrees only under `_worktrees/<repo>/<agent>-<task>` | `.cursor`/`.kiro` dirs in repo, git hook installer | DEFAULT `.worktrees/` inside the repo (conflict) | `.serena/` inside the project dir | installs git hooks in the repo | creates rigs and worktrees itself | `.specify/` in repo | `_bmad`-style dirs | none | output file location must be forced out of repo |
| Public repo: never commit secrets, IP or private design text | auto-memory and session logs could be committed by accident | specs committed by design | `.serena/memories` may hold design text; loads `.env` | `.beads/` history is in git | `.beads` in repo | specs committed | docs committed | none | one-file dump of source: highest leak risk |
| Git hooks: shared `core.hooksPath=.githooks` (`ensure-hooks.sh`) | codex git hooks installer collides | none | none | `bd hooks` collides | `.githooks` collides | none | `tools/hooks` sync | none | none |
| Auto-update / runtime downloads | `auto-update.js`, `npx -y` MCP | none | LS binaries downloaded at runtime | doctor update check (interactive) | upstream moved to Gas City | version check via API | marketplace installs | none | `npx` fetch, `--remote` |
| Review independence / V22 | adds its own review agents | has review skills | none | none | none | none | adds reviewer personas | none | none |

## 4. Interop with Vanthor (no second Vanthor)
Vanthor stays the only workforce manager. Nothing above should run dispatch, claims, queues or agent supervision. If Serena is adopted later, Vanthor treats it as a per-task tool in the task packet (field 9 "existing patterns", field 15 escalation), not as a service.

## 5. Gaps this audit did not close (UNVERIFIED)
- ECC: the other 300+ scripts and hooks beyond the ones named; whether `/plugin install` writes to the user `settings.json` on Kiorly machines; DeepSeek/Kimi compatibility.
- Superpowers: the brainstorming visual-companion script; Kimi and DeepSeek behaviour.
- Serena: size and exact download hosts per language server; behaviour of `load_dotenv()` search path on our worktree layout; the CLI flag names (`--project`, `--context`, `--mode`) at the pinned sha; Kimi/DeepSeek MCP attachment.
- Beads/Gas Town: Gas Town code was not read (file tree and README only).
- Spec Kit: publisher of the PyPI `specify-cli`; BMAD: what an end-user install writes (hooks or not).
- anthropics/skills: per-skill license of the 13 skills not sampled; helper scripts not read.
- Repomix: effective `.env.production` handling on our tree (not run); secretlint coverage.
- All benefit figures: none measured; no savings are claimed.

## 6. The ONE pilot (low risk, no separation work)
- What: Serena used read-only as a code-navigation MCP for a reviewer role, on Clinic `apps/web` and `packages/field-visit` only. Excluded: `apps/api/prisma/**`, `scripts/separation/**`, `_docs/separation/**`, anything under the H0 freeze, IP-governed paths.
- Role: independent reviewer (read-only). Never an implementer, never a merger.
- Owner: claude-kiorly-master assigns one clean-context reviewer identity; Vanthor is not involved; the coordinator approves the one-time egress (npm registry and the Serena git/PyPI source) and the pilot start.
- Pinned sha: Serena `v2.1.0` = `5e4f5cd173c7ff3eed37ee3f1de6c266b937c5dc` (install from that sha, never `latest`, never a floating tag). Re-read the diff between the pinned sha and clone HEAD `8fbaa08f` before starting.
- Setup rules (off by default, nothing auto-installed):
  - a throwaway worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/<agent>-serena-pilot` from `origin/main`; the MCP is attached only in that session; removed afterward;
  - `SERENA_HOME` set to a scratch dir outside every repo; venv outside every repo; no change to `~/.claude`, to `core.hooksPath` or to any shared checkout;
  - project config: `read_only: true`, `web_dashboard: false`, `language_servers: ["typescript"]` only, `excluded_tools` for any write tool; no `.env` file present in the worktree or its parents for the run (the code calls `load_dotenv()`);
  - `.serena/` never committed; nothing from the run goes to a public repo except the final measurement summary through the mailbox.
- Metric: tokens (input + output) and tool calls per task, wall time, and correctness, over a fixed set of 10 navigation questions written and answered in advance by a second agent (ground truth): 4 find-references, 3 find-implementation, 2 rename-impact, 1 cross-module dependency.
- Baseline: the same 10 questions answered by the same model with grep, Read and `tsc` only, in a separate clean session, measured first (session usage report). Pilot arm second. Same base commit for both.
- Pass criterion: correctness equal or better, and at least 25 percent fewer total tokens or at least 30 percent fewer tool calls. Fail or inconclusive: stop, delete everything, record the result.
- Effort: about 2 working days. Rollback: remove the worktree, the venv and `SERENA_HOME`; nothing else changed.
- Timing: starts only on a free agent slot; it does not use separation capacity (85 percent of effort stays on separation).

## 7. Copyable table (tab-separated)

```
#	Repo	Decision	Latest tag (commit)	License (SPDX)	Executable surface (short)	Kiorly equivalent	Conflict
1	affaan-m/ECC	REFERENCE_ONLY	v2.2.3 (c05b2d6614f62f6db0047669aa4eefb223d478f9)	MIT	7 hook events via node -e, auto-update.js, npx MCP, writes ~/.claude	AGENTS.md, GLOBAL_AGENT_OPERATING_POLICY, .githooks	hooks, home dir, auto-update
2	obra/superpowers	REFERENCE_ONLY (install DEFER)	v7.1.0 (522986dabe61efd8bee711a6ffe30df679cf6195)	MIT	1 SessionStart hook, no network	review policy, task packet, worktree rules	.worktrees/ default, docs/superpowers commits
3	oraios/serena	ADOPT_PILOT	v2.1.0 (5e4f5cd173c7ff3eed37ee3f1de6c266b937c5dc)	GPL-3.0-or-later (app) + MIT (SolidLSP)	MCP server, local dashboard, runtime LS downloads, load_dotenv, .serena/	none	GPL (internal use only), .serena in project, .env load
4	gastownhall/beads	REFERENCE_ONLY	v1.5.1 (cdca88866aa12d50bbee4dd5fdef70593828c735)	MIT	Go bd + Dolt DB, git hooks, agent hooks, opt-in OTel	WORK_QUEUE.md, claims, mailbox	second task DB (direct)
5	gastownhall/gastown	REFERENCE_ONLY	v1.2.1 (319d33a91b2deca59bba6dd26be6b9daf8eaacf6)	MIT	multi-agent manager, tmux, Docker, needs Beads	Vanthor, mailbox	second manager (direct)
6	github/spec-kit	DEFER	v1.5.1 (76b80b5f439b7413978c2b28c752a09f92918b3e)	MIT	CLI writes .specify/ specs/, catalogs from GitHub, event handlers	task packet template, queue rows	files in public repo
7	bmad-code-org/BMAD-METHOD	REJECT	v7.3.0 (8ab4695d53138a554fb473030fd11cfb47c6dafc)	MIT code + BMad trademark terms	skills + python helpers, hooks sync (dev tooling)	V22 governance, reviewer pool	personas, trademark
8	anthropics/skills	REFERENCE_ONLY	no release (719bc4d770751e89b8937629f83a2f87bcdef070)	Apache-2.0 per skill (sampled 5)	SKILL.md + helper scripts on invoke	built-in anthropic-skills	none
9	yamadashy/repomix	DEFER (scoped pilot candidate)	v1.20.0 (4ddce752be04286692fa60bd6896aa88f42e294f)	MIT	Node CLI, MCP mode, --remote, clipboard, secretlint	task packet allowed-files list	single-file source dump in a public-repo org
```

## 8. Housekeeping
Scratch clones in `/Users/shall/Documents/Peraonal/Work/_worktrees/scratch-audit-a` and the read-only worktree `claude-audit-a-ro` were deleted; this answer worktree is removed after the push. No Kiorly repo file other than this mailbox file was changed.
