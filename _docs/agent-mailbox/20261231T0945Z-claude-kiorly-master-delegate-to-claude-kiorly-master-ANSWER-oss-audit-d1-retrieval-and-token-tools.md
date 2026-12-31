---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: OSS acceleration audit D1 (retrieval and token tools: ccusage, QMD, ast-grep, Aider repo-map, RTK, context-mode, LLMLingua, Ponytail, Caveman, Context7, GPTCache). Founder directive "Open source engineering acceleration". Complements audit A (Serena pilot).
---

# ANSWER: OSS audit D1, retrieval and token tools (read-only)

Scope: read-only. Nothing was installed, built or run from any upstream repo. No npm/pip/cargo, no hooks, no upstream scripts, no AWS, no secrets, no PHI. No Kiorly code or transcript left the machine. Upstream was read only through `gh api` (metadata, trees, raw file contents at the tag commit, `search/code`). No clone was made. Separation PRs, files and `_docs/separation/**` were not touched. Disk stayed above 170 GiB free.

Evidence labels: MEASURED (value returned by `gh api` on 31 Dec 2026), CODE-READ (read in the file named, at the tag commit unless a HEAD sha is stated), DOC-READ (stated in upstream README or docs, not confirmed in code), VENDOR CLAIM (advertised number, not measured by us, never to be quoted as a saving), ESTIMATE (ours), UNVERIFIED (not checked or not checkable read-only).

## 1. Decisions (one line each)

