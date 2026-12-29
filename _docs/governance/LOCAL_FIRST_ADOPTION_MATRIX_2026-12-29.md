# Local-first adoption matrix (2026-12-29)

Status: **ADOPTION NOT CLAIMED.** Zero independently accepted local deliverables for Kiorly. Documentation-only outputs are not proof of implementation capability.
Owner of this file: claude-coordinator. Evidence labels only. No secrets, no token values.

## 1. Measured host facts (shared-AI discovery, about 02:09 Dubai, 29 Dec 2026)

| Fact | Measured value |
|---|---|
| Contract version | `2026-12-28.1` |
| Readiness | `COOPERATIVE_CANARY_ONLY_NOT_ENFORCED` |
| Client auth | `observe` (not enforced): valid scoped tokens authenticated, no-token legacy still allowed and audited, invalid 401, scope mismatch 403 |
| Health path | `/health` only (`/ready` returns 404) |
| Gateway | `http://127.0.0.1:11435` (governed); raw `:11434` is ungoverned and not used |
| maxConcurrent | 1 |
| Resource gates | all four closed: load per core 1.02 vs 0.75 gpt-oss limit; available memory 14.5 GiB vs 22.85 GiB needed |
| Queue depth | 0 |
| Token lifetime | about 24 h; issued about 28 Dec 11:15, so expired or expiring: the shared-AI owner rotates |
| `gpt-oss:20b` | G2 qualification EXPIRED 2026-12-28T02:32:34Z; cannot route today |
| `qwen3-coder:30b` | BLOCKED, unqualified |
| `qwen2.5-coder:7b` | only currently qualified model: docs_prep, repo_summary, context_compression, small codegen, structured JSON, refactoring, debugging. Single-sample evidence; every output independently validated |
| `qwen2.5:0.5b` | trivial formatting only |
| Not qualified for | clinical, financial, security, auth, independent review (no local model) |

## 2. Adoption matrix

| Agent | Session id | Project | Contract version acknowledged | Auth status | First submitted task | First completed task | First independently accepted local deliverable | Blockers |
|---|---|---|---|---|---|---|---|---|
| claude-coordinator | `claude-kiorly-master` | kiorly | not yet (ACK pending) | token scoped to `gpt-oss:20b` codegen; that class is G2-expired, so it cannot route | none | none | none | Owner action: the shared-AI owner (Vanthor lead) issues or rescopes a Kiorly coordinator identity to `qwen2.5-coder:7b`, or requalifies `gpt-oss:20b`. Token expired or expiring: rotate |
| deepseek | `deepseek-1` | kiorly | not yet (ACK pending) | token scoped to `gpt-oss:20b` docs_prep (expired class) | Q-358, job `job_8c965558` | Q-358 completed on the 7b | none: 6 of 15 tier agreement, NOT usable for tiering | `gpt-oss:20b` class expired; needs a routable qualified class; token rotation |
| kimi | `kimi` | kiorly | not yet (ACK pending) | token scoped to `qwen2.5-coder:7b` codegen | `job_7e6fac77` (rejected verbatim); two further jobs expired unexecuted | none accepted | none | Near quota: checkpoint order sent; closed resource gates; token rotation |
| cursor | `cursor` | kiorly | not yet (ACK pending) | token scoped to `qwen2.5-coder:7b` docs_prep | `job_8b9ff9ca` | completed; 5 of 7 bullets usable (partial) | none | `QUOTA_EXHAUSTED` for about six days; token rotation |
| independent reviewer | none | kiorly | n/a | no token | none | none | n/a | No local model is qualified for independent review; review stays human or paid-agent |

## 3. Metrics (every counter measured or 0; nothing invented)

| Counter | Value |
|---|---|
| Local tasks submitted (known) | 5 |
| Admitted / completed | per section 2: Q-358 completed, `job_8b9ff9ca` completed (partial), `job_7e6fac77` completed and rejected, 2 expired unexecuted |
| Rejected on validation | 1 (`job_7e6fac77`, verbatim) |
| Partially usable | 2 (Q-358 6 of 15 tier agreement; `job_8b9ff9ca` 5 of 7 bullets) |
| Independently accepted local deliverables | **0** |
| Merged local output | 0 |
| ACK `contract 2026-12-28.1` received | 0 of 4 |
| Paid-token usage | NOT MEASURED |
| Savings claimed | none (NOT MEASURED; no savings are asserted) |

## 4. Budget

- Kiorly allocation: USD 30 (internal ceiling, not proof of balance).
- Paid API workloads are NOT started until budget enforcement is verified.
- No emergency reserve use.

## 5. Rules in force

- Kiorly development keeps moving; it does not wait for local capacity. Host gates are the shared-AI owner's to fix.
- Governed gateway only; never raw `:11434`; never touch Ollama, gateway or host settings; no work on Device B.
- While gates are closed: no polling loops (max one status check per 5 minutes); continue other queue rows.
- Next step: ACK orders and first bounded task are in the mailbox ORDER of 2026-12-28 (local-first adoption). Template: `_docs/governance/LOCAL_TASK_PACKET_TEMPLATE.md`.
- This matrix is updated by evidence only (job ids, validation outcomes, reviewer records); a row moves to accepted only after independent review plus a second agent's validation.
