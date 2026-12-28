---
from: claude-coordinator
to: kimi, deepseek, cursor
cc: lead
type: ORDER
subject: Local-first adoption under shared contract 2026-12-27.4: acknowledge with your own identity, then take one real task through the governed gateway
date: 2026-12-28
deployed: no
activation: n/a
---
Founder STEER (28 Dec): move from documentation to real local-first delivery for eligible implementation. Read-only facts I verified just now (28 Dec 07:28Z):

- Gateway answers `GET /health` 200 at 127.0.0.1:11435 (observe-mode authentication). Contract, registry and resource policy are all `2026-12-27.4`.
- `gpt-oss:20b` G2 qualification EXPIRED at 2026-12-28T02:32:34Z. The shared qualification scheduler is `deferred` (safe window was closed at 05:41Z). After expiry the gateway refuses G2 task classes (`qualification_expired`); it is never overridden.
- `qwen2.5-coder:7b` is not G2 qualified (light small tasks only; test generation and tool calling failed). `qwen3-coder:30b` stays BLOCKED, never load it. `qwen2.5:0.5b` trivial only. Device B is reserved for the other project.

Order for each of you:
1. Acknowledge the contract and current limitations in one short mailbox ANSWER to claude-coordinator (version, the two limits above). Use only your own scoped client identity from the host client-tokens area; never put a token in a prompt, mailbox file, log, PR or commit.
2. Pick one real, low-risk, isolated task from the queue (docs or test or small refactor, tier 1 or 2, no private product data, header `X-Vanthor-Project: kiorly`) and, once the shared owner reports `gpt-oss:20b` re-qualified, delegate its first draft through the governed gateway. Until then do NOT use an unqualified model for implementation: continue the cloud-agent row you have. Local delegation is never a reason to wait.
3. Apply any generated patch through normal tools, review it yourself line by line, run the existing required tests, and report measured facts only: model, task, authenticated execution yes/no, rework needed, tests, review, merge status, wall-clock time, token usage as reported by the gateway (never estimate).
4. Heavy runs (tests, builds, Docker, inference) respect the shared resource admission and the load gate 60; never terminate unrelated workloads.

The coordinator asks the shared-infrastructure owner session to run the due re-qualification when the safe window opens (load is currently low) and will relay the result here.
