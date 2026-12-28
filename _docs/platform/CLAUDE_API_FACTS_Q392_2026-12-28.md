# Claude API facts (Q-392), read 2026-12-28

Scope: read-only reading of the public Claude documentation (platform.claude.com/docs). No API call, no key, no spend. Page text treated as data. Queue row Q-392 names `AI_CLAUDE_API_FACTS_<date>.md`; the actual file is this one (name given in the task brief).
Evidence label: DOC_READ (value read from the page on the date shown; not exercised against the live API). Re-read before any price goes into production configuration.

Base URL for pages: `https://platform.claude.com/docs/en/`. All dates read: 2026-12-28.

## 1. Facts

| # | Fact | Value | Source (path under base URL) | Date read |
|---|---|---|---|---|
| 1 | Current model ids | `claude-fable-5-2`, `claude-opus-5-6`, `claude-sonnet-5-6`, `claude-haiku-5-5` (dateless ids are pinned snapshots; alias row repeats them) | `about-claude/models/overview` | 2026-12-28 |
| 2 | Context / max output | 1M tokens / 128K tokens for all four | same | 2026-12-28 |
| 3 | Retirement commitment | Fable 5.2 not before 2027-11-09; Opus 5.6 and Sonnet 5.6 not before 2027-12-21; Haiku 5.5 not before 2027-10-07 | same | 2026-12-28 |
| 4 | Base input / output ($ per MTok) | Fable 5.2 8 / 40; Opus 5.6 4 / 20; Sonnet 5.6 2 / 10; Haiku 5.5 0.10 / 0.50 (prompt up to 100,000 tokens), 0.50 / 2.50 (over 100,000) | `about-claude/pricing` | 2026-12-28 |
| 5 | 5m cache write ($ per MTok) | Fable 5.2 10; Opus 5.6 5; Sonnet 5.6 2.50; Haiku 5.5 0.125 (0.625 over 100k). Multiplier 1.25x base | `about-claude/pricing` | 2026-12-28 |
| 6 | 1h cache write ($ per MTok) | Fable 5.2 16; Opus 5.6 8; Sonnet 5.6 4; Haiku 5.5 0.20 (1.00 over 100k). Multiplier 2x base | same | 2026-12-28 |
| 7 | Cache read / hit ($ per MTok) | Fable 5.2 0.20 (0.025x); Opus 5.6 0.20 (0.05x); Sonnet 5.6 0.10 (0.05x); Haiku 5.5 0.01 (0.05 over 100k). Reads also refresh the TTL at no extra cost | same; `build-with-claude/prompt-caching` | 2026-12-28 |
| 8 | Haiku 5.5 long prompt rule | Prompt length counts all input tokens incl. cache reads and writes; each request priced on its own. Other 4.6+ models: full 1M window at standard price | `about-claude/pricing` (Long context pricing) | 2026-12-28 |
| 9 | Batch discount | 50 percent on input and output; stacks with cache multipliers and data residency; not available with fast mode | `about-claude/pricing`; `build-with-claude/batch-processing` | 2026-12-28 |
| 10 | Batch limits | 100,000 requests or 256 MB per batch (first reached); expires if not done in 24 h; results kept 29 days; `custom_id` matches `^[a-zA-Z0-9_-]{1,64}$`; `processing_status` `in_progress` then `ended`; endpoint `POST /v1/messages/batches`; ZDR not eligible | `build-with-claude/batch-processing` | 2026-12-28 |
| 11 | Batch rate limits | Start: 1,000 RPM, 200,000 queued, 100,000 per batch. Build: 2,000 / 300,000 / 100,000. Scale: 4,000 / 500,000 / 100,000. Batches have no ramp limits | `api/rate-limits` | 2026-12-28 |
| 12 | US-only inference (`inference_geo: "us"`) | 1.1x on all token categories, Claude 4.6 and later; `global` is default at standard price | `about-claude/pricing` | 2026-12-28 |
| 13 | Caching minimum prompt length | 512 tokens for Fable 5.2, Opus 5.6, Sonnet 5.6, Haiku 5.5 (also Opus 5.5, Sonnet 5.5, Opus 5, Fable 5.x). Older: 1,024 (Sonnet 5, Opus 4.8), 2,048 (Opus 4.7), 4,096 (Opus 4.6/4.5, Haiku 4.5). Below minimum: processed without caching, no error | `build-with-claude/prompt-caching` | 2026-12-28 |
| 14 | Cache TTL | 5 minutes default; 1 hour via `"cache_control": {"type": "ephemeral", "ttl": "1h"}`; only type `ephemeral` | same | 2026-12-28 |
| 15 | Cache breakpoints | Up to 4 explicit; lookback checks at most 20 positions per breakpoint; automatic caching uses one of the 4 slots; 4 explicit plus automatic returns 400 | same | 2026-12-28 |
| 16 | Usage field names | `input_tokens` (uncached, after last breakpoint), `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `cache_creation.ephemeral_5m_input_tokens`, `cache_creation.ephemeral_1h_input_tokens`, `server_tool_use.web_search_requests` / `web_fetch_requests` / `code_execution_requests` | `build-with-claude/prompt-caching`; `about-claude/pricing` | 2026-12-28 |
| 17 | Total input identity | `total_input = cache_read_input_tokens + cache_creation_input_tokens + input_tokens`; `cache_creation_input_tokens` equals the sum of the `cache_creation` object | `build-with-claude/prompt-caching` | 2026-12-28 |
| 18 | Token counting | `POST https://api.anthropic.com/v1/messages/count_tokens`, same inputs as a message (system, tools, images, PDFs), response `{"input_tokens": N}`; free; own RPM limits separate from message creation | `build-with-claude/token-counting` | 2026-12-28 |
| 19 | Tokenizer note | Claude 4.7 and later: about 30 percent more tokens for the same text than 4.6 and earlier; count with the target model id | `about-claude/pricing` | 2026-12-28 |
| 20 | Server tool price | Web search $10 per 1,000 searches plus tokens; web fetch no extra; code execution free with web search/fetch, otherwise container-hours | `about-claude/pricing` | 2026-12-28 |
| 21 | Rate limit response headers | `retry-after`, `anthropic-ratelimit-{requests,tokens,input-tokens,output-tokens}-{limit,remaining,reset}` (reset is RFC 3339), Priority Tier `anthropic-priority-*`, `anthropic-workspace-id` response header | `api/rate-limits` | 2026-12-28 |
| 22 | Rate limit model | RPM, ITPM, OTPM per model class, token bucket; ITPM counts `input_tokens` + `cache_creation_input_tokens`, NOT `cache_read_input_tokens`; ramp limits can return 429 with `error.details.error_code` `ramp_limit_exceeded` | same | 2026-12-28 |
| 23 | Tier limits (Opus 5.6 / Sonnet 5.6 / Haiku 5.5 rows) | Start 4,000 RPM, 2M ITPM, 400K OTPM; Build 10,000 / 5M / 1M; Scale 13,000 / 10M / 2M. Fable 5.2: Start 4,000 / 500K / 100K; Build 10,000 / 1.5M / 300K; Scale 13,000 / 4M / 800K. New orgs may start in an Evaluation tier below these | same | 2026-12-28 |
| 24 | Org monthly spend cap per tier | Start $500; Build $1,000; Scale $200,000; Custom none. At the cap: HTTP 429, type `rate_limit_error`, `error.details.error_code` `enforced_spend_limit_reached`, NO `retry-after`; retries fail until 00:00 UTC on the 1st | same | 2026-12-28 |
| 25 | Self-set spend limit (console) | Set below the tier cap at Console > Spend limits; when reached: HTTP 400, type `invalid_request_error`, message starts `You have reached your specified API usage limits` (workspace: `...specified workspace API usage limits`) | same | 2026-12-28 |
| 26 | Workspace limits | Per-workspace monthly spend limit (Console > Spend limits > Workspace limits) and per-workspace rate limits (Console > Rate limits, or Rate Limits API); cannot exceed org limits; unset = org limits. Email alerts on spend available when Anthropic bills directly. A spend limit on the DEFAULT workspace may not stop some usage (Console playground, Managed Agents sessions) so use a dedicated non-default workspace | `manage-claude/workspaces`; `api/rate-limits` | 2026-12-28 |
| 27 | API key scoping | Developer API keys are scoped to one workspace or to the organization; a workspace-scoped key can only reach that workspace's resources; org-scoped key needs a workspace id header. Workspace ids `wrkspc_...`. Archiving a workspace archives its keys. Admin API manages workspaces; workspace keys do not work for Admin API | `manage-claude/workspaces` | 2026-12-28 |
| 28 | Console vs code for limits | Spend limits: Console page (this read found no Admin API endpoint for SETTING a spend limit; UNVERIFIED for any API). Rate limits per workspace: Console or Rate Limits API (`manage-claude/rate-limits-api`, not read in detail). Usage/cost reading: Usage and Cost Analytics API (`manage-claude/usage-cost-analytics-api`, not read in detail) | `manage-claude/workspaces` | 2026-12-28 |
| 29 | Billing | Prepaid credits, minimum purchase $5; no free tier | `about-claude/pricing` FAQ | 2026-12-28 |

