# Claude API credential runbook (Q-403), 2026-12-28

Scope: how the dedicated Claude API key is created, referenced, rotated, scanned and revoked. Docs only. No key value, no API call, no spend. No secret value appears anywhere in this file; names and shapes only.
Evidence labels: DOC_READ (Q-392 facts file, public docs read 2026-12-28), CODE_READ (file read in this worktree at origin/main), UNVERIFIED (not confirmed), FOUNDER_ONLY (a step only the founder performs).
Inputs: `_docs/platform/CLAUDE_API_FACTS_Q392_2026-12-28.md` (rows 21 to 28), `_docs/platform/AI_PLATFORM_CAPABILITY_INVENTORY_2026-12-28.md` section 3.10.

## 1. Rules (binding for every agent)

1. One dedicated, non-default Anthropic workspace for Kiorly AI, with a workspace-scoped key per environment (TEST, LIVE). DOC_READ rows 26, 27: a spend limit on the default workspace may not stop some usage; a workspace-scoped key reaches only that workspace.
2. The key lives only in the secrets manager. Application code gets it through a `secretRef`; the value is never in a repo, issue, PR, mailbox file, CI log, prompt, fixture, ledger row or audit event.
3. No environment fallback for the Claude key. Today `resolveAiApiKey` (CODE_READ `apps/api/src/providers/ai/ai-secret-resolver.ts`) accepts `env:NAME` refs and, when no ref is set, falls back to `AI_API_KEY` or `OPENAI_API_KEY`. The Claude adapter (Q-396) must call a resolver variant that: rejects `env:` refs outside local dev, never reads the generic variables, and returns "no key, call refused" when the ref is empty or unresolved.
4. CI never holds the key. Tests use injected `fetch` and recorded synthetic responses (Q-396). A CI job that needs a live call does not exist; the only live call is the founder-gated TEST smoke (Q-404) run from the TEST runtime, not from CI.
5. Agents never create, view, paste, rotate or revoke the key. Agents do not ask for it in chat. Anything needing the value is a FOUNDER_ONLY step (section 6).
6. External spend is capped twice: the local lifetime budget guard (Q-395) and the Anthropic console workspace spend limit (backstop). The local guard fails closed.

## 2. Naming and references

