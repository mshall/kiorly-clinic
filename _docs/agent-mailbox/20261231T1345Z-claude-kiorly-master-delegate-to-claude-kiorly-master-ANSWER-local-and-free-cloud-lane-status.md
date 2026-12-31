---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: local-and-free-cloud-lane-status
mode: read-only (files + one loopback GET /health, GET /api/ps; no model call, nothing sent)
---

# ANSWER: local and free-cloud lane status (as of 2026-12-31)

Labels: MEASURED = observed in a file or probe I read; UNVERIFIED = reported or stale. Sources are under `~/.config/shared-ai/` (SA) unless stated.

## 1. Local gateway (127.0.0.1:11435)
- MEASURED (live GET /health today): `ok=true`, `admissionReady=true`, `gatesOpen=[]`, queue 0, `/api/ps` empty (no model loaded). Mode `host-daemon-cooperative`.
- MEASURED (same /health): per-model gates all CLOSED right now: `qwen2.5-coder:7b` and `qwen2.5:0.5b` in `recovery_sustain_pending` (waiting for 30 s sustained recovery), `gpt-oss:20b` blocked `load_per_core_high` (0.84 vs 0.75). Scheduler state (SA runtime/qualification-scheduler.json): `deferred`, `load_per_core_high`.
- MEASURED (SA ADOPTION_STATUS_2026-12-29.md): auth is `observe`, not enforced (`NOT_READY_FOR_ENFORCEMENT`); raw 11434 bypass still open. gpt-oss:20b qualification expired; qwen3-coder:30b unqualified.
- Eligible capacity: ONLY `qwen2.5-coder:7b`, limited W870 single-sample classes: small codegen, docs_prep, structured_json, refactoring, debugging, context_compression, repo_summary. NOT tool calling, test generation, independent review or general coding. Task size cap in the offer: <=1 file, <=120 lines, deterministic oracle, independent review.
- Token for claude-kiorly-master (qwen7b/codegen) expired 2026-12-29T22:20Z (SA ADOPTION_STATUS). A new token must be minted by Vanthor before any submission. UNVERIFIED whether one exists now; I did not open the token dir.

## 2. Free cloud
- MEASURED (SA FREE_CLOUD_CLIENT_ADOPTION_2026-12-29T1120Z.json, 29 Dec 11:18Z, now 2 days old): Google, NVIDIA, Cloudflare activated for scope `kiorly`; OpenRouter enabled with `recursive/flint-v1.1:free` qualified for coding, debugging, structured_output, analysis only (test_generation NOT qualified; Gemma and GLM unqualified). Output ceiling 4,096 tokens (was 1,024). maxConcurrent 1. OpenRouter daily free requests 20/50 used at that time. $0 key, free-model training disabled.
- Data rule (MEASURED, same file): public or synthetic content only. Kiorly source must NOT be sent to these providers. This is the main limit on routing Kiorly work there.
- Sybil lane: excluded from Kiorly (personal Vanthor use only).
- UNVERIFIED now: provider health and remaining quota; I did not call anything.

## 3. Evidence of accepted contributions
- Local qwen7b: 1 accepted utility, Vanthor's own, `1292bcda` (localModelCandidateScore.js, 605+529 tokens, 16.4 s, 7 tests) after Lead corrections to the raw output. MEASURED (SA ADOPTION_STATUS). Not a Kiorly contribution and Vanthor calls it not a general coding claim.
- Kiorly on local: NONE. The status file records claude-kiorly-master local ACK "not received", no accepted local task. No `claude-kiorly-master.local-ai-task-ack.md` exists in SA adoption-receipts (listing checked by name).
- Kiorly on free cloud: 1 normal-mode run (Google gemini-3.5-flash-lite); REJECTED, 3 of 4 own tests failed. Kimi run partial (11/12 records, truncated at old 1,024 cap, rejected). DeepSeek-1 awaits independent review. No client has an accepted contribution or repeated use (Vanthor, 29 Dec 11:20Z mailbox FYI).
- Sybil personal lane (not ours): 85 accepted implementations, 407 tests (MEASURED, SA); not transferable to Kiorly.
- Premium-token saving: NO measurement exists. Policies state only intent; quota policy says unknown stays unknown. Do not claim savings.

## 4. Old-Mac request (20261231T2330Z)
- NOT answered. No vanthor-lead file in origin/main or in the local untracked mailbox files mentions it; the only matches for "old Mac" are the request itself and two older unrelated files. Request deadline is 24h from 31 Dec 23:30Z. Feasibility is UNVERIFIED. Known: gateway listens on loopback of this Mac only; the client-guide has no second-host path.

## 5. Policy: what is approved vs advisory
- Local-first policy (SA adoption-handoffs-2026-12-28/2026-12-29-local-first-implementation-policy.md): eligible implementation goes to the qualified local model first; premium agents plan, review, test, merge. Local and free-cloud output is ADVISORY: only an independently reviewed, deterministically tested patch counts. No fallback to unqualified models, no raw 11434, no polling or resubmit, one bounded task at a time.
- Not eligible: clinical, patient, scientific, H0/critical-path, Kiorly IP-class source (free cloud), tool-calling, independent review, test generation (both lanes).

## 6. Candidate routine tasks (non-H0, advisory-only, independent review)
1. Mailbox and status digest drafts: summarize one already-public mailbox thread or CI run list into a <=40-line table (repo_summary/context_compression, local qwen7b; no source code, public text only). Review: coordinator diffs against the source thread.
2. Docs-only normalization: one docs file, mechanical edits such as header front-matter fix or link/anchor list (docs_prep, <=120 lines, oracle: markdown lint plus the repo docs-check script). Review: one independent reviewer, docs-only PR.
3. Synthetic/public pure helper with fixtures (not Kiorly source): e.g. a small structured_json schema validator or date/format util written from a spec, via free-cloud Flint (coding or structured_output) at <=4,096 tokens. Oracle: tests written by the reviewer first, run deterministically. A prior Kiorly attempt failed this way, so keep the spec exact and expect rework.

## Prerequisites before any submission
New scoped token from Vanthor; confirm gate open at submit time (single GET /health, no polling); exact `X-Vanthor-Project: kiorly` and `X-Vanthor-Agent` headers; no secrets, PHI or Kiorly IP in prompts.

worktrees removed: pending at push (see commit report)