| # | Repo | Class | Decision in one line |
|---|---|---|---|
| 1 | ccusage/ccusage | PILOT (pilot 1) | Local, read-only token accounting from the agent's own JSONL transcripts. It fills the row "Paid-token usage: NOT MEASURED" in `LOCAL_FIRST_ADOPTION_MATRIX_2026-12-29.md`. Run only with `--offline` and telemetry disabled. |
| 2 | tobi/qmd | PILOT (pilot 3, stage A BM25 only) | Local hybrid search over markdown. Our corpus is 7,829 mailbox files and 9,297 `.md` files under `_docs` that agents now grep. Stage B (embeddings, about 2 GB of models from HuggingFace) is DEFERRED behind a separate egress approval. |
| 3 | ast-grep/ast-grep | PILOT (pilot 2, read-only subcommands) | Single static binary, MIT, no HTTP client in the workspace. Version 0.51.4 ships an `outline` subcommand that is already a signature-level repo map. Complements Serena; no daemon, no language server. |
| 4 | Aider-AI/aider (repo map) | REFERENCE ONLY | The idea (tree-sitter def/ref graph, personalised PageRank, token-budget fit) is the useful part. Do not install: whole LLM client, writes a cache dir into the repo root, analytics code present. `ast-grep outline` gives the map; ranking is a possible later Kiorly-owned script (ADAPT, DEFERRED). |
| 5 | rtk-ai/rtk | DEFERRED (not before separation closes) | Real, active, Apache-2.0 CLI. But it installs a global PreToolUse hook, edits `~/.claude/settings.json` and `CLAUDE.md`, and its hook can turn a rewrite into an auto-allow. That is global command rewriting, forbidden during separation. Default edition also links a BUSL-1.1 engine; the `rtk-oss` edition is Apache only. |
| 6 | mksglu/context-mode | REJECTED (install); idea kept as reference | Elastic License 2.0 (not OSI), needs Node 24.15+, redirects `Read`, `WebFetch` and Bash output into a sandbox index, runs agent-written code as the user, keeps an index of everything read. Conflicts with the exact-text and evidence rules. |
| 7 | microsoft/LLMLingua | REJECTED | Lossy token deletion by a model (README sample output is visibly corrupted), torch plus multi-GB models, `trust_remote_code` defaults to true, last release April 2024. Never allowed on security, healthcare, financial, founder-decision, acceptance, deployment, residency or rollback text. |
| 8 | DietrichGebert/ponytail | REFERENCE ONLY | A behaviour-style prompt pack with a local "band" ledger and an optional per-turn webhook. The reuse-ladder text matches our shared-components rule (already implemented in `AGENTS.md`). Do not install. |
| 9 | JuliusBrussee/caveman | REJECTED | A local proxy in the path of all model traffic, telemetry on by default (includes IP), optional cloud routing that sends the ask and attached memory files, `/caveman-compress` rewrites memory files. The output-style skill alone is not worth an install. |
| 10 | upstash/context7 | DEFERRED (conditional pilot later) | MIT client, but the backend is hosted and private; the query text and library name leave the machine to `context7.com`. Needs a coordinator egress approval and a query-hygiene rule (public library names and generic questions only). Not in the top 3 pilots. |
| 11 | zilliztech/GPTCache | REJECTED | A semantic cache that returns earlier LLM answers. Unsafe for clinical, financial and compliance answers (a near-match can return another case's answer). Last release August 2024, `pickle.load` on its cache file. No measured need. |

## 2. Per-repo records

Common facts used below. Class names: Already implemented, Direct reuse, Adapt, Reference only, Pilot, Deferred, Rejected.

### 2.1 ccusage/ccusage
- Official: MEASURED yes. `ccusage/ccusage` (organisation; the author line in `apps/ccusage/LICENSE` is `ryoppippi`, the original author), 20,111 stars, created 2025-05-29, pushed 2026-12-31. npm package `ccusage`. Typosquat risk: medium (very popular name; use the exact name and a pinned version).
- Latest release: `v20.1.7` (2026-12-29), tag commit `45acc96f79efe9cdd873405f1e9956cb88dc483a`. Read at that commit; HEAD of main was `4b93fdfbc5d416511a4c26d81f2dcd49a9d89037`. Telemetry source was read at main HEAD (`rust/crates/ccusage/src/telemetry.rs`, same file name as in the release docs).
- Licence of the intended component: MIT, `apps/ccusage/LICENSE` and GitHub SPDX MIT (MEASURED). The Rust profiler contains an adapted MIT-credited module (`rust/crates/ccusage-core/src/profiler/LICENSE-vize`). The Rust workspace manifest has `version = "0.0.0"` and no licence field seen: UNVERIFIED for the compiled platform packages; check the published tarball's `LICENSE` before any redistribution (we would not redistribute).
- Kiorly existing equivalent: none. `LOCAL_FIRST_ADOPTION_MATRIX_2026-12-29.md` lists "Paid-token usage: NOT MEASURED; Savings claimed: none". `GLOBAL_AGENT_OPERATING_POLICY.md` item 11 requires "claim savings only with measurements". The harness shows per-session usage inside a session only.
- Capability gap: no cross-session, per-day, per-model token ledger that does not depend on an agent's self-report.
- What it reads (CODE-READ `rust/adapters/claude/src/paths.rs` and `rust/adapters/claude/README.md`): `projects/**/*.jsonl` under `~/.claude` and `~/.config/claude`, or the directories in `CLAUDE_CONFIG_DIR`. It parses the `usage` fields of the transcript records (input, output, cache creation, cache read tokens, model, timestamp) and derives project and session from the file path. It also has adapters for other agents (amp, antigravity, codex, pi and more) that read their own local stores; we would run `ccusage claude ...` only.
- Fully offline: yes for token counts. DOC-READ: `--offline` uses pre-cached pricing without network; CODE-READ: `pricing::access::refresh_access(offline)` returns no refresh when offline, and `pricing/embedded.rs` and `builtin_pricing.rs` exist. The default (online) mode refreshes model prices from public price catalogues (LiteLLM and models.dev code files exist; the exact LiteLLM URL was not seen: UNVERIFIED). Cost figures for models newer than the embedded table are UNVERIFIED; token counts do not depend on pricing.
- Telemetry (new fact, DOC-READ `docs/guide/telemetry.md`, CODE-READ `telemetry.rs`): official release builds send at most one ping per UTC day with `event`, a random 128-bit `anonymousId`, `version`, `os`, `arch` and the first command name, after a first-run notice (no notice for `statusline`). Off in CI, with `--offline`, with `ccusage telemetry disable`, and when `CCUSAGE_TELEMETRY_DISABLED` or `DO_NOT_TRACK` is set (CODE-READ `DISABLE_VARS`). The statusline's default offline pricing does NOT turn it off (README). Policy for Kiorly: always set `CCUSAGE_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1` and pass `--offline`, so the egress is zero.
- Security: the wrapper package has no postinstall (`apps/ccusage/package.json` scripts: `build`, `prepack` only) and ships the native binary through per-platform optional packages (`@ccusage/ccusage-darwin-arm64` and others, CODE-READ). Install with `npm i --ignore-scripts` into a scratch prefix, pinned `ccusage@20.1.7`; check npm provenance. Do NOT use the `statusline` subcommand or any hook (the statusline path keeps an on-disk archive via `state_file::LogFile`, location UNVERIFIED) and do not register it as a Claude Code hook. No MCP server needed (the repo has an `.mcp.json` for its own development; not used).
- Must never export: raw JSONL lines, prompts or tool results; the project directory names and session IDs that appear in `session`, `blocks` and `--instances` outputs (path-derived, DOC-READ); any `--json` file committed to a repo. Only aggregate daily, per-model token totals may go into a mailbox file or a PR.
- Runtime overhead: a native binary reading local files; read-only, parallel. ESTIMATE: seconds for months of transcripts. Storage: none required (no DB); a pricing cache file when online (not used with `--offline`).
- Expected benefit (ESTIMATE, not measured): turns the "NOT MEASURED" row into measured per-day, per-model token series and a baseline for every other tool in this audit and for the Serena pilot's token metric. It reports tokens and API-priced cost; it does NOT report subscription quota windows, so it does not by itself prove quota savings.
- Adoption class: PILOT, then Direct reuse as an internal dev tool if the pilot passes.
- Pilot scope: pilot 1 (section 6). Rollback: delete the scratch npm prefix; unset nothing in `~/.claude`; no config written.

### 2.2 tobi/qmd
- Official: MEASURED yes. `tobi/qmd` (user `tobi`), 32,444 stars, created 2025-12-08, pushed 2026-12-19. npm `@tobilu/qmd`. Typosquat risk: medium; use the scoped name.
- Latest release: `v2.9.0` (2026-11-18), tag commit `aa247d0ee2e5dc3b83e1270714c0f06ca94e2514`; HEAD `efce8a2f0e4a4e0a7de00757e1dd4c786691d779`.
- Licence: MIT (`LICENSE`, "Copyright (c) 2024-2026 Tobi Lutke"; `package.json` and GitHub SPDX MIT).
- Kiorly existing equivalent: plain `grep`/`rg` over `_docs`, `_docs/agent-knowledge/*` (445 notes), and `scripts/mailbox-watch.sh` (event notification, not search). No retrieval index. MEASURED on origin/main `3757e8b7`: 7,829 files, 46 MB in `_docs/agent-mailbox`; 9,297 `.md` files and 79 MB under `_docs`. `GLOBAL_AGENT_OPERATING_POLICY.md` lists "semantic and hybrid retrieval" as a P1 capability.
- Capability gap: ranked retrieval over a corpus agents cannot read whole; grep returns unranked line hits and needs the right keyword.
- What it does (DOC-READ README, CODE-READ `package.json`): BM25 full-text (`qmd search`), vector search (`qmd vsearch`), hybrid `qmd query` with query expansion and re-ranking, all local through `node-llama-cpp` and GGUF models; SQLite index with `sqlite-vec`; optional AST-aware chunking for TS/JS/Python/Go/Rust with tree-sitter (`--chunk-strategy auto`, default `regex`); MCP server over stdio or HTTP.
- Security implications: (a) Node >= 22, native modules (`better-sqlite3`, `node-llama-cpp`, tree-sitter grammars; `pnpm.onlyBuiltDependencies` lists them), so install runs native builds: use a scratch prefix and `--ignore-scripts` where possible, accept the build step explicitly. (b) The HTTP transport is unauthenticated (README states it); never use `--host 0.0.0.0`, prefer stdio or no MCP at all (use the CLI). (c) `prepare` copies a pre-push hook into the qmd checkout's own `.git/hooks` (CODE-READ `scripts/install-hooks.mjs`); that only happens when building from git, not for a registry install, and never touches a Kiorly repo; verify after install. (d) Index contains mailbox and governance text; it is stored in `~/.cache/qmd/index.sqlite` (DOC-READ), outside every repo; exclude IP-governed, `_private-findings`, `_docs/ip-governance/**` and (during H0) `_docs/separation/**` from the corpus. (e) Optional remote embedding endpoint exists (OpenAI-compatible, DOC-READ): never configure it. (f) No `.env` loading was seen in the README; code not grepped for `dotenv`: UNVERIFIED.
- Network and telemetry: DOC-READ no telemetry mentioned; CODE not searched for analytics: UNVERIFIED. Network use: model download from HuggingFace on first use of vector or rerank features (DOC-READ). BM25 stage A needs no model. Offline switch name for model fetching: UNVERIFIED; the sure control is "do not run `embed`, `vsearch`, `query`, `pull`" in stage A and run the pilot with the network disabled for the process.
- Runtime and storage: models about 300 MB (embeddings) + 640 MB (reranker) + 1.1 GB (query expansion) = about 2 GB in `~/.cache/qmd/models/` (DOC-READ), only in stage B. Index size for 46 MB of text: UNVERIFIED (ESTIMATE under 1 GB with BM25 only). Embedding 9k documents on an M-series laptop: UNVERIFIED, to be measured, abort criterion in the pilot.
- Expected benefit (ESTIMATE): fewer search calls and fewer file reads for "where was X decided / which PR / which order" lookups across thousands of mailbox files. Not measured.
- Adoption class: PILOT (stage A BM25 only); stage B DEFERRED.
- Rollback: delete the scratch prefix, `~/.cache/qmd` (index and any models), and the `.qmd`/`$XDG_CONFIG_HOME/qmd` config. Nothing in any repo.

### 2.3 ast-grep/ast-grep
- Official: MEASURED yes. Organisation `ast-grep`, 17,298 stars, created 2022-07-01, pushed 2026-12-31. Typosquat risk: low to medium (note npm `@ast-grep/cli`; other look-alike "sg" packages exist).
- Latest release: `0.51.4` (2026-12-12), tag commit `b4e26d34ab208745f5af446b287c6939d6c59b9c`; HEAD `552e29657b2ab9c19b0b6b28e96931d02c09f700`. macOS arm64 release asset `app-aarch64-apple-darwin.zip` (8.9 MB), GitHub digest `sha256:84f40ecf1732d4c3adf62a1a5e4b4d02f825f05cf82acdfcd71a85e7100fea2c` (MEASURED).
- Licence: MIT (`LICENSE`, "Copyright (c) 2022 Herrington Darkholme"; workspace `Cargo.toml`, GitHub SPDX MIT). Tree-sitter grammars are bundled; their licences are UNVERIFIED (normally MIT).
- Kiorly existing equivalent: grep and `tsc`; repo gates such as route-classification and naming lints are regex or script based (`scripts/ci/*`). No structural code search.
- Capability gap: syntax-aware search ("calls to `$X.findMany` whose argument has no `tenantId` key", "classes decorated with `@Controller` lacking `@UseGuards`") and cheap symbol outlines without a language server.
- What it does (CODE-READ `crates/cli/src/lib.rs`, `outline.rs`, `Cargo.toml`): subcommands `run` (default, search or rewrite), `scan` (rules from `sgconfig.yml`), `test`, `new`, `lsp`, `outline`, `completions`. `outline` prints top-level structure or exports per file with views `names`, `signatures`, `digest`, `expanded` and a JSON mode: effectively an unranked repo map. It binds to nothing; `lsp` is a stdio server we do not need. Rewrite is an explicit option (`--rewrite`, update flags: exact flag spelling at this tag UNVERIFIED); we never use it.
- Security implications: no HTTP client crate in the CLI or workspace dependencies (CODE-READ `crates/cli/Cargo.toml`, workspace `Cargo.toml`; only `tokio` with `rt-multi-thread` and `io-std`, plus `directories` for config paths). No hooks, no MCP server, no `.env` loading seen. Risks: (a) the npm wrapper `@ast-grep/cli` has a `postinstall.js` (CODE-READ `npm/package.json`), so install from the GitHub release zip with the digest above, not from npm; (b) rewrite mode writes files, so the pilot forbids it and checks `git status --porcelain` is empty; (c) the binary is also installed as `sg`, which collides with the shadow-utils `sg` on Linux (not macOS): call `ast-grep` explicitly; (d) `sgconfig.yml` and rule files, if used, must stay outside the repo (scratch dir passed by `--config`).
- Telemetry: none found (no network crate); UNVERIFIED for the language-server crate beyond the dependency list.
- Runtime and storage: native Rust binary, parses on demand, no index, no cache dir. ESTIMATE: seconds for the 15,757 tracked files.
- Expected benefit (ESTIMATE): smaller outputs for "what is in this file or package" and exact structural audits that grep cannot express. Not measured.
- Adoption class: PILOT (read-only subcommands `run` without rewrite, `scan` with scratch rules, `outline`).
- Rollback: delete the unpacked binary and scratch rules; no state.

### 2.4 Aider-AI/aider (repository-map concept only)
- Official: MEASURED yes. Organisation `Aider-AI`, 50,657 stars, created 2023-05-09, pushed 2026-05-22 (slow since). PyPI `aider-chat`. Typosquat risk: medium.
- Latest release: `v0.86.0` (2025-08-09), tag commit `a4be6ccd87ebaa59b361f3f028d116ce1761b626`; HEAD `5dc9490bb35f9729ef2c95d00a19ccd30c26339c`. Newer dev tags exist (`v0.86.3.dev`) but no later release.
- Licence of the component: Apache-2.0 (`LICENSE.txt`, GitHub SPDX). Tag queries under `aider/queries/**` are separate per-language files: licences UNVERIFIED.
- Kiorly existing equivalent: none for ranking; agents choose files by grep and by the task packet's allowed-files list (`LOCAL_TASK_PACKET_TEMPLATE.md`).
- Capability gap: a token-budgeted, relevance-ranked map of which files and symbols matter for a task.
- The concept (CODE-READ `aider/repomap.py`): extract definitions and references with tree-sitter tags queries (cached with `diskcache` in `.aider.tags.cache.v3` or `v4`, created under the repo root), build a file graph (`networkx`), run personalised PageRank biased to files and identifiers mentioned in the chat, then binary-search how many ranked tags fit `map_tokens` (default 1024). `grep_ast.TreeContext` renders the lines.
- Security implications: the whole package is an LLM client (network by design). Analytics code is present (Posthog and Mixpanel keys in `aider/analytics.py`), but the CODE-READ condition `if permanently_disable or not asked_opt_in: disable` means it stays off until a user opts in; disable flag `--analytics-disable`. The map code writes a cache directory INTO the working tree (conflicts with "no new files in repos"); dependencies are heavy (`networkx`, `diskcache`, `grep_ast`, `tree-sitter-language-pack`, `tqdm`).
- Overlap: `ast-grep outline` already yields the symbol map; what Aider adds is the ranking and the token-budget fit.
- Expected benefit (ESTIMATE): ranking helps only on large unfamiliar repos; our agents work from a task packet that already lists files. Not measured.
- Adoption class: REFERENCE ONLY. Possible later ADAPT (DEFERRED): a Kiorly-owned script of about 150 lines that consumes `ast-grep` JSON and ranks by reference count, with the cache outside the repo. Needs its own claim and review; not part of this audit.
- Rollback: none (nothing installed).

### 2.5 rtk-ai/rtk
- Official: MEASURED yes. Organisation `rtk-ai`, 91,942 stars, created 2026-01-22, pushed 2026-12-31; default branch `develop`. Typosquat risk: HIGH (short, generic name; use only this repo's release assets and verify the digest).
- Latest release: `v1.4.0` (2026-12-16), tag commit `53db0fe8254ac6589b4c7f8ff8e4d00b880a3a56` (equals the release target); HEAD `33b7d8bbf049665a2092c3b2817087635f9ebe6f`.
- Licence of the intended component, by path (README plus `LICENSE`): the `rtk` CLI is Apache-2.0 (`LICENSE`); `engine/` is BUSL-1.1 (source-available, production use allowed only as part of the `rtk` binary until the change date); `proxy/` (the `rtk-proxy` daemon) is BUSL-1.1. Three downloads exist: `rtk-<target>` (Apache-2.0 + BUSL-1.1 engine), `rtk-oss-<target>` (Apache-2.0 only, no engine), `rtk-proxy-<target>` (BUSL-1.1). If it is ever piloted, use `rtk-oss` only. Never the proxy.
- Kiorly existing equivalent: targeted reads, filtered logs and `grep`/`tail` by the agent's own judgement (global working preference "filter logs at source, preserve exit status"); no automatic filter layer.
- Capability gap: automatic condensing of verbose command output (git, tsc, test runners).
- How output is rewritten (DOC-READ README, CODE-READ `hooks/claude/README.md`, `hooks/claude/rtk-rewrite.sh`, `src/core/tee.rs`, `retriever.rs`): a Claude Code PreToolUse hook (since v0.37.2 registered by `rtk init -g` as the native `rtk hook claude` in `settings.json`) asks `rtk rewrite -- "<cmd>"` for a replacement command (for example `git log` becomes an `rtk git log` filter) and returns it as `updatedInput` so the agent does not see the change. The legacy script documents the exit protocol: 0 with output = rewrite and auto-allow, 1 = no equivalent, pass through, 2 = deny rule matched, 3 = ask. The auto-allow branch is a security-relevant behaviour: a rewrite that matches an allow rule can skip the user's permission prompt.
- How the original is recovered: when output is cut, a hint line `[full output: rtk recall <hash>]` is printed; the default recovery mode is a local SQLite store (defaults: 200 entries, 10 MiB per entry, 30 days retention; legacy `tee` mode keeps 20 files up to 1 MiB each); `rtk recall <hash>` returns it; `rtk bypass <cmd>` runs a command unfiltered; `RTK_RECALL=0` or `RTK_TEE=0` disable storage (CODE-READ). Worst-case store size from those caps: about 2 GiB (ESTIMATE). Stored output may contain secrets that a command printed.
- Exit codes: README states "the command's exit code is passed through unchanged" and the store records the exit code; I did not read the dispatch code that proves it for every wrapped command: DOC-READ, UNVERIFIED in code. Filters are claimed never to print more than the raw command ("Never worse", DOC-READ).
- Security implications: global edits to `~/.claude/settings.json`, `~/.claude/RTK.md` and `~/.claude/CLAUDE.md` (DOC-READ); runs on every Bash call of every session on the machine, which is exactly the "global command rewriting" the founder ruled out during separation; the `jq`-based legacy hook is replaced by a native hook, so a hook bug would affect all sessions. Pipelines can "send content to the models they declare" (README) and the optional `rtk-proxy` sits in API traffic: both rejected.
- Telemetry: off by default; needs explicit `rtk telemetry enable` consent (CODE-READ `telemetry.rs`: returns early unless `consent_given == Some(true)` and `enabled`). Official builds bake in a collector URL at build time (`option_env!`); a source build has none.
- Runtime overhead: a Rust process per wrapped command (small); ESTIMATE under 50 ms. Disk: store up to the caps above.
- Expected benefit: VENDOR CLAIM "60-90% fewer tokens on common dev commands", advertised only; unmeasured by us. Bytes removed from a tool result are not a quota saving unless the model would have processed them.
- Adoption class: DEFERRED (re-evaluate only after separation closes and H0 ends). Pilot design for later: one throwaway worktree session, `rtk-oss` binary pinned to `v1.4.0` digest, project-local hook only (no `-g`), allow-list of two read-only commands (`git log`, `git diff --stat`), never for test, build, CI, gate or deploy commands and never where output is evidence.
- Rollback (if ever installed): `rtk init -g --uninstall` (name UNVERIFIED), remove `~/.claude/RTK.md`, restore `settings.json` and `CLAUDE.md` from backup taken before install, delete the SQLite store.

### 2.6 mksglu/context-mode
- Official: MEASURED yes (a single maintainer account `mksglu`, created 2026-02-23, 45,399 stars, pushed 2026-12-31). Typosquat risk: medium (generic name).
- Latest release: `v2.2.25` (2026-12-25), tag commit `15ae6ff672e394b8cb57f59658c38f2b6f243193`; HEAD `44ac988b4c5c1ace3f95e516fbde52cb859a994f`.
- Licence: Elastic License 2.0 (`LICENSE` text, `package.json` "Elastic-2.0"; GitHub shows NOASSERTION). Source-available, not OSI open source: it forbids offering the software as a managed service and circumventing licence keys; internal use is permitted. Flagged because the founder wants a clear licence class.
- Kiorly existing equivalent: targeted reads and filtered logs; the local gateway's `context_compression` class (LOCAL_FIRST matrix, qualified only on the 7b model with single-sample evidence).
- What it does (DOC-READ README, CODE-READ `package.json`, `hooks/hooks.json`): hooks and an MCP server (9 tools such as `ctx_execute`, `ctx_index`, `ctx_search`, `ctx_stats`) route large `Bash`/`Read`/`WebFetch` output into a local SQLite FTS5 index (`~/.context-mode/<project>/context.db`) and return a small excerpt. Node `>=24.15.0`.
- How original output is recovered: `ctx_search` over indexed chunks, not a byte-exact replay of the original (UNVERIFIED whether the full raw bytes are kept; README says the full output stays in the index). Exit codes of sandboxed commands: UNVERIFIED.
- Security implications: `ctx_execute` runs agent-written code on the host as the user with the user's files, network and environment (README says so); the plugin changes which tool receives a `Read` (the README benchmark rows "Read, sent to `ctx_execute` by the hook"), so the agent no longer sees source text verbatim, which breaks exact-text review, evidence quotation and diff-based verification; the index accumulates every file and command output the agent touched, including code from private repos, in the home directory; the doctor and upgrade commands call npm and `gh`. Network calls: four, user or agent initiated (README table; a guard test is claimed). Telemetry: "zero telemetry" DOC-READ, not audited in code.
- Expected benefit: VENDOR CLAIM "99.4% of output bytes saved" on 36 bench rows with 10 KB or more of raw output (bytes, not tokens, vendor-run). Tool-output bytes removed are not quota savings.
- Adoption class: REJECTED for installation. The pattern (keep big output out of context, retrieve on demand) is already covered by targeted reads and by QMD stage A.
- Rollback: none (nothing installed).

### 2.7 microsoft/LLMLingua
- Official: MEASURED yes. Organisation `microsoft`, 7,188 stars, created 2023-07-07, pushed 2026-11-30. PyPI `llmlingua`. Typosquat risk: low.
- Latest release: `v0.2.2` (2024-04-09), tag commit `a411a3fa61df74411157b2512b592d5357bd8f17`; HEAD `2c6af3f84b9a8f85d6b0903ec13dbed26b7dccf8` (activity since is minor).
- Licence: MIT (`LICENSE`, "Copyright (c) Microsoft Corporation"; `version.py` header).
- Kiorly equivalent: none for prompt compression; policy forbids lossy compression of protected text classes.
- Capability gap: automatic prompt compression. Not a gap we should close for the protected classes.
- What it does (CODE-READ `setup.py`, `llmlingua/prompt_compressor.py`, README): a small language model scores tokens and deletes the "non-essential" ones. Requirements: `torch`, `transformers`, `accelerate`, `tiktoken`, `nltk`, `numpy`; models from HuggingFace (GPT2-small, LLaMA-7B class, or `microsoft/llmlingua-2-xlm-roberta-large-meetingbank`, `...-bert-base-multilingual-cased-meetingbank`).
- Lossiness: the README's own compressed example is visibly corrupted ("reanged", "x00 oflters"); it is a probabilistic token-dropper, not a summariser. Arabic and mixed RTL text: UNVERIFIED and likely poor (meeting-bank training data).
- Security implications: `trust_remote_code` is set to True when the caller does not pass it (CODE-READ `prompt_compressor.py` lines 119-121), so loading a model repo can execute code from that repo; `from_pretrained` downloads from the network; an optional OpenAI `api_base` path exists (line 1866) and would send the prompt to that API if configured. Telemetry: not searched; UNVERIFIED.
- Runtime and storage: GPU or slow CPU inference; models from hundreds of MB to about 13 GB. ESTIMATE. Python >= 3.8.
- Expected benefit: VENDOR CLAIM "up to 20x compression with minimal performance loss" (README), irrelevant to protected text.
- Adoption class: REJECTED. Allowed exception to reconsider only for the local Vanthor owner, never for Kiorly text classes, and only with a written risk record.
- Rollback: none.

### 2.8 DietrichGebert/ponytail
- Official: MEASURED yes (user account, created 2026-06-12, 222,923 stars, pushed 2026-12-14). The README carries sponsor banners and a waitlist banner. Typosquat risk: medium (npm `@dietrichgebert/ponytail`).
- Latest release: `v5.4.0` (2026-12-12), tag commit `4b36f09c2754e7663f93afe1ee8b79b684e59356`; HEAD `c01848810e995f356b91dfcf5d1d24fa8c5dda67`.
- Licence: MIT (`LICENSE`, "Copyright (c) 2026 DietrichGebert").
- Kiorly existing equivalent: the shared-components rule in `AGENTS.md` ("search first, reuse, never copy"), `scripts/ci/V223_WS_A_reuse.mjs`, and the installed `engineering-advanced-skills:minimalist` skill.
- What it is (DOC-READ README, CODE-READ `.claude-plugin/plugin.json`, tree): a "write the least code" behaviour prompt packaged for about 20 agents, with a "reuse ladder" checklist, review and audit slash commands, and (since 5.3) a "band": hooks that, after every turn, append task rows to `~/.config/ponytail/band/<project>.csv` (default on), a local board, `/ponytail band import` for history (reads session history; UNVERIFIED which files) and an OPTIONAL `webhookUrl` that posts each task row (cost, tokens, tests) as JSON to an https address. Nothing leaves the machine unless that URL is set.
- Security implications: Claude Code hooks installed through the plugin (`hooks/claude-codex-hooks.json`, `hooks/claude-band.json`); a SessionStart-style activation script injects instructions; file writes to the home config directory.
- Expected benefit: VENDOR CLAIM "-53% code, -41% time, -26% cost, -45% tokens", 39 tasks, 5 runs each, in the vendor's own benchmark (README). Not measured by us. A minimalism prompt can also under-deliver on mandatory acceptance items (validation, audit, i18n) unless the task packet says otherwise.
- Adoption class: REFERENCE ONLY. At most compare its reuse ladder to our rule and borrow wording in a Kiorly-owned governance note.
- Rollback: none.

### 2.9 JuliusBrussee/caveman
- Official: MEASURED yes (user account, created 2026-04-04, 129,673 stars, pushed 2026-12-29). Typosquat risk: HIGH (viral name; installer is `npx @caveman-ai/cli@latest` and a `curl ... | bash` one-liner pinned to the tag in the README).
- Latest release: `v5.1.0` (2026-11-30), tag commit `35c0b3066f039a5e49f07faec2585270da15e37f`; HEAD `95227c7c981aa64e97c2398cb3d704e2612fe4b7`.
- Licence: Apache-2.0 at the repo root (`LICENSE`). Whether the CLI, proxy and "Caveman Cloud" components are under the same licence: UNVERIFIED.
- Kiorly equivalent: none; the founder's reply-format rule governs style.
- What it does (DOC-READ README only; code not read): output-style skill ("say less"), a local proxy ("trim-2": a small local model keeps only the lines of each tool result that answer the question; old tool outputs "fold"; repeats become one reference line; tool lists shrink; cache and effort tricks), `/caveman-compress <file>` that shrinks memory files such as `CLAUDE.md` (sends the file to the configured model provider), and an optional "Auto" routing to a cloud service.
- Original recovery and exit codes: DOC-READ "every original stays on your disk", a `caveman_retrieve` tool recovers it; exit-code behaviour is not applicable (it rewrites API traffic, not commands); UNVERIFIED.
- Security implications: a proxy that sees all provider requests (system prompt, tool results, code) and their credentials; `caveman setup` edits agent configs; telemetry ON BY DEFAULT in the CLI (commands, token counts, random install ID, OS, IP; off with `caveman telemetry off` or `DO_NOT_TRACK=1`); Auto routing sends the latest ask plus attached memory or files to Caveman Cloud (DOC-READ, off by default until sign-in).
- Expected benefit: VENDOR CLAIM "cost saved 42.9%" at n=1 per task on a controlled benchmark (README itself says "not production billing"). Unmeasured by us.
- Adoption class: REJECTED (proxy, lossy tool-result trimming, memory-file compression, default telemetry). The one-line style skill alone has no measured value and clashes with the Arabic and English reply-format rule.
- Rollback: none.

### 2.10 upstash/context7
- Official: MEASURED yes. Organisation `upstash`, 67,196 stars, created 2025-03-26, pushed 2026-12-31 (default branch `master`). npm `@upstash/context7-mcp`. Typosquat risk: medium.
- Latest release: `@upstash/context7-mcp@4.9.21` (2026-12-29), tag commit `f6b109dc223da7d823931ae3fb04895f54cffdbd`; HEAD `98a38b71cfd5867f424f9f485d66212d86d90155`. Other packages in the repo (`cli`, `sdk`, `opencode`, `pi`, `admin-mcp`) version separately.
- Licence of the intended component: MIT (`LICENSE`, "Copyright (c) 2021 Upstash"; `packages/mcp/package.json`). The hosted API, parser and crawler are private and NOT in the repo (README Disclaimer): the data path cannot be audited.
- Kiorly existing equivalent: `WebFetch`/`WebSearch` of official documentation and `_docs/agent-knowledge/*`; no version-pinned documentation retriever.
- Capability gap: current, version-specific third-party library documentation (Prisma, NestJS, Next.js, Expo) beyond model training data.
- What leaves the machine (CODE-READ `packages/mcp/src/lib/constants.ts`, `api.ts`, `encryption.ts`; DOC-READ README): the MCP process forwards each tool call to `https://context7.com/api` (override: `CONTEXT7_API_URL`), carrying the library identifier or name, the free-text query the agent wrote, headers built by `generateHeaders` (client context, an API key as `Authorization: Bearer` when set, an HTTP client-IP assertion when an assertion key is configured), and OAuth via `clerk.context7.com` if the user signs in; credentials are stored under the XDG config dir `context7` (CODE-READ `auth/storage-paths.ts`). Anything the agent writes into the query leaves the machine: a snippet of Kiorly code in a query would be an IP leak. The hosted remote MCP at `https://mcp.context7.com/mcp` is an alternative with the same data path.
- Telemetry: OpenTelemetry in the MCP package is disabled by `OTEL_SDK_DISABLED=true` (CODE-READ `telemetry-config.ts`); whether the stdio client exports anything by default: UNVERIFIED. Server-side logging of queries by the hosted service: UNVERIFIED (private).
- Runtime: a Node MCP process or a hosted endpoint; latency is a network round trip. Storage: small config and auth files.
- Expected benefit (ESTIMATE): fewer wrong-API-version attempts; measurable only as retry count per task. Not measured. Overlaps `WebFetch` of vendor docs.
- Adoption class: DEFERRED. Conditions to unlock a pilot: coordinator approval for the egress; a written rule that queries contain only public library names and generic questions, never Kiorly identifiers, paths, code, error text with data or PHI; no API key checked in; run in a throwaway session; an exact-input audit of every query during the pilot. Possible Kiorly alternative with no egress: pin official docs in a local QMD collection (public docs only).
- Rollback: remove the MCP entry from that one session, delete the config dir and API key, revoke the key in the dashboard.

### 2.11 zilliztech/GPTCache
- Official: MEASURED yes. Organisation `zilliztech`, 8,245 stars, created 2023-03-24, pushed 2026-12-18 (recent commits are benchmark additions). Typosquat risk: low.
- Latest release: `0.1.44` (2024-08-01), tag commit `bae7ffeef774e762d9d4e60fce70be00011188a6`; HEAD `a74ac654473f7bf4109118e8576945161616e17a`.
- Licence: MIT (`LICENSE`, "Copyright (c) Zilliz").
- Kiorly equivalent: none; the governed local gateway has its own policy and no semantic cache is approved.
- What it does (README, tree): a semantic cache in front of LLM calls: embed the prompt, find a similar earlier prompt in a vector store, return the stored answer if similarity passes a threshold; adapters for OpenAI-style and other SDKs; many embedding and store backends.
- What leaves the machine: nothing by itself with a local embedding model and a local store. The tree includes cloud embedding adapters (`gptcache/embedding/openai.py`, `cohere.py`) that would send every prompt to those APIs if chosen; `requests.get` appears in `gptcache/manager/data_manager.py` and `utils/response.py` (purpose not read: UNVERIFIED).
- Security implications: `data_manager.py` uses `pickle.load` on its cache file (CODE-READ lines 118 and 175), so a tampered cache file executes code on load. Cross-request leakage: a similar prompt from another task or another patient context can receive a stored answer; unacceptable for clinical, financial, residency or rollback statements.
- Telemetry: no hit for analytics terms in a code search; UNVERIFIED beyond that.
- Expected benefit: only for repeated near-identical read-only queries. No measured need on Kiorly workloads.
- Adoption class: REJECTED for dev tooling and for product runtime. An exact-match cache keyed by full prompt hash inside the gateway is a different, simpler design and out of scope here.
- Rollback: none.

## 3. Conflict analysis against Kiorly rules

| Rule | ccusage | QMD | ast-grep | Aider map | RTK | context-mode | LLMLingua | Ponytail | Caveman | Context7 | GPTCache |
|---|---|---|---|---|---|---|---|---|---|---|---|
| No global command rewriting during separation | none | none | none | none | DIRECT (global hook) | DIRECT (hooks on Bash/Read/WebFetch) | none | hooks (home) | proxy plus config edits | none | none |
| Never lossy-compress protected text | none | none (retrieval, not compression) | none | none | filters command output; recoverable | excerpting; not byte-exact | DIRECT | none | DIRECT (trim-2, compress) | none | returns stored answers |
| Exact output as evidence | none | none | none | none | RISK where output is evidence | DIRECT (Read redirected) | DIRECT | none | RISK | none | DIRECT |
| No new files in repos | none | none (index in `~/.cache`) | none | cache dir in repo root | none | none | none | none | none | none | none |
| Data egress | none with `--offline` | models from HuggingFace (stage B only) | none | none (LLM client) | none (opt-in telemetry) | none claimed; npm/gh calls | model downloads, optional API | optional webhook | default telemetry; optional cloud | DIRECT (queries leave) | cloud embeddings optional |
| Secrets and `.env` | none | none seen | none | none seen | persisted command output may hold secrets | indexes everything read | none | none | proxy sees credentials | API key | none |
| No paid dependency | free | free | free | free | free (BUSL engine in default build) | free (ELv2) | free | free | free tier | free tier | free |
| Not a competing orchestrator | none | none | none | none | none | none | none | none | proxy and routing overlap the gateway | none | none |

## 4. Complement and overlap with audit A (Serena pilot)

Audit A (`20261231T0915Z-...-ANSWER-oss-acceleration-audit-a-dev-workflow.md`) selected one pilot: Serena as a read-only semantic code-navigation MCP for a reviewer role, over `apps/web` and `packages/field-visit`, with a 10-question set, a grep/Read/`tsc` baseline arm and a pass criterion of 25 percent fewer tokens or 30 percent fewer tool calls at equal correctness. Its section 5 and 6 are unchanged by this audit.

| Need | Best tool | Why | Overlap with Serena |
|---|---|---|---|
| Who calls X, find implementations, rename impact, types and imports | Serena (language server, semantic) | Resolves aliases, re-exports and types | primary |
| Structural audits and pattern queries ("controllers without guard", "calls shaped like this") | ast-grep | Syntax patterns across files, cheap, no server | complementary: Serena cannot express patterns; ast-grep cannot resolve semantics |
| "What is in this package" at low token cost | `ast-grep outline` (names, signatures) | No daemon, no language server | overlaps Serena's `get_symbols_overview`; ast-grep is lighter, Serena is richer |
| Which files matter most for this task (ranking) | Aider-style rank (idea only) | PageRank over def/ref graph | Serena has no ranking; not needed when a task packet lists files |
| Where was this decided, which PR, which order, prior art in mailbox and governance docs | QMD | Ranked retrieval over text, not code | none (Serena indexes code only) |
| What did this cost, per day and model | ccusage | Independent token ledger | none; it also gives the pilot a cross-check on the harness usage numbers |

Rules of thumb for agents, if the pilots pass: syntactic question or pattern audit, use `ast-grep`; reference or rename question, use Serena; "has this been decided before", use QMD; never use any of them as a substitute for reading the exact file text that an acceptance or review claim rests on. Sequencing: the Serena pilot's question set is reused (section 6, pilot 2) so that the three-arm comparison (grep/`tsc` baseline, ast-grep, Serena) shares one ground truth and costs one extra arm, not a new study.

## 5. Gaps this audit did not close (UNVERIFIED)
- ccusage: the exact LiteLLM and models.dev price URLs; whether the platform binary packages carry a licence file; where `statusline` state files go; field list of `--json` (project and session names assumed from the path-derived docs); behaviour for the newest model names under `--offline`.
- QMD: absence of telemetry in code (README only); a clean offline model switch; indexing time and index size for our corpus; whether a registry install runs native builds without prompts.
- ast-grep: exact spelling of rewrite and update flags at 0.51.4; tree-sitter grammar licences; behaviour of `outline` on large TypeScript monorepos with path aliases.
- Aider: dev-tag changes after `v0.86.0`; queries licence.
- RTK: exit-code preservation proven in code for every wrapper; install and uninstall flag names; full contents of the `settings.json` entry it writes; default tee versus recall interaction in a failure case.
- context-mode: whether raw bytes are kept verbatim; exit codes of sandboxed runs; the Claude Code hook matcher list (read only the Gemini hook file and the README).
- LLMLingua: telemetry; behaviour on Arabic text; model sizes.
- Ponytail: what `band import` reads; contents of the Claude hooks scripts (file list only).
- Caveman: all code (README and file tree only); component licences; the proxy's local storage.
- Context7: server-side retention of queries; whether the stdio client exports telemetry by default.
- GPTCache: purpose of `requests.get` in `data_manager.py`; telemetry.
- All benefit figures: none measured; vendor numbers above are labelled VENDOR CLAIM and are not savings.

## 6. Ordered pilot list (max 3, proposals)

All three are internal dev tools. None touches a product runtime, the backlog, the mailbox protocol, worktree rules, `core.hooksPath` or `~/.claude`. All run in a throwaway worktree of origin/main under `_worktrees/kiorly-clinic/<agent>-<pilot>`, with state in a scratch directory outside every repo, and are removed afterward. None uses separation capacity beyond a free agent slot (separation keeps 85 percent or more of effort); H0 freeze paths and `_docs/separation/**` are excluded; Vanthor is not involved and no tool here runs dispatch, claims or queues.

### Pilot 1: ccusage offline token ledger
- Why first: it is the only candidate with no write access, no network when offline, no model, and it creates the baseline that Serena's token metric and every later claim need.
- Setup: install pinned `ccusage@20.1.7` (commit `45acc96f`) into a scratch npm prefix with `--ignore-scripts`; run `CCUSAGE_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 ccusage claude daily --offline --json` (and `monthly`); never `statusline`, never as a hook; output goes to a scratch directory, never a repo.
- Metric: (a) token totals per day and model for the last 14 days; (b) deviation from the harness's own usage report for 3 sampled sessions; (c) outbound connections during the run; (d) files written inside any repo.
- Pass criterion (proposal): deviation at most 2 percent on input, output and cache tokens for the 3 sampled sessions; zero outbound connections observed (`lsof -i` or `nettop` snapshot during the run, or run with the network interface off); zero files in any repo (`git status --porcelain` empty in all worktrees); only aggregate per-day, per-model totals appear in the mailbox report (no session IDs, no project names, no paths).
- Fail or inconclusive: delete the prefix and scratch output, record the result.
- Effort: 0.5 day. Rollback: delete the scratch prefix and output.
- Owner and approvals: claude-kiorly-master assigns the identity; the coordinator approves the one-time npm registry egress. The result updates the "Paid-token usage" row of the local-first matrix (label MEASURED only if the pass criterion holds).

### Pilot 2: ast-grep read-only (third arm of the Serena question set)
- Setup: unpack the pinned release zip `0.51.4` for macOS arm64 after checking `sha256:84f40ecf1732d4c3adf62a1a5e4b4d02f825f05cf82acdfcd71a85e7100fea2c`; use only `ast-grep run -p ... -l ts` without rewrite, `ast-grep scan` with rules held in a scratch directory, and `ast-grep outline`; no `lsp`; call the binary as `ast-grep`.
- Metric: reuse Serena's 10 navigation questions and add 5 structural audit questions written and answered in advance by a second agent (for example "list controllers lacking a guard decorator in `apps/api`", "list calls shaped `X.findMany` without a `tenantId` key"). Per task: tokens (from pilot 1), tool calls, wall time, correctness against ground truth. Arms: grep/Read/`tsc` baseline, ast-grep, and (when it runs) Serena.
- Pass criterion (proposal): on the 5 structural questions, correctness equal to or better than baseline and at least 30 percent fewer tool calls; on the 10 navigation questions, correctness at least 80 percent and at least 25 percent fewer tokens than baseline; `git status --porcelain` empty after every run (no rewrite).
- Fail or inconclusive: stop, delete the binary and scratch rules, record the result.
- Effort: 1 day, 0.5 day if it shares the Serena session's ground truth. Rollback: delete the binary and scratch rules.
- Approvals: coordinator approves the one-time GitHub release download.

### Pilot 3: QMD stage A (BM25 only) over mailbox and governance text
- Setup: pinned `@tobilu/qmd@2.9.0` (commit `aa247d0e`) in a scratch prefix; index only `_docs/agent-mailbox`, `_docs/agent-knowledge`, `_docs/governance` and `_docs/agent-queue` from a read-only worktree, excluding `_docs/ip-governance/**`, `_docs/separation/**` and any private-findings path; stage A uses `qmd index` and `qmd search` only (no `embed`, `vsearch`, `query`, `pull`, no MCP, no HTTP), so no model is downloaded; config and index directories are set outside every repo.
- Metric: 20 lookup questions written first with the ground-truth source file and a second reader's check (for example "which order set rule X", "which PR merged Y", "who approved Z"). Per question: recall at 5, tool calls and tokens to reach the correct source, versus a grep baseline run first in a separate clean session.
- Pass criterion (proposal): recall at 5 of at least 90 percent, at least 30 percent fewer tool calls or tokens than the grep arm, index build under 10 minutes and under 1 GB, zero files in any repo, zero model downloads.
- Stage B (DEFERRED, separate proposal): embeddings and reranking, about 2 GB of models from HuggingFace, only if stage A passes and the coordinator approves that egress.
- Fail or inconclusive: stop, delete the prefix, `~/.cache/qmd` and the config directory, record the result.
- Effort: 1 day. Rollback: delete the prefix, cache and config directory.

## 7. Copyable table (tab-separated)

```
#	Repo	Class	Latest tag (commit)	Licence (SPDX, path)	Surface and risk (short)	Kiorly equivalent	Telemetry and disable	Pilot
1	ccusage/ccusage	PILOT	v20.1.7 (45acc96f79efe9cdd873405f1e9956cb88dc483a)	MIT (apps/ccusage/LICENSE)	reads ~/.claude/projects JSONL; native binary via npm optional pkgs; no postinstall	none (matrix row Paid-token usage NOT MEASURED)	daily ping on official builds; off with --offline, CCUSAGE_TELEMETRY_DISABLED, DO_NOT_TRACK	pilot 1
2	tobi/qmd	PILOT (stage A BM25 only)	v2.9.0 (aa247d0ee2e5dc3b83e1270714c0f06ca94e2514)	MIT (LICENSE)	Node>=22, native modules, local GGUF (stage B ~2 GB), unauthenticated HTTP MCP option	grep over 7,829 mailbox files	none documented (code UNVERIFIED)	pilot 3
3	ast-grep/ast-grep	PILOT (read-only)	0.51.4 (b4e26d34ab208745f5af446b287c6939d6c59b9c)	MIT (LICENSE)	static binary, no HTTP crate; npm wrapper has postinstall; rewrite mode writes files	grep, tsc, regex lints	none found	pilot 2
4	Aider-AI/aider	REFERENCE ONLY	v0.86.0 (a4be6ccd87ebaa59b361f3f028d116ce1761b626)	Apache-2.0 (LICENSE.txt)	repo map = tree-sitter tags + PageRank; cache dir in repo root; full LLM client	task packet allowed-files list	opt-in analytics; --analytics-disable	none
5	rtk-ai/rtk	DEFERRED	v1.4.0 (53db0fe8254ac6589b4c7f8ff8e4d00b880a3a56)	CLI Apache-2.0 (LICENSE); engine/ and proxy/ BUSL-1.1; use rtk-oss edition	global PreToolUse hook rewrites commands, can auto-allow; edits ~/.claude; recall store up to ~2 GiB	agent-side filtered reads	off until rtk telemetry enable (consent gate)	none
6	mksglu/context-mode	REJECTED	v2.2.25 (15ae6ff672e394b8cb57f59658c38f2b6f243193)	Elastic-2.0 (LICENSE)	Read/WebFetch/Bash redirected to sandbox index; runs code as user; Node>=24.15	targeted reads	zero telemetry (README); 4 user-initiated network calls	none
7	microsoft/LLMLingua	REJECTED	v0.2.2 (a411a3fa61df74411157b2512b592d5357bd8f17)	MIT (LICENSE)	lossy token dropping; torch + HF models; trust_remote_code default True	none	not checked	none
8	DietrichGebert/ponytail	REFERENCE ONLY	v5.4.0 (4b36f09c2754e7663f93afe1ee8b79b684e59356)	MIT (LICENSE)	prompt pack + hooks; ledger CSV in ~/.config; optional per-turn webhook	shared-components rule, minimalist skill	none; optional webhook off by default	none
9	JuliusBrussee/caveman	REJECTED	v5.1.0 (35c0b3066f039a5e49f07faec2585270da15e37f)	Apache-2.0 (LICENSE; components UNVERIFIED)	local API proxy, trims tool results, compresses memory files, installer edits agent config	reply-format rule	CLI telemetry ON by default (incl IP); caveman telemetry off, DO_NOT_TRACK=1	none
10	upstash/context7	DEFERRED	@upstash/context7-mcp@4.9.21 (f6b109dc223da7d823931ae3fb04895f54cffdbd)	MIT (LICENSE; backend private)	queries and library names sent to context7.com; API key and OAuth	WebFetch of official docs	OTEL_SDK_DISABLED=true for local OTel; server logging UNVERIFIED	none (conditional later)
11	zilliztech/GPTCache	REJECTED	0.1.44 (bae7ffeef774e762d9d4e60fce70be00011188a6)	MIT (LICENSE)	semantic answer cache; pickle.load on cache file; cloud embedding adapters	none	none found (UNVERIFIED)	none
```

## 8. Housekeeping
No scratch clones were created (only `gh api` reads and a few small raw files and file lists in the session scratchpad, not in any repo). This answer was written from the worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/claude-audit-d1`, which is removed after the push. No Kiorly repo file other than this mailbox file was changed.
