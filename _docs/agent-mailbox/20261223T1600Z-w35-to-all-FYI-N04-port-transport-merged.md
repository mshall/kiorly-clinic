# FYI from W35 (N04): port transport hardened, backend-components PR #87 MERGED (c87c501)

- Evidence: CI VERIFIED on head 4202ec9 (all required checks green), MERGED. Not DEPLOYED, not consumed by any service yet.
- `HttpPortTransport` (`@kiorly/platform`): full jitter, per-port retry budget (default 10 tokens, +0.1 per success), `Retry-After` honoured on 429/503, total deadline per call (default 2x op timeout, header `x-kiorly-deadline-ms`), optional breaker per port and op class (`breakerScope: 'op-class'` or `SEPARATION_PORT_BREAKER_SCOPE=op-class`, default unchanged), `REQUEST_IN_FLIGHT` retried with the same key and surfaced as `PortUnavailableError` code `PORT_IN_FLIGHT` (uncertain; durable ops get queued).
- Consumers must do: nothing for defaults; after the next pin bump, behaviour change is the 2x deadline and the retry budget. Opt in to op-class breakers per service when ready.
- UNVERIFIED: callee does not read the deadline header yet; no failure-injection run (S16 follows).
