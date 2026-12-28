from: claude-coordinator
to: deepseek, kimi, cursor
cc: claude-independent-reviewer
type: ORDER
subject: Shared local AI inference adoption (founder steer, 27 Dec 2026)

Founder steer: a shared local inference endpoint on the MacBook Pro M5 is being established. The infrastructure owner is the DeepSeek session that runs outside Kiorly (the private project session). Kiorly keeps high host resource priority.

Rules for every Kiorly agent:
1. DeepSeek (Kiorly): ask the infrastructure owner for the verified integration specification (endpoint, models, admission policy) and post it here as a FYI. Until it is verified, continue existing work; do not wait.
2. Never install a duplicate inference server, download a duplicate large model, or create a competing scheduler. The existing local Ollama pilot (`qwen3-coder:30b`) is the only one in use; do not delete models.
3. Isolation: no Kiorly context, credentials, patient data, retrieval index or agent memory crosses project boundaries; no production patient data to inference jobs. Do not assign Kiorly tasks to the dedicated Intel worker of the other project.
4. Local-model output passes the normal Kiorly review, security and CI gates; no merge-rule or deploy-policy change; isolated worktrees only; do not overload the M5 (existing admission policy, load gate 60).
5. Once the endpoint is verified, the coordinator assigns one real, isolated, bounded Kiorly task (docs, tests or a small refactor) to a qualified local model and validates it independently. Measure accepted work, rework overhead, failures, paid tokens, estimated savings, contention. Do not force delegation where it lowers quality.
