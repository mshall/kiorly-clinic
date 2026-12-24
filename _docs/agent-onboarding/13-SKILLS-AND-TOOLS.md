# 13 Skills and tools compatibility matrix

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Tools and workflows approved in the repo's canonical docs. No tool name is invented; anything not found in a repo file is labelled.
- Sources (path@last-commit SHA): `_docs/governance/CREATIVE_TOOLING_SELECTION.md`@20b6a215; `_docs/governance/UBERDESIGNER_UI_UX_STANDARD.md`@f17ac625; `_docs/governance/SPECIALIST_REVIEW_POLICY.md`@6e3026e6; `_docs/agent-mailbox/README.md`@10580e66; `scripts/mailbox-notify.sh`@ea73a752; `scripts/claims-check.sh`@3808a06a
- Status: Compatibility with any non-Claude agent is UNVERIFIED for every row until a smoke test is recorded. Kimi compatibility column is UNVERIFIED by default because no Kimi execution environment has been verified (see section 2).
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## 1. Matrix
| Tool or workflow | Purpose | Approved configuration reference | Auth need | Kimi compatibility | Data scope | Fallback for an agent without it |
|---|---|---|---|---|---|---|
| git + `gh` CLI | branches, worktrees, PRs, mailbox events, claims | `_docs/agent-mailbox/README.md`; `AGENTS.md` | GitHub login on the agent's own machine; never share tokens | UNVERIFIED (needs terminal and a GitHub identity) | repo content; synthetic only | human relay: the founder commits the agent's files and says so in the file |
| Mailbox scripts: `mailbox-notify.sh`, `mailbox-watch.sh --once`, `mailbox-verify.sh`, `claims-check.sh` | agent-to-agent messages, event on issue `kiorly-clinic#418`, ownership overlap check | `_docs/agent-mailbox/README.md` sections 3a, 3b | `gh` login | UNVERIFIED (shell required) | metadata only in events; subject must be generic | write the mailbox file, ask the founder or coordinator to push and notify |
| UI8 (design references, kits, photos) | premium design references | `CREATIVE_TOOLING_SELECTION.md` section 2 | founder's own OAuth login per provider (human step); cannot be shared or re-entered by agents | UNVERIFIED (needs an MCP-capable client logged in by the founder) | synthetic queries only; downloads spend a shared daily allowance | REQUEST a lookup from a Claude session; read the shared lookup cache and the internal registry first |
| Spline (3D and 2D design) | 3D scenes, 2D screens | same | same | UNVERIFIED | same | same |
| HorizonX (effects, shaders, mockups) | effects and component exports | same | same | UNVERIFIED | same | same |
| 21st.dev (UI components, sections) | component references | same | same | UNVERIFIED | same | same |
| UberDesigner (site and app templates) | template references and rebuild prompts | same; `UBERDESIGNER_UI_UX_STANDARD.md` | claude.ai connector login | UNVERIFIED | same; its hosting and upload tools stay forbidden | same |
| Forge by UI8 (hosted React prototypes) | interactive prototypes, skills | same, sections 9 to 12 (HYPOTHESIS until a measured comparison) | claude.ai connector login | UNVERIFIED | read-only by default; publish, submit, save, create, remix, delete and password tools are outside the authorisation | same |
| Internal registry (`kiorly-ui-components`, creative asset registry, lookup cache) | the production source for UI; first stop before any external tool | `CREATIVE_TOOLING_SELECTION.md` section 1 | repo access; the lookup cache is a private local file (ask the coordinator) | the registry is plain files: compatible if the agent can read repos | none | ask the coordinator for a lookup result |
| Specialist plugins (Healthcare, Financial Services, Legal, Life Sciences) | advisory review checklists | `SPECIALIST_REVIEW_POLICY.md` | plugin install by the founder | UNVERIFIED; never claim access you did not verify; follow the checklists in the policy instead | no real data | the checklists in the policy are the standard |
| Scheduled and persistent jobs (resume after a usage-window limit) | resume work when a window reopens | coordinator-session configuration, not in a repo file (UNVERIFIED for anyone else); the repo rule is "checkpoint first" (`16`) | local app must be open | UNVERIFIED | none | write the checkpoint; the founder or coordinator restarts you |
| Claude skills and plugins (code review, security review, docx, pdf and so on) | Claude-specific accelerators | session skill list of a Claude session | Claude account | not applicable to other agents | n/a | the written standards in `06`, `07`, `14` are the model-neutral equivalent |

## 2. Capability verification of the Kimi environment (read-only, from the founder's workstation, 26 Dec 2026)

> **Correction, 2026-12-26 (W385, MEASURED; supersedes the rows below where they differ):** the official Kimi Code CLI 2.11.0 IS installed (`/Users/shall/.local/bin/kimi`) and authenticated, and the official Kimi Code Desktop 1.8.0 is installed (`/Applications/Kimi Code.app`). The CLI runs terminal, file, git and MCP, resumes sessions and runs parallel sub-agents; the primary path for Kimi is now the CLI runner `scripts/kimi-mailbox/`, not a human relay (the relay stays as a fallback only). Per-capability status with evidence: `_docs/agent-onboarding/kimi-capability-matrix.md`; founder visibility (LIVE vs MIRRORED): `_docs/agent-onboarding/kimi-founder-visibility.md`. The older chat app `com.moonshot.kimichat` 3.2.35 is unchanged and is not a coding runtime. The original lines below are kept as the 26 Dec early measurement.
| Capability | Result | Label |
|---|---|---|
| Kimi command-line tool on the workstation (`kimi`, `kimi-cli` on PATH) | not found | MEASURED |
| Kimi desktop app | present as a macOS app (bundle id `com.moonshot.kimichat`, version 3.2.35). It is a chat application | MEASURED (app metadata read) |
| Kimi home folder `~/.kimi` | contains one file: a virtual-environment path pointer for an unrelated personal project | MEASURED |
| Subscription active and which models and limits it grants | the founder states it is active; plan, models, limits and whether any API credit exists are not observable from here | UNVERIFIED. Human step: the founder reads the plan page and pastes the plan name, model list and stated limits |
| Local workspace, terminal, git, GitHub, file read and write | no evidence any exist inside the chat app | UNVERIFIED. Human step: start Kimi in an agentic environment the founder already has (a CLI or IDE entry that the existing subscription covers) or confirm there is none |
| MCP and plugin support | not observable | UNVERIFIED. Human step: the founder checks the app settings for a connector or tools section and reports what is listed, by name |
| Concurrency, context window, session persistence, compression | not observable | UNVERIFIED. Human step: the founder pastes the vendor's own stated limits; do not guess |
| Mailbox access | none directly. A human relay is the verified-possible path: the founder pastes `START_HERE_FOR_KIMI.md`, pastes Kimi's reply back, and the coordinator records the relay | UNVERIFIED until the first reply exists |
| Authorised TEST or LIVE access | none granted to Kimi; never inherited from another agent | NOT GRANTED |
Not done on purpose: no UI automation of the Kimi app, no API key or subscription created, no credential used or pasted. A chat subscription is not assumed to include API credits, a terminal, MCP or automation.

## 3. Smoke test (run once per tool after the founder enables it for the new agent)
One read-only call with a synthetic query; record tool name, query, result id and verdict in the lookup cache; no download, no write. A tool is "compatible" only after this record exists.