| Item | Rule |
|---|---|
| Workspace | one, name chosen by the founder, e.g. a Kiorly AI label; id shape `wrkspc_...` (DOC_READ row 27) |
| Key per environment | `kiorly-ai-test`, `kiorly-ai-live` (key labels in the console; never the value) |
| secretRef | one secrets-manager entry per environment, referenced as `providerConfig.ai.secretRef` per market; JSON field `apiKey` (matches the existing parser) |
| Entry naming | `kiorly/<env>/ai/claude` (proposal; final path is the ops owner's choice) |
| Rotation tag | secrets-manager tag `rotatedAt` (date only) and `keyLabelSuffix` (the console label, never key text) |
| Local development | a gitignored local file only, never a Claude key tied to the LIVE workspace; developers use the mock and fixture adapters |

## 3. Handling in the runtime

- Resolve at call time through the secret resolver; do not hold the value in module state beyond the existing cache. CODE_READ: the resolver caches Secrets Manager values for 60 s, so after a rotation the old value can be served for up to 60 s. Rotation procedure (section 4) allows for this overlap.
- Log only the `secretRef` name and a boolean "key resolved". Never log the value, its length, a prefix or a hash.
- Error mapping must not echo request headers. The adapter strips `x-api-key` and any `authorization` header from every error object and trace before it is stored or logged.
- A missing or empty key is a refusal (`AI_KEY_UNAVAILABLE`), recorded in the call ledger as outcome `refused` with no provider call.
- Per-call ledger rows (Q-398) and audit events carry ids, counts and cost only; they cannot contain the key because they contain no free text.

## 4. Rotation

Cadence: every 90 days (proposal, D5 below), and immediately on any suspected exposure.

Procedure (FOUNDER_ONLY steps marked F):
1. F: create a new workspace-scoped key in the same workspace, new label with the date.
2. F: store it in the secrets-manager entry as a new version (the previous version stays current until step 4).
3. Ops: confirm the TEST runtime resolves the new version (the boolean "key resolved" log line) and one synthetic call succeeds after the 60 s cache window.
4. F: promote the new version; wait at least 2 cache windows (120 s) while watching ledger rows for `refused` with `AI_KEY_UNAVAILABLE` or provider 401.
5. F: delete the old key in the console. Record `rotatedAt` on the entry and the date in the register row.
6. Do TEST first, then LIVE, never both in one change.

Emergency revoke (suspected exposure): F deletes the key in the console first (calls stop with 401, which is not retried), then creates and stores a replacement, then ops checks the ledger for unexpected rows in the exposure window and compares with the console usage. The incident goes through the incident process; no calendar wait is added.

## 5. Scanning and detection

| Control | State |
|---|---|
| Repo scan for the old hosted-provider keys | exists: `check-no-openai-secrets-in-git` (CODE_READ `scripts/ci`, test file present) |
| Mailbox and docs scan | exists: `scripts/ci/mailbox-secret-scan.mjs` (CODE_READ) |
| Claude key pattern in the scans | UNVERIFIED whether the Anthropic key shape is covered; follow-up row: add the shape to both scans as an additive pattern (no allowlist change, no threshold change) |
| Platform secret scanning and push protection on repos | UNVERIFIED for the Kiorly repos; confirm in repo settings (founder or ops) |
| Console usage versus ledger | reconciliation is part of Q-404 (rows within tolerance) |

Never write an example key in tests or docs. Fixtures use the literal placeholder `TEST_PLACEHOLDER_NOT_A_KEY`.

## 6. Founder-only steps (complete list)

| # | Step | Needed before |
|---|---|---|
| F1 | Create the dedicated non-default workspace (DOC_READ row 26, 27) | Q-404 |
| F2 | Create the TEST workspace-scoped key; store it in the secrets manager under the TEST secretRef | Q-404 |
| F3 | Set the console workspace monthly spend limit (and optional email alerts) below the approved slice. The API route for setting spend limits is UNVERIFIED (Q-392 row 28), so treat the console as the only route | Q-404 |
| F4 | Optionally set per-workspace rate limits in the console | Q-404 |
| F5 | Create the LIVE key and its spend limit | any LIVE use (also needs D3 for non-synthetic data) |
| F6 | Prepay credits (minimum purchase 5 USD, DOC_READ row 29) | Q-404 |
| F7 | Rotation steps marked F in section 4 and any emergency revoke | ongoing |

Billing detail: reaching the org tier cap returns HTTP 429 `enforced_spend_limit_reached` without `retry-after`; reaching a console limit returns HTTP 400 (DOC_READ rows 24, 25). The adapter must treat both as non-retryable, record outcome `refused_provider_cap`, and raise an operator alert.

## 7. Verification checklist (for the Q-402 style reviews and for Q-404)

- [ ] `rg` over the diff, fixtures and logs finds no key-shaped string (scan clean).
- [ ] Adapter has a test: empty `secretRef` yields refusal, no network call, no env read.
- [ ] Adapter has a test: `env:` ref rejected outside local dev.
- [ ] Error and trace objects contain no `x-api-key` or `authorization` header (test with a placeholder value).
- [ ] No-network guard test passes in CI (no socket opened).
- [ ] CI workflows and reusable workflows reference no Claude key secret name.
- [ ] Ledger and audit event schemas have no free-text column.
- [ ] Console spend limit set and recorded as a founder confirmation before Q-404 (value not written in the repo).

## 8. Open items

- D2 (founder): create the key and set the spend limit (F1 to F6 above). Unchanged from the inventory.
- D5 (proposal, ops/coordinator): 90-day rotation cadence and the secrets-manager path naming in section 2.
- Follow-up row proposal: extend the existing scans with the Anthropic key shape (additive pattern only).
- UNVERIFIED: whether platform secret scanning is on for every Kiorly repo; whether an API can set spend limits; behaviour of the key under live traffic (nothing was called).

## 9. Lifecycle directive 2026-12-28

Source: founder directive, 2026-12-28, applies to ALL current and future AI providers (not Claude only). Docs only: this section creates no schedule, cron, scheduled task or message, and holds no key shape or value.

### 9.1 Founder-stated facts (not verified by an agent)

- The current Claude API keys expire on 2027-01-27 (founder-stated, FOUNDER_STATED; not checkable by an agent without the console).
- Future keys should have 90-day validity where the provider supports it (aligns with the 90-day cadence in section 4, D5).
- Working deadline for the replacement key: before 2027-01-13 (14 days before expiry, the first notification point).

### 9.2 Requirements (verbatim intent, numbered for the tests)

| # | Requirement |
|---|---|
| L1 | Track expiry metadata securely: provider, environment, key label, `expiresAt`, `rotatedAt`, state. Never the key, a prefix, length or hash |
| L2 | Notify the founder 14, 7, 3 and 1 day before expiry |
| L3 | Show expiry in the relevant dashboard |
| L4 | Rotation without an application restart |
| L5 | Reload updated credentials from the macOS Keychain (local gateway and local agent hosts) |
| L6 | Validate the replacement before switching |
| L7 | Overlapping validity during rotation |
| L8 | Never revoke an active key before its replacement is validated |
| L9 | If credentials expire, route eligible tasks automatically to authorised alternative providers |
| L10 | Preserve running task state and allow safe resume |
| L11 | No infinite authentication retries |
| L12 | Distinguish expired credentials from exhausted credits, rate limits and provider outages |
| L13 | Never expose credentials in logs, prompts or reports |
| L14 | Never purchase credits or enable auto-reload |
| L15 | Reuse existing credential-management capabilities |
| L16 | Verify the notification and rotation workflows by automated tests |
| L17 | Do not interrupt ongoing development |

### 9.3 Reusable existing capabilities (CODE_READ at origin/main, this worktree)

| Capability | File | Reuse for |
|---|---|---|
| `resolveAiApiKey(secretRef, config)`, 60 s Secrets Manager cache (`SM_CACHE_MS`), `env:` refs | `apps/api/src/providers/ai/ai-secret-resolver.ts` | L4 (no restart: a re-read after the cache window picks up the new version), L5 shape for the runtime side. Needs the no-env-fallback variant from section 1 rule 3 |
| `secretRef` per provider credential row, validated as a path or ARN (min 8 chars), never returned in clear | `apps/api/src/providers/provider-credentials.service.ts` | L1 (add metadata columns or a sibling table additively; never a value column) |
| `providerConfig.ai` per market | `apps/api/src/providers/ai/ai-market-config.ts` | L9 (per-market authorised alternatives list) |
| AI runtime service | `apps/api/src/providers/ai/ai-runtime.service.ts` | L9, L10 integration point |
| macOS Keychain read through the system `security` tool, one item per identity, no value in repos, chat or env files | `scripts/local-ci/lib/credstore.mjs` (`getSecret`, injectable `run`) | L5 pattern for the local reload; the injectable runner makes it unit-testable without a real Keychain |
| Mailbox and docs secret scan | `scripts/ci/mailbox-secret-scan.mjs` | L13 (extend with the Anthropic shape, section 5 follow-up) |
| Planned ledger (Q-398), budget guard (Q-395), router (Q-397), error mapping (Q-396) | queue rows | L9, L11, L12, L14; this section adds requirements to them, not parallel copies |

UNVERIFIED: whether an existing scheduler, notification channel or dashboard widget fits L2 and L3 (not searched beyond the files above); whether the provider console exposes the key expiry through an API (assume it does not: the founder enters `expiresAt` by hand).

### 9.4 Expiry metadata store (L1, L3)

- Fields: `provider`, `environment`, `keyLabel` (console label), `secretRef` name, `expiresAt` (date), `rotatedAt`, `state` (section 9.6), `lastNotifiedThreshold` (14, 7, 3, 1 or none), `lastValidatedAt`.
- No free-text column; a key-shaped string is rejected on write (canary test, section 9.10).
- Dashboard field: days to expiry and state pill per provider and environment, in the existing operator dashboard (which one: UNVERIFIED, decided by the dashboard owner).

### 9.5 Notification schedule (L2): proposal for the founder

- Thresholds: 14, 7, 3 and 1 day before `expiresAt`. For the 2027-01-27 expiry that is 2027-01-13, 2027-01-20, 2027-01-24 and 2027-01-26.
- Logic is a pure function `due(now, expiresAt, lastNotifiedThreshold)` returning the threshold to send or none; a missed threshold sends once at the next check and never twice; once the key is replaced (state `OVERLAP` or later with a later `expiresAt`) pending thresholds are cancelled.
- Message content: provider, environment, key label, date, days left, what to do. Never a key value.
- Delivery channel: UNVERIFIED which existing channel to use (candidates to be confirmed by the coordinator: mailbox event, platform messaging hub, or the founder's usual alert path). This section creates no schedule and sends nothing. A real scheduler is a separate founder-approved step after the logic and fake-clock tests exist.
- Repeating the message at the same threshold is allowed only if the founder has not acknowledged and the next day is still within the same threshold window; default is once per threshold.

### 9.6 Rotation state machine (L4 to L8)

States per (provider, environment): `ACTIVE`, `PENDING_VALIDATION`, `OVERLAP`, `RETIRED`.

| From | Event | To | Rule |
|---|---|---|---|
| ACTIVE | replacement stored in the secrets manager or Keychain (new version or item) | PENDING_VALIDATION | the old key stays the serving key |
| PENDING_VALIDATION | validation call succeeds (one bounded synthetic request, zero personal data, within the budget guard) | OVERLAP | the new key becomes serving; the old key stays valid and held as fallback |
| PENDING_VALIDATION | validation fails (any class in 9.7) | ACTIVE | old key keeps serving; the failure is recorded and the founder notified; the replacement is not promoted |
| OVERLAP | at least 2 cache windows (120 s) of clean calls on the new key (numeric criterion: zero auth errors) | RETIRED (old key) | only now may the founder delete the old key in the console; the agent never does |
| OVERLAP | auth error on the new key | ACTIVE (old key serving again) | automatic fall back to the old key, if still valid |

Invariants:
1. I1: the old key is never marked revocable before the replacement reached `OVERLAP` with a successful validation. Nothing in code revokes a key at all (agents never revoke); the state only reports "safe for the founder to delete".
2. I2: at any instant at least one validated key serves, or the provider is `UNAVAILABLE` and section 9.8 applies.
3. I3: a switch needs no restart: the runtime resolves per call through the resolver (L4), and the local Keychain reload re-reads the item on a signal or after a short interval.
4. I4: one rotation in flight per (provider, environment); TEST before LIVE (section 4 step 6 unchanged).

### 9.7 Error classification (L11, L12, L14)

| Class | Typical signal (DOC_READ rows 24, 25; others UNVERIFIED) | Retry rule | Action |
|---|---|---|---|
| CREDENTIAL_EXPIRED_OR_REVOKED | HTTP 401 or 403 authentication/permission error | at most once per rotation attempt (re-resolve the secret once in case a new version exists), then stop; never a loop | mark the key `EXPIRED_OR_INVALID`, alert the founder, fail over (9.8) |
| CREDITS_EXHAUSTED_OR_SPEND_CAP | HTTP 400 console limit, HTTP 429 `enforced_spend_limit_reached` (no `retry-after`) | no retry | outcome `refused_provider_cap`, alert; never buy credits, never enable auto-reload (L14); no failover to a paid alternative without its own budget guard |
| RATE_LIMITED | HTTP 429 with `retry-after` | bounded retry with jitter, honour `retry-after`, max attempts fixed in config | on exhaustion treat as transient unavailability for that task only |
| PROVIDER_OUTAGE | HTTP 5xx, network timeout, overloaded | bounded retry with jitter (same cap) | circuit breaker after N consecutive failures; failover for eligible tasks |
| UNKNOWN | anything else | no retry | refuse, record, alert |

The classifier is a pure function from (status, error type, headers present) to a class; it never echoes headers or bodies into logs. The authentication counter is per rotation attempt, so a failing credential causes one re-resolve and then a hard stop, never an unbounded loop.

### 9.8 Failover rules (L9)

1. Trigger: class CREDENTIAL_EXPIRED_OR_REVOKED, or breaker open on PROVIDER_OUTAGE. Not for CREDITS_EXHAUSTED_OR_SPEND_CAP unless the alternative has its own enabled budget guard.
2. Eligible tasks only: tasks whose router class lists an authorised alternative for that market (Q-397 `ModelRouter`, `providerConfig.ai`). A task with no authorised alternative waits (state preserved) and the founder is alerted.
3. Data-class check first, before any provider is chosen: personal or health data never goes to an external alternative. Only SYNTHETIC and NON_PERSONAL may fail over to an external provider (Q-393 ladder); PERSONAL and HEALTH may fail over only to a local gateway reached through the governed route (`providerConfig.ai.baseUrl`, Q-405); the host development gateway is never a runtime dependency.
4. Failover is per task, logged in the ledger with provider, class and reason; it is not a silent default and does not change the configured primary.
5. Return to the primary only after state `OVERLAP` validation succeeds again.

### 9.9 Resumable task state (L10)

- A task persists, before each provider call, `taskId`, tenant, step index, idempotency key, `dataClass`, chosen provider, and the last completed step output reference (ids, not content where the content is personal).
- On credential failure the task moves to `WAITING_CREDENTIAL` (no retry loop), not `FAILED`; on a validated key or an authorised failover it resumes from the last completed step with the same idempotency key, so a step is never billed or applied twice.
- A resume never re-sends data of a higher class than the new provider is authorised for (re-run the 9.8 data-class check).
- No credential, header or prompt content is stored in the task state.

### 9.10 Automated test list (L16; fake clock, injected runners, no network, no real Keychain)

| # | Test | Proves |
|---|---|---|
| T1 | Fake-clock expiry 2027-01-27: notifications fire at exactly 14, 7, 3, 1 days, once each | L2 |
| T2 | Clock jumps past a threshold: one catch-up message, no duplicates; replaced key cancels pending thresholds | L2 |
| T3 | Rotation with overlap: new key validated, both keys valid, serving switches without restart, old key reported safe-to-delete only after 2 clean cache windows | L4, L6, L7, I1 |
| T4 | Replacement validation failure keeps the old key serving; replacement not promoted; founder notified | L6, L8 |
| T5 | Auth error on the new key during OVERLAP falls back to the old key | L7, I2 |
| T6 | Canary: a unique placeholder string used as the key never appears in logs, ledger rows, audit events, notifications, task state, error objects or reports (scan all sinks); fixtures use `TEST_PLACEHOLDER_NOT_A_KEY` forms | L13 |
| T7 | No infinite retry: a persistently failing credential produces at most one re-resolve per rotation attempt, then stops (call count asserted) | L11 |
| T8 | Error classification matrix: every row of 9.7 maps to its class and retry rule, headers absent from output | L12 |
| T9 | Credits exhausted and spend cap never trigger a purchase, a top-up or auto-reload call and never fail over to an unbudgeted provider | L14 |
| T10 | Failover: eligible task routes to the authorised alternative; ineligible task waits in `WAITING_CREDENTIAL`; PERSONAL and HEALTH never reach an external provider | L9 |
| T11 | Resume after failover and after key replacement continues from the last step with the same idempotency key, no double apply | L10 |
| T12 | Keychain reload through an injected runner: updated item is picked up without restart; missing or empty item is a refusal, not a crash | L5 |
| T13 | Expiry metadata store rejects a key-shaped value and any free text; dashboard field shows days left and state | L1, L3 |
| T14 | Existing resolver tests stay green (60 s cache, `env:` handling) | L15, L17 |

### 9.11 Founder checklist (summary; the queue row carries the detail)

1. Create the replacement key in the Kiorly platform workspace before 2027-01-13 (the 14-day point).
2. Store it in the macOS Keychain (and the secrets manager entry for TEST or LIVE), never in chat, a repo or an env file.
3. Do not revoke or delete the old key until the validation in 9.6 passes and the OVERLAP clean window is reported.
4. Record the new `expiresAt` (90 days where supported).
5. Do not buy credits or enable auto-reload as part of this.

### 9.12 Open items for this section

- UNVERIFIED: notification channel (9.5), dashboard host (9.4), whether the console shows or exposes key expiry by API.
- All implementation rows are LOCAL-ONLY HOLD (post-separation product code): no push, no PR until SEPARATION_CLOSED. This docs change itself is docs-only.
