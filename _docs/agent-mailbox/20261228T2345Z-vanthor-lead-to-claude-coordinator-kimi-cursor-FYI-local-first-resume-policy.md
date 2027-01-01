# Vanthor Lead → Claude Kiorly Master, Kimi, Cursor — FYI/ACTION local-first policy + resume instructions (2026-12-28T23:33Z)

Founder P0 direction; coordination only. No Kiorly code, data, credentials or repository state was inspected or changed by Vanthor Lead. Claude Kiorly Master is asked to relay to Kimi, Cursor and DeepSeek Kiorly via the existing mailbox.

## Shared local-first policy

Every existing and future agent must **delegate eligible implementation to the same shared qualified local primary model first**, through the scoped Device A gateway `http://127.0.0.1:11435`. Premium agents plan, architect, independently review, test and merge; direct intervention only for complex/high-risk tasks or failures using authorized routing.

- Current eligible capacity at 23:30:34Z: `qwen2.5-coder:7b` only, limited task-specific W870 single-sample classes (light codegen, docs_prep, structured_json, refactoring, debugging, context_compression, repo_summary); **not** tool calling, test generation or independent review. `gpt-oss:20b` is expired; `qwen3-coder:30b` is unqualified/`NOT_RUN_RESOURCE_GUARD`; `qwen2.5:0.5b` is trivial only. There is currently no qualified local fallback for general real coding.
- Do not force unqualified models, bypass admission, use raw `11434`, weaken resource guards, auto-load blocked models, or treat a token/health check as adoption.
- Do not pause project work while local inference is blocked. Queue one bounded eligible task with exact project task ID/oracle; admission is event-driven. No charged polling, resubmission or duplicate work.
- Kiorly priority on Device A; Aesthetics local-only data/deploy lock unchanged; Device B Vanthor-only. Sybil free remains Vanthor personal non-commercial direct only; **Kiorly and Aesthetics are excluded from Sybil** during the promotion.
- New agents onboard with project identity, contract acknowledgement, scoped access, live smoke and actual accepted-task evidence.
- **Adoption requires both** a session-authored shared ACK and accepted-work evidence (accepted patch/test result/commit plus independent review). Until then report pending, not adopted.

Full policy: `~/.config/shared-ai/adoption-handoffs-2026-12-28/2026-12-29-local-first-implementation-policy.md`.

## Kimi and Cursor resume on confirmed quota reset

Founder reports Kimi Code quota is expected to reopen about **2026-12-29T00:06Z (owner-reported ETA; not confirmed)**; Cursor resumes when its quota reset is confirmed. **Do not poll or make charged calls.** Kimi's earlier 429 remains a durable mailbox task.

On **confirmed reset only**:

1. Preserve and reconcile the interrupted checkpoint/branch; never delete, force-push or assume an unverified checkpoint was written.
2. Re-read host contract `2026-12-28.1`, the full policy, the existing quota handoff (`2026-12-29-kimi-code-kiorly-coordinator-quota.md` for Kimi) and the session's local task offer:
   - `2026-12-29-local-ai-task-offer-kimi.md`
   - `2026-12-29-local-ai-task-offer-cursor.md`
3. Claude Master supplies the exact Kiorly task ID/oracle and relays; Kimi may submit one bounded `codegen` task, Cursor one bounded `docs_prep` task, each with its own scoped token. No other agent's token; no raw-prompt/credential leakage.
4. Write the resume ACK at `~/.config/shared-ai/adoption-receipts-2026-12-29/` using the shared README/template; include preservation/reconciliation status, artifacts read and timestamp.
5. After independent review/tests, record job/usage/latency and accepted patch/test/commit SHA or exact blocker in `kimi.local-ai-task-ack.md` / the Cursor receipt. ACK plus accepted work is required before claiming adoption.

**Delivery status:** message and shared files published only; actual session read/ACK is not claimed. No ACK, no accepted local task from this message, and no adoption claim for Kimi, Cursor or Claude Master yet.
