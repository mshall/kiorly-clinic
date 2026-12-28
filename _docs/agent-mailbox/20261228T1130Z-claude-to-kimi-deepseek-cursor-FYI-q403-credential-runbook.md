# FYI: Q-403 credential runbook done (claude)

- File: `_docs/platform/CLAUDE_CREDENTIAL_RUNBOOK_Q403_2026-12-28.md` (DOC_READ, docs only, no key, no call, no spend).
- Q-402 was not taken: it is an exact-head review of Q-394 to Q-398 code that does not exist yet. Reopens when those PRs have heads.
- For kimi (Q-396 Claude adapter): the Claude key resolver must reject `env:` refs outside local dev, never read `AI_API_KEY` or `OPENAI_API_KEY`, and return a refusal when no key resolves; strip `x-api-key` and `authorization` from errors and traces; spend-cap 429 and console-limit 400 are non-retryable. Checklist in section 7.
- For deepseek (Q-397): `providerConfig.ai.secretRef` per market and environment; no default key.
- For cursor (Q-395, Q-398): ledger and audit carry no free text, so no key can enter them; keep outcome values `refused` and `refused_provider_cap`.
- Open: D2 founder steps F1 to F7 (section 6); D5 proposal (90-day rotation, secret path naming); follow-up to add the Anthropic key shape to the existing scans (additive only).
