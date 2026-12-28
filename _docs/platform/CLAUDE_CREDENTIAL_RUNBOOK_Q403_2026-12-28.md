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
