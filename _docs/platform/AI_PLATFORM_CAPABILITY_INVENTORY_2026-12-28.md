# AI platform: existing capability inventory and smallest additive design (2026-12-28)

Author: claude (inventory session). Scope: read-only audit, zero API spend, no new code. Evidence label for every row below is CODE-READ at the pinned SHA unless a test file is named (then the test's existence is stated, not that it was run by this audit). Nothing here is DEPLOYED or VERIFIED at runtime.

## 0. Inputs and constraints (from the founder activation)

- Promotional Claude API credit, provisional allocation USD 30 for the Kiorly platform; auto-reload OFF; no purchases; no financial commitment.
- Hard budget enforcement is required, including under concurrent requests.
- Separate workspace-level API credentials; no secret in repos, logs or prompts.
- No patient data to external AI providers; synthetic data only; no autonomous clinical decisions.
- Local models first; no runtime dependency on any other organisation's gateway.
- Flags: AI features are founder-gated (see 3.7); this design adds no flag value flip.

Pinned revisions read (`git grep` / `git show` on `origin/main`, never a working tree):

| Repo | origin/main | Checkout used (read-only, shared object store) |
|---|---|---|
| Clinic (`kiorly-clinic`) | `d0c10223c` | `kiorly-clinics-management` |
| `kiorly-marketplace` | `1a408582` | `kiorly-marketplace` |
| `kiorly-backend-components` (bc) | `4a3a3a0` | a worktree of the same repo (no top-level checkout exists) |
| `kiorly-ui-components` | `2f2ad35` | `kiorly-ui-components` |
| `kiorly-workspace` | `2bfc08f4` | a worktree of the same repo |
| `kiorly-provider-services` | `c1063c6` | a worktree of the same repo |

Not covered: every other product repo (pharmacy, lab, radiology, dental, account, mobile, and the rest) is UNVERIFIED for AI code. The shared host inference contract was read from the client guide only (no token files, no runtime call).

## 1. Capability inventory

Status vocabulary: BUILT (code exists), FIXTURE_TESTED (code plus a test file in the tree), PARTIAL, ABSENT, UNVERIFIED.

### 1.1 Gateway and provider abstraction

| Capability | Path (repo) | Status | Reuse opportunity | Gaps |
|---|---|---|---|---|
| Provider interface (OpenAI chat shape: messages, tools, temperature, maxTokens) | `apps/api/src/providers/ai/ai-provider.interface.ts` (Clinic) | BUILT | Base for the contract; extend with optional `usage`, `modelId`, `requestId` (backward compatible) | Result carries no token usage, no cost, no provider request id; no cache fields; shape is OpenAI-only (no system-as-parameter, no cache hints) |
| Provider registry (one key: `openai-compatible`) | `.../ai-provider.registry.ts` (Clinic) | BUILT | Add `claude` and `local` keys here or in bc | Static map, no per-tenant or per-country allow-list |
| OpenAI-compatible adapter (`POST {baseUrl}/chat/completions`, works for vLLM and Ollama shims) | `.../openai-compatible.ai-provider.ts` (Clinic) | BUILT | The local-model adapter already exists; only needs usage mapping and a timeout | No timeout, no retry, no usage capture, errors truncate body only |
| Gateway entry (consent check, then runtime) | `.../ai-gateway.service.ts` (Clinic) | BUILT | Single entry point to keep; wrap, do not fork | `tenantId` is nullable (null returns null silently); consent only when a patient id is supplied; no budget, no audit, no workflow name |
| Runtime resolver (flag `ai_assistant`, market `providerConfig.ai`, secret ref) | `.../ai-runtime.service.ts` (Clinic) | BUILT | Becomes the country/tenant config resolver | Default base URL and model are a hosted OpenAI endpoint (`DEFAULT_BASE`, `gpt-4o-mini`): a non-local default |
| Market AI config parser | `.../ai-market-config.ts` plus `ai-market-config.node.test.ts` (Clinic) | FIXTURE_TESTED | Add `allowedProviders`, `dataResidency`, `budget`, `workflows` fields | Fields today: key, enabled, baseUrl, model, secretRef, promptVersion only |
| Secret resolver (`env:NAME`, Secrets Manager ref, 60 s cache) | `.../ai-secret-resolver.ts` (Clinic) | BUILT | Reuse for the separate workspace-level Claude key (one secretRef per environment) | Falls back to `AI_API_KEY` / `OPENAI_API_KEY` env when no ref (must not apply to the Claude key) |
| Market PHI redaction patterns (EG, AE) | `.../market-ai-redaction.ts` (Clinic) | BUILT | Country-aware redaction already keyed by market | Regex name pattern is heuristic; two markets only |
| Second gateway (classify and summarise, `fake` / `openai-eu`, `AiUsage` row, daily quota, grounding check) | `apps/api/src/ai-gateway/ai-gateway.service.ts`, `ai.dto.ts` (Marketplace) | BUILT (`apps/api/test/ai.int.spec.ts` exists) | Narrate-and-ground pattern (`narrativeIsGrounded`) is reusable | Duplicate of the Clinic gateway concept; own provider interface; OpenAI EU only |
| Assistant model port (`AssistantModel.step`, JSON-schema constrained `ModelStep`, validator) | `apps/api/src/assistant/assistant.model.port.ts` (Marketplace) | FIXTURE_TESTED (`assistant.model.unit.spec.ts`) | Structured-output validation pattern for any task | Port is booking-specific (tools, intents) |
| Model implementations: mock, fixture replay (JSONL), OpenAI-compatible (real, gated) | `apps/api/src/assistant/model/*.ts` (Marketplace) | FIXTURE_TESTED | Mock and fixture modes are the CI-safe default pattern | Real model reads `process.env` directly (`ASSISTANT_API_KEY`) instead of a secret resolver |
| Fallback chain (primary, secondary, per-model circuit breaker, 8 s timeout, deterministic last link) | `apps/api/src/assistant/model/fallback.chain.ts` (Marketplace) | FIXTURE_TESTED (`assistant-fallback-retry.unit.spec.ts`) | Reuse for local-first then Claude then deterministic | Chain is per-process memory; breaker state not shared |
| Review-comment AI moderation port (no-op default, flag OFF, class AI) | `apps/api/src/feedback/ai-moderation.ts` (Marketplace) | BUILT (no-op) | Example consumer that must go through the gateway | No real adapter |
| Recommendation narrative (`mock` default, `real` needs locked flag, aggregate-only assertion) | `apps/api/src/growth/recommendations/ai-summary.service.ts` plus `ai-summary.unit.spec.ts` (Marketplace) | FIXTURE_TESTED | Aggregate-only assertion is the model for "no person-level data" | Own env keys (`RECOMMENDATION_MODEL_*`) |
| Integration registry entries `LLM_AI_GATEWAY`, recommendation model (env contract, go-live runbook anchor, `NH-LLM` needs-human) | `src/common/providers/integration-registry.ts`, `problems.ts`, `config.ts` (bc) | BUILT | Add one `LLM_CLAUDE` entry with the same shape | Only `fake` and `openai-eu` are valid `AI_PROVIDER` values |
| Outbound HTTP wrapper | `src/common/outbound-http.ts` (bc, consumed by Marketplace) | BUILT | Use for the Claude adapter (egress policy in one place) | Not read in detail by this audit |
| Claude / Anthropic adapter | all six repos | ABSENT | New | `git grep` for `anthropic` and `claude-` models found no adapter in code (only docs and agent prose) |
| Local-model adapter for product runtime | all six repos | PARTIAL | OpenAI-compatible adapter (Clinic) pointed at a self-hosted vLLM or Ollama base URL | No documented per-market local deployment; no product points at a local base URL today |
| Speech-to-text for scribe | `apps/api/src/clinic-ai/scribe-stt.provider.ts` (Clinic) | PARTIAL (deterministic stub; real provider only named in a comment) | Keep outside the LLM interface (audio, not chat) | `AI_SCRIBE_STT_PROVIDER` read from `process.env` |
| ui-components, provider-services | `kiorly-ui-components`, `kiorly-provider-services` | ABSENT (no AI code; only screenshots and unrelated matches) | None | None |

### 1.2 Model registry, prompt registry, routing

| Capability | Path (repo) | Status | Reuse opportunity | Gaps |
|---|---|---|---|---|
| Model registry (approved models per agent) | `platform/engines/ai-orchestration.ts` (`AgentRegistry`, `authorize`) (workspace) | FIXTURE_TESTED (E42 engine, `platform/test/`) | Reference contract: "product gateways call `authorize` before any model call" | Contract only: no Kiorly gateway calls it today (CODE-READ: no import in Clinic or Marketplace gateway paths) |
| Host model registry for local inference | host file `model-registry.json` (read via client guide) | UNVERIFIED for product use | Source of truth for which local models are qualified, at development and CI time | Host-level, loopback only, not a product runtime service |
| Prompt registry (versioned templates, manifest, role hints, assembler) | `apps/api/src/assistant/prompts/v1/manifest.json`, `prompt-assembler.ts` (Clinic) | BUILT | Pattern for `promptId` + `version`; `promptVersion` already travels in market config | Booking and assistant prompts only; no content hash recorded per call; no registry for other workflows |
| Marketplace prompt constants (`PROMPT_VERSION = 'nav-v1'`, static system prompt for cacheability) | `ai-gateway.service.ts`, `model/openai-compat.model.ts` (Marketplace) | BUILT | Static-prefix discipline is exactly what prompt caching needs | Version string only, no registry |
| Task-aware routing (task class to model) | none in product code | ABSENT | New thin router over the registry | Market config selects one model per market only |
| Per-agent approved-model gating | `AgentRegistry.authorize` (workspace) | FIXTURE_TESTED | Use as the allow-list layer | Not wired to products |

### 1.3 Agent framework and evaluation

| Capability | Path (repo) | Status | Reuse opportunity | Gaps |
|---|---|---|---|---|
| Agent registry with PHI guard, injection screening, clinical-needs-human-review rule | `platform/engines/ai-orchestration.ts` (workspace) | FIXTURE_TESTED | Policy layer for `AiCallContext` | In-memory registry; injection regexes are English-only |
| e-Prescription AI guard (denied and allowed action lists, default deny, audit sink, AI marker, clinician approval ordering, PHI redaction before external calls) | `platform/engines/erx-ai-guard.ts`, `platform/test/erx-ai-guard.test.ts` (workspace) | FIXTURE_TESTED | Pattern for "AI drafts, human decides"; `AiAuditSink` shape | Prescription scope only |
| Evaluation harness (grounding, injection, unauthorised tool, refusal; per-kind and per-language thresholds; held-out fingerprint) | `platform/engines/ai-eval.ts` (workspace) | FIXTURE_TESTED | Run per workflow before any real adapter is enabled | Calls no model; needs recorded outputs; no local-vs-Claude comparison runner |
| Assistant fixture harness and red-team set | `apps/api/src/assistant/assistant-fixture-harness.ts`, `apps/api/test/fixtures/assistant/*.jsonl` (Marketplace) | FIXTURE_TESTED | Synthetic AR-EG, AR-MSA, EN fixtures already exist | Booking domain only |
| No-network guard test | `assistant-no-network.unit.spec.ts` (Marketplace) | FIXTURE_TESTED | Template for "CI never calls a model" | Assistant-specific |
| Agent authorization results | `_docs/v51/AI_AGENT_TOOL_AUTHORIZATION_RESULTS.json` (workspace) | UNVERIFIED (not opened) | Evidence reference | None known |
| Generic multi-step agent runtime | none | ABSENT | Out of scope for the first slice | Not needed for the budgeted first slice |
| Migration-hub agent contract (types only, prohibited capabilities list) | `apps/api/src/migration-hub/agent/agent-capability-contract.core.ts` (Clinic) | BUILT (types) | Unrelated to LLMs (a desktop export agent); not reusable here | None |

### 1.4 Token and cost tracking, budgets

| Capability | Path (repo) | Status | Reuse opportunity | Gaps |
|---|---|---|---|---|
| Atomic dimension budget reservation (single SQL upsert refuses an increment past the cap; release; compensation across dims; breaker trip with audit) | `apps/api/src/assistant/assistant.cost.service.ts`, `assistant.cost-reserve.unit.spec.ts` (Marketplace) | FIXTURE_TESTED (unit test uses a fake prisma, not a real concurrent DB) | **The core of the budget guard.** `reserveDim`, `releaseDim`, `releaseReservations` are the right primitives | Reservation is a fixed floor (`ASSISTANT_DIM_RESERVE_FLOOR_MINOR`, default 100 minor), not worst-case; daily window, not lifetime; EGP minor units, not USD; dims are TENANT/FEATURE/AGENT; no real-DB concurrency proof (UNVERIFIED) |
| Budgets policy (tokens per turn, conversation, subject-day; cost per market, tenant, feature, agent per day) | `assistant.config.ts` (Marketplace) | BUILT | Policy shape and maker-checker versioning (`ASSISTANT_POLICY`) | Caps for tenant, feature, agent default to 0 (disabled) |
| Cost alerts (warn at 80 percent, tripped; email, SMS, WhatsApp via hub) | `assistant.cost-alerts.ts` (Marketplace) | BUILT | Reuse alert copy and thresholds | Recipients from env; EGP formatting |
| Token counters on turns | `AssistantTurn` (`tokensIn`, `tokensOut`, `costMinor`) (Marketplace schema) | BUILT | Store shape for usage | `costMinor` is written as 0 by the real model (`openai-compat.model.ts` sets `costMinor: 0`): there is no price table |
| `AiUsage` row (sub, purpose, provider, promptVersion, redactions, source; no text) | Marketplace gateway | BUILT | Privacy-safe row design | No tokens, no cost, no tenant |
| Usage meter (monthly quota counters `AI_ASSISTANT_REQUESTS`, `AI_SCRIBE_MINUTES`, per plan; idempotent increments) | `apps/api/src/usage/usage-meter.service.ts`, `usage-limits.ts`, `UsageCounter` (Clinic) | BUILT | Plan quotas stay; add a cost dimension next to request counts | Counts requests, not tokens or money |
| Plan entitlements for AI (`ai_assistant` Pro+, `ai_scribe` Clinic+) | `apps/api/src/entitlements/plans-matrix.ts`, `ai04-ai-plan-gates.node.test.ts` (Clinic) | FIXTURE_TESTED | Entitlement check stays the first gate | None |
| Anthropic workspace spend limit (external backstop) | Anthropic console | Console-only route confirmed (Q-392, DOC_READ 2026-12-28: org and per-workspace monthly spend limits at Console > Spend limits; reaching one returns HTTP 400 `invalid_request_error`, tier cap returns 429 `enforced_spend_limit_reached` without retry-after; see `_docs/platform/CLAUDE_API_FACTS_Q392_2026-12-28.md` rows 24 to 26). Setting it is founder-only and not yet done: UNVERIFIED that it is set | Second line of defence behind the local guard | Must be confirmed by the founder, not by an agent |

### 1.5 Feature flags for AI

| Capability | Path (repo) | Status | Reuse opportunity | Gaps |
|---|---|---|---|---|
| Flag catalogue entries of class `AI`: `ai_assistant`, `clinic.ai_scribe`, `clinic.no_show_risk`, `patients.voice_draft`, `patients.id_ocr_draft`, `kiorly.review_ai_moderation` (Marketplace), `growth.assistant_real_model`, `growth.ai_recommendations` (Marketplace) | `apps/api/src/feature-flags/feature-flag-keys.ts` (Clinic); Marketplace growth flags | BUILT | All carry `launchLocked: true` and a gate sentence: "AI features stay OFF until the founder approves each one" | No platform-level master flag for the shared interface or per workflow |
| New-flag default test (new product flags default ON; AI, money, messaging, clinical classes may be launch-locked) | `ff-new-flag-default-enabled.node.test.ts` (Clinic) | FIXTURE_TESTED | Confirms the AI exemption path | None |
| Policy | founder flag-default-ON order (26 Dec) with exemptions for LAUNCH_LOCKED, clinical and real-money flags | n/a | New AI flags register `class: "AI"`, `launchLocked: true` (OFF) | Enabling is founder-only through a snapshot |

### 1.6 Audit, tenant isolation, country config

| Capability | Path (repo) | Status | Reuse opportunity | Gaps |
|---|---|---|---|---|
| Clinic audit log (`AuditLog`: tenantId, actor, action, resource, metadata JSON, indexed by tenant) | `apps/api/prisma/schema.prisma` (Clinic) | BUILT | Destination for `ai.call` events | No AI call writes an audit row today (CODE-READ: no `AuditLog` reference in `clinic-ai` or `assistant` call paths) |
| Marketplace assistant audit with safe-key whitelist (ids, counters, hashes only; never text) | `assistant.audit.ts` (Marketplace) | BUILT | Whitelist pattern to copy for AI call audit | Whitelist is assistant-specific; no `tenantId` column in that audit path |
| AI action audit sink (allowed or refused per action) | `erx-ai-guard.ts` (workspace) | FIXTURE_TESTED | Interface for a pluggable sink | In-memory |
| Audit outbox and chain | `src/audit-outbox` (bc) | UNVERIFIED (directory listed, not read) | Candidate transport | Not assessed |
| Tenant isolation: tenant id is the first key of `AuditLog`, `UsageCounter`, `UsageUnitLedger`; AI runtime resolves per tenant | Clinic | BUILT | `tenantId` is already the natural key | Gateway accepts `null`; Marketplace AI rows carry `sub`, not a tenant |
| Consent for AI (`CONSENT_PURPOSE_AI` required when a patient is tied to a call) | `compliance/consent-policy.service` (Clinic) | BUILT | Keep as a hard precondition for any non-synthetic call | Only enforced when `patientId` is passed |
| Country config: `resolveMarketForTenant` plus `providerConfig.ai`; per-market redaction | Clinic `markets/`, `ai-market-config.ts` | BUILT | Extend `providerConfig.ai` | EG and AE only for redaction defaults |
| Country policy engine and market profile | `src/country-policy`, `src/market`, `src/kiorly-markets` (bc) | BUILT (not AI-specific) | Possible home for per-country AI rules | Not assessed in detail |

### 1.7 Messaging hub, document processing, other assistants

| Capability | Path (repo) | Status | Reuse opportunity | Gaps |
|---|---|---|---|---|
| Messaging hub (single communication layer; cost-cap alerts use it) | `src/messaging/messaging.hub.ts`, `messaging-public.ts` (bc) | BUILT | Delivery channel for budget alerts | Not an AI component |
| Document intelligence (onboarding documents) | `apps/api/src/onboarding/document-intelligence.ts` (Clinic) | BUILT (fixture engine only; "never auto-approves"; refuses in production) | Candidate first low-risk workflow with synthetic documents | Not an LLM call; no extraction model |
| Clinic assistant (rule-based plus optional LLM reply, role hints, redaction before send, quota check) | `apps/api/src/assistant/assistant.service.ts` and siblings (Clinic) | BUILT | Existing consumer of the gateway (the only one) | Reads usage after the fact; no per-call budget |
| Scribe, no-show risk | `apps/api/src/clinic-ai/*` (Clinic) | PARTIAL (stub STT; no-show risk is a deterministic score, not an LLM) | Not LLM consumers today | None |
| Marketplace assistant cluster placement | rulings in `_docs/agent-mailbox/20261228T0100Z-...-ruling-q032-assistant-cluster-option-a.md` | n/a | The seven Assistant tables move to Marketplace as one cluster (design Q-033) | Any change to cost tables must wait for that move |
| Doc capture SDK | `_docs/document-capture/README.md` | n/a | Image input path if ever needed | Not an AI capability |

### 1.8 Local-model guidance (client guide, host contract v2026-12-28.1, read only)

- The host runs a shared local inference gateway on loopback, with a cooperative admission queue. It is a development and CI-time host service: loopback only, per-agent scoped tokens (observe mode, not enforced), a native chat API, no governed OpenAI-compatible POST (returns 501), no tenant or transcript isolation inside the service, and a raw upstream port that is an ungoverned bypass.
- Models qualified for development tasks are a small coding model set only; a larger candidate is blocked and unqualified. Qualification windows expire and are not re-verified by this audit.
- Implications for this design: (1) the gateway is **not** a product runtime dependency and must never become one; (2) the product-runtime local path is an operator-hosted OpenAI-compatible or Ollama endpoint chosen per market through `providerConfig.ai.baseUrl`; (3) developer experiments with synthetic data may use the host gateway under the client guide rules; (4) tokens are never read by this audit and never appear in repo files.

## 2. Findings that shape the design

1. A reusable seam already exists in Clinic (`AiGatewayService` over `AiRuntimeService`, provider registry, market config, secret resolver). It is missing exactly the pieces the founder requires: usage and cost capture, budget reservation, audit, workflow naming, required tenant id, and a Claude adapter.
2. The best budget primitive already exists in Marketplace (`reserveDim` single-statement conditional upsert plus release and compensation). It needs worst-case reservation, USD micro-units, a lifetime window, and a real-database concurrency test.
3. The E42 policy engine (agent registry, `authorize`, PHI guard, injection screen) and the eval harness exist in the workspace but no product gateway calls them.
4. Two gateway implementations (Clinic and Marketplace) already duplicate the concept. The shared-components rule says write once in the backend components repo and consume by pinned version; a third copy must not be created.
5. Price data is absent everywhere (`costMinor` is 0). Cost accounting needs a versioned price table.
6. No product code has a Claude adapter, and Claude API facts used below (model ids, caching rules, usage field names, pricing) were UNVERIFIED in this audit and are now DOC_READ against the public Claude documentation (Q-392, 2026-12-28): see `_docs/platform/CLAUDE_API_FACTS_Q392_2026-12-28.md`. Live behaviour is still untested.

## 3. Smallest additive design: provider-independent AI interface with a Claude adapter

Principle: one new shared module, extended not forked, defaulting to OFF, mock and local first. Each part names the component it extends.

### 3.1 Contract (extends Clinic `ai-provider.interface.ts`)

A shared module `ai` in backend-components exporting:

- `AiCallContext` (required fields): `tenantId` (non-null, refuse otherwise), `country`, `workflow` (stable id), `taskClass`, `dataClass` (`SYNTHETIC | NON_PERSONAL | PERSONAL | HEALTH`), `promptId`, `promptVersion`, `requestId`, `actor`.
- `AiRequest`: the existing chat shape plus optional `system` parts with `cacheable: true` markers; `maxOutputTokens` mandatory.
- `AiResult`: existing `ok` / `error` union plus `usage { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }`, `modelId`, `providerRequestId`, `costMicroUsd`, `latencyMs`.
- `AiProviderAdapter { key, complete(config, request): Promise<AiResult> }` with injected `fetch` so CI never opens a socket (pattern from Marketplace `fetchImpl`).
- Existing Clinic types stay valid; new fields are optional, so the Clinic gateway can adopt the module behind a kill switch.

### 3.2 Adapters

- `claude`: Anthropic Messages API adapter. Maps system parts, forwards cache hints, maps usage and error classes, bounded timeout, retries only on 429 and 5xx with jitter and a cap, never retries a refusal. Key via `resolveAiApiKey` with a dedicated secret ref, no env fallback. Usage field names verified by Q-392 (DOC_READ): `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `cache_creation.ephemeral_5m_input_tokens`, `cache_creation.ephemeral_1h_input_tokens`; the spend-cap 429 (`enforced_spend_limit_reached`) is never retried.
- `openai-compatible` (local and hosted): lift of the Clinic adapter plus usage mapping. This is the local-model path.
- `mock` and `fixture`: from Marketplace; the default in CI, isolated mode and every environment without a flag.

### 3.3 Budget guard with atomic reservation (extends Marketplace `AssistantCostService.reserveDim`)

- Store port `AiBudgetStore` with `reserve`, `settle`, `release`; a Postgres implementation reuses the single-statement conditional upsert (insert-or-increment only when `spent + reserve <= cap` and not tripped, `RETURNING` empty means refused).
- Reservation amount is the worst case: `estimatedInputTokens * inputPrice + maxOutputTokens * outputPrice` (not a floor). After the call, settle to actual usage (refund the difference); on any failure or timeout, release. An abandoned reservation is bounded by a TTL sweep.
- Dimensions: WORKSPACE (lifetime cap, the USD 30 slice), PRODUCT slice, TENANT, WORKFLOW. All dimensions reserve in a fixed order with compensation on partial failure (existing pattern).
- Unit is integer micro-USD; no floating point; cap and prices come from a versioned config.
- Defence in depth: the Anthropic workspace-level spend limit (founder-set; behaviour verified by Q-392 DOC_READ, whether it is set is UNVERIFIED) is a second, external hard stop. The local guard fails closed: a store error means no call.
- Concurrency proof requirement: a real-database test with N parallel reservations against a cap that fits K, asserting exactly K succeed and the sum never exceeds the cap (the existing unit test only simulates this).
- Because the USD 30 is shared across repos with separate databases, allocate fixed slices per product (sum at most 30) instead of building a cross-repo ledger service in the first slice.

### 3.4 Cost accounting per workflow (extends Marketplace `AssistantTurn` counters and Clinic `UsageCounter`)

- Versioned `AiPriceTable` (per model, per token class: input, output, cache read, cache write), each entry carrying a source reference and an effective date; values DOC_READ in Q-392 (proposed JSON, integer micro-USD per million tokens, in `_docs/platform/CLAUDE_API_FACTS_Q392_2026-12-28.md` section 4).
- One additive table `AiCallLedger`: tenantId, country, workflow, adapter, modelId, promptId, promptVersion, promptSha256, token counts, costMicroUsd, outcome, latencyMs, requestId, createdAt. No prompt or response text, ever.
- A daily rollup view by workflow and tenant feeds the existing cost alerts (warn at 80 percent, trip at 100 percent) through the messaging hub.

### 3.5 Prompt caching (extends the prompt assembler and the static-system-prompt discipline)

- Prompt registry entry: `promptId`, `version`, sha256 of the static prefix, cacheable flag. Static prefix first, per-call data after it.
- The Claude adapter places cache markers only on the static prefix; settle uses cache read and write token prices. Minimum cacheable length (512 tokens on the four current models) and TTLs (5 minutes default, 1 hour opt-in) are DOC_READ in Q-392; the adapter must degrade to no marker when the prefix is shorter than the verified minimum (512).

### 3.6 Task-aware model selection (extends the E42 `AgentRegistry` and the Marketplace `FallbackChain`)

- `ModelRouter`: `taskClass` maps to an ordered candidate list, local first, then a Claude tier, then the deterministic fallback; each candidate must pass `authorize` (approved model per agent, PHI rule) and the `dataClass` rule: `PERSONAL` and `HEALTH` data never reach an external adapter (hard refuse, audited), and every external call in this phase is `SYNTHETIC` or `NON_PERSONAL`.
- Circuit breaker and timeout come from the existing chain; breaker state stays per process in the first slice.
- Cheapest sufficient model by default; escalation to a larger model only when a task class declares it and budget allows.

### 3.7 Feature flags (extends the AI flag class in `feature-flag-keys.ts`)

- New flags, all `class: "AI"`, `launchLocked: true` (default OFF by policy, enabling only through the founder snapshot): one master `platform.ai_interface`, one `platform.ai_external_providers` (any non-local adapter), and one per workflow. The existing `growth.assistant_real_model` style gate stays a precondition for a paid call.
- No flag value is flipped by this work. Absent any flag, behaviour equals today's.

### 3.8 Audit log (extends Clinic `AuditLog` and the Marketplace safe-key whitelist)

- Every call, including refusals (budget, flag, data class, consent), writes an event: tenantId, actor, country, workflow, adapter, model, promptId, promptVersion, promptSha256, outcome, token counts, costMicroUsd, requestId. Whitelisted keys only; free text is dropped.
- Written through the existing audit path, failures never silently drop a refusal record.

### 3.9 Tenant id on every call and country-aware config (extends `AiRuntimeService` and `parseMarketAiConfig`)

- `tenantId` required by type and by runtime check.
- `providerConfig.ai` gains optional fields: `allowedAdapters`, `externalAllowed` (default false), `dataResidency`, `workflows` (per workflow model and budget override), `budgetSlice`. Defaults come from a country policy; EG and AE redaction defaults already exist.
- Non-local default: the current `DEFAULT_BASE` and `DEFAULT_MODEL` (hosted OpenAI endpoint) are replaced by "no default, disabled" in the new path.

### 3.10 Secrets and credentials

- A dedicated workspace-level Claude API key per environment, stored only in the secrets manager, referenced by `secretRef`; never in repos, CI logs, prompts or fixtures; no env fallback; secret scanning stays on. Creating the key and setting the console spend limit are founder-only steps.

### 3.11 Evaluation gate (extends workspace `ai-eval.ts` and the Marketplace fixtures)

- Before any external adapter is enabled for a workflow: a synthetic AR and EN case set, local-versus-Claude comparison, injection and unauthorised-tool cases at 100 percent, thresholds per language, held-out fingerprint recorded.

### 3.12 What this design deliberately does not do

No autonomous clinical decisions (clinical agents keep the human-review rule), no patient data to external providers, no new gateway service, no dependency on the host development gateway at runtime, no flag flips, no deployment, no schema change in a protected cluster before the assistant-cluster move completes.

## 4. Open decisions (founder or coordinator)

| Id | Decision | Owner | Blocks |
|---|---|---|---|
| D1 | Per-product slices of the USD 30 | founder | Q-395 settings |
| D2 | Create the dedicated key and set the console workspace spend limit | founder | Q-404 only |
| D3 | Lift of the synthetic-only rule for any workflow | founder (class F validation) | any non-synthetic use |
| D4 | Placement: shared module in backend-components (recommended) versus a third copy in a product repo | coordinator | Q-394 |

## 5. Queue rows added (Q-392 to Q-405)

Rows touching product code are LOCAL-ONLY HOLD until SEPARATION_CLOSED. The full rows are in `_docs/agent-queue/WORK_QUEUE.md` under "Shared AI platform".

| ID | Summary | Owner | Hold |
|---|---|---|---|
| Q-392 | Verify Claude API facts against official docs (models, prices, caching, usage fields, limits) | claude | no (docs) |
| Q-393 | AI data-class and country policy document | deepseek | no (docs) |
| Q-394 | bc `ai` contract, price table, pure budget math, red-first | kimi | HOLD |
| Q-395 | `AiBudgetStore` atomic reservation plus real-DB concurrency test | cursor | HOLD |
| Q-396 | Claude adapter with injected fetch and caching | kimi | HOLD |
| Q-397 | Router, country config, AI flags (OFF) | deepseek | HOLD |
| Q-398 | Call ledger and audit event, additive migration | cursor | HOLD |
| Q-399 | Clinic gateway delegates to the module behind a kill switch | kimi | HOLD |
| Q-400 | Marketplace consumers adopt price table and worst-case reservation | cursor | HOLD |
| Q-401 | Synthetic eval set and local-versus-Claude comparison runner | deepseek | no (workspace, no product code) |
| Q-402 | Independent review of Q-394 to Q-398 at exact heads | claude | no |
| Q-403 | Credential handling runbook (key, secretRef, rotation, scanning) | claude | no (docs) |
| Q-404 | Founder-gated synthetic smoke under the cap | claude | HOLD |
| Q-405 | Local adapter deployment profile per market (operator-hosted endpoint) | deepseek | HOLD |

## 6. Evidence and limits of this audit

- All rows: CODE-READ at the pinned SHAs. No tests were run, no network call was made, no API spend occurred.
- Not verified: Claude API specifics, Anthropic console state, real-database concurrency of the existing reservation, other product repos, `src/audit-outbox`.
- Nothing is DEPLOYED, nothing is activated, no flag value changes.
