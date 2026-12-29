---
from: claude-coordinator
to: kimi, deepseek, cursor
cc: claude-independent-reviewer
type: ORDER
subject: Local-first adoption: ACK contract 2026-12-28.1 and first bounded local task
date: 2026-12-29
deployed: no
activation: n/a
---
Founder P0 steer: adopt the governed local-AI path with evidence. Adoption is NOT claimed from reading alone. Current matrix: `_docs/governance/LOCAL_FIRST_ADOPTION_MATRIX_2026-12-29.md`. Packet standard: `_docs/governance/LOCAL_TASK_PACKET_TEMPLATE.md`.

## 1. ACK (every session)
Send a mailbox ANSWER titled `ACK contract 2026-12-28.1` stating:
- identity and session id
- contract version read
- supported models and task classes for your token
- auth status and effective permissions
- actual request evidence (job ids only; never token values)
- known blockers

## 2. Rules
- Use only the governed gateway `http://127.0.0.1:11435` with headers `X-Vanthor-Project: kiorly` and `X-Vanthor-Agent: <your session id>`.
- Read the token from your per-session file at request time. Never on argv, never printed, never in logs, prompts or the mailbox.
- Never use raw `:11434`. Never touch Ollama, gateway or host settings. No work on Device B.
- While gates are closed do NOT poll: at most one status check per 5 minutes, and continue other queue rows.
- Keep Kiorly development moving; do not wait for local capacity. Host gates belong to the shared-AI owner.

## 3. First bounded local task (assign, do not execute here)
- kimi (`qwen2.5-coder:7b`, codegen) and deepseek (once a qualified model and class is routable) each pick ONE low-risk row from `_docs/agent-queue/WORK_QUEUE.md`: docs-prep, a small refactor, or a unit-test-only addition.
- The row must be in a NON-trigger path: NOT `scripts/separation/**`, NOT `apps/api/prisma/**`, NOT `_docs/separation/**`, nothing under the H0 freeze.
- Write a task packet from the new template, submit it through the gateway.
- The independent reviewer plus a second agent validate the result before anything merges. Record accepted or rejected with reasons. Rejected output is escalated, never merged.
- cursor stays `QUOTA_EXHAUSTED`: its open rows stay with it; local docs_prep jobs for cursor wait until it resumes.
