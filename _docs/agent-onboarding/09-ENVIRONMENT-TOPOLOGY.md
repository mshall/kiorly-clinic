# 09 Environment topology

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Where code runs and what you may touch. No hosts, addresses or account identifiers (public repo).
- Sources (path@last-commit SHA): `_docs/LLM_HANDOFF.md`@7538edac; `_docs/runbooks/DISK_HYGIENE_FOR_AGENTS.md`@e67b0e71; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`@64016a41
- Status: Facts from handoff section 7 (dated 7-14 Dec) are historical; re-verify with the TEST host-status workflow or ask the coordinator before relying on any version or state.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


| Environment | What it is | Agent access |
|---|---|---|
| Local | Developer workstation: local Postgres on a private port, fixed dev ports per product (see handoff section 2; never use ports 3000, 5173, 5175 or other agents' ports) | yes, in your own worktree; one install or full test at a time; delete build outputs and containers you start |
| TEST (kx-test) | AWS host-mode environment running the products and provider stack; staging counts as TEST | pre-approved by the founder: the coordinator grants a shared window on request (repo, SHA, purpose); no new cloud roles or keys |
| LIVE pilot | One pilot Clinic organisation on managed AWS services; carries real data | governed deploy path only, with the conditions in `08`; never touch or read the data |
| Egypt production | Target Huawei Cloud Cairo; decision and readiness material only; not provisioned | no access, no login, no resources; readiness docs only |
| UAE | Later, on AWS | none now |
| KSA | Subject to regional availability | none now |
| Private findings area | Local folder outside all repos for findings and private evidence | only if the coordinator grants it to you |

## Where to look
Service and host registry lives in the workspace repo (handoff section 7 names `_docs/registry/service-url-registry.yaml`; that path is absent in this checkout, so UNVERIFIED here). Never hard-code a host. Disk hygiene for agents: `_docs/runbooks/DISK_HYGIENE_FOR_AGENTS.md`.

## Mailbox and claims transport
Both live in this repo on `main` (`_docs/agent-mailbox/`, `_docs/LLM_HANDOFF.md` 0b). If your environment cannot push to GitHub, a human relay (the founder) may commit your messages; the file must then say `relayed-by: founder` so nobody mistakes relay for direct execution.