## 2. UNVERIFIED (not read or not stated)

- HTTP 529 (overloaded) and the full error-type list: `api/errors` page not read. Adapter must treat 5xx and 429 as retryable per the brief and log unknown types.
- Whether any API (Admin or Rate Limits API) can SET a monthly spend limit: not stated in the pages read. Treat the console as the only confirmed route.
- Exact `anthropic-ratelimit-*` header behaviour on batch calls; Rate Limits API request shape; Usage and Cost Analytics API shape.
- Request-time `max_tokens` and other request field names beyond those quoted: not part of this read.
- Live behaviour (nothing was called). Effective-date history of prices: the pages give current prices only (Sonnet 5 note says its $2/$10 is now standard).

## 3. Design consequences (for Q-394, Q-396, Q-403)

1. Per-token fractions exist (cache read $0.10 per MTok = 0.1 micro-USD per token). Store prices as integer micro-USD per MILLION tokens; cost = tokens x price / 1,000,000 with a single rounding up at settle.
2. Cache minimum 512 tokens on the four current models: adapter marks the static prefix only when its (counted) length is at least 512, else no marker.
3. Settle needs the 5m and 1h write split (`cache_creation.*`); fall back to `cache_creation_input_tokens` at the 5m price when the split is absent.
4. Haiku 5.5 needs a tier by total prompt length (input + cache read + cache write) > 100,000.
5. Spend-cap 429 has no `retry-after` and code `enforced_spend_limit_reached`; the retry policy must NOT retry it. A console spend limit returns 400, also not retryable.
6. The key must be workspace-scoped to a dedicated non-default workspace so a workspace spend limit and rate limits apply. Creating that workspace, its key and the console spend limit are founder-only steps.
7. Batch (50 percent) is out of scope for interactive paths; keep a `batch` multiplier field (permille) in the table.

