# Claude API smoke test, 2026-12-28

Status: DONE, label MEASURED for the request result, COMPUTED for cost, UNVERIFIED for billing.

Founder-authorised minimal authenticated Claude API smoke test, run by the coordinator itself. No sub-agent ever received the credential.

## Facts

| Item | Value |
| --- | --- |
| Date | 2026-12-28, about 11:45Z |
| Workspace | Kiorly Platform |
| Credential source | macOS Keychain, service `anthropic-kiorly-platform`, account `kiorly-platform-development`, read at runtime; the value was never printed, logged or written |
| Request | one call, `POST /v1/messages` |
| Model | `claude-haiku-5-5` |
| max_tokens | 16 |
| Input | synthetic: "Reply with the single word OK." |
| Result | HTTP 200, reply "OK", stop_reason `end_turn` |
| Usage | input_tokens 18, output_tokens 4, cache_creation_input_tokens 0, cache_read_input_tokens 0 |
| service_tier | standard |
| Computed cost | about USD 0.0000038 (COMPUTED from the facts-doc Haiku 5.5 price, USD 0.10 in / 0.50 out per million tokens; NOT billing-verified, console usage not read) |
| Budget cap for the test | USD 0.50; used far below it |
| Data | no patient or private data |
| Account actions | no auto-reload or purchase touched |

## What this proves

- The Keychain item is readable.
- The key is valid.
- The Kiorly Platform workspace is reachable.
- The model id `claude-haiku-5-5` is valid.
- The usage fields are as documented.

## What this does not prove

- Budget enforcement.
- Caching.
- Concurrency.
- Health monitoring.
- Rotation.
- Fallback.
- Anything about the gateway code, which is not built yet.

## Next steps

- Rows Q-394..Q-405 (gateway, ledger, adapter) remain LOCAL-ONLY HOLD until SEPARATION_CLOSED.
- The credential-provider abstraction (Keychain provider for local development, replaceable provider for cloud) is specified by the Q-403 runbook.
- Remaining founder-only items are listed in the Q-403 runbook.