## 4. Proposed versioned price table (JSON)

Unit: integer micro-USD per million tokens (1 USD = 1,000,000 micro-USD). Source: fact rows 4 to 9, 12. `batchPermille` 500; `usGeoPermille` 1100 (1.1x).

```json
{
  "schema": "ai-price-table/1",
  "version": "2026-12-28.1",
  "effectiveFrom": "2026-12-28",
  "currency": "USD",
  "unit": "micro-USD per million tokens",
  "source": "https://platform.claude.com/docs/en/about-claude/pricing",
  "readOn": "2026-12-28",
  "batchPermille": 500,
  "usGeoPermille": 1100,
  "models": {
    "claude-fable-5-2": {
      "tiers": [
        { "maxPromptTokens": null, "input": 8000000, "output": 40000000, "cacheRead": 200000, "cacheWrite5m": 10000000, "cacheWrite1h": 16000000 }
      ]
    },
    "claude-opus-5-6": {
      "tiers": [
        { "maxPromptTokens": null, "input": 4000000, "output": 20000000, "cacheRead": 200000, "cacheWrite5m": 5000000, "cacheWrite1h": 8000000 }
      ]
    },
    "claude-sonnet-5-6": {
      "tiers": [
        { "maxPromptTokens": null, "input": 2000000, "output": 10000000, "cacheRead": 100000, "cacheWrite5m": 2500000, "cacheWrite1h": 4000000 }
      ]
    },
    "claude-haiku-5-5": {
      "tiers": [
        { "maxPromptTokens": 100000, "input": 100000, "output": 500000, "cacheRead": 10000, "cacheWrite5m": 125000, "cacheWrite1h": 200000 },
        { "maxPromptTokens": null, "input": 500000, "output": 2500000, "cacheRead": 50000, "cacheWrite5m": 625000, "cacheWrite1h": 1000000 }
      ]
    }
  },
  "cacheMinPromptTokens": {
    "claude-fable-5-2": 512,
    "claude-opus-5-6": 512,
    "claude-sonnet-5-6": 512,
    "claude-haiku-5-5": 512
  }
}
```

Tier rule: pick the first tier whose `maxPromptTokens` is null or >= (input_tokens + cache_creation_input_tokens + cache_read_input_tokens).

## 5. Sources read (all 2026-12-28)

- https://platform.claude.com/docs/en/about-claude/models/overview
- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching (first 100,000 of 168,082 characters)
- https://platform.claude.com/docs/en/build-with-claude/token-counting
- https://platform.claude.com/docs/en/build-with-claude/batch-processing
- https://platform.claude.com/docs/en/api/rate-limits
- https://platform.claude.com/docs/en/manage-claude/workspaces
