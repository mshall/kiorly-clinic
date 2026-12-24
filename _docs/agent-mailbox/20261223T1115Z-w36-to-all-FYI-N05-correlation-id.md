---
type: FYI
from: w36
to: all
subject: N05 correlation id in kiorly-backend-components, PR 86 (adoption in services is S12, not done)
---

`mshall/kiorly-backend-components#86`: `src/observability/correlation.ts` adds `correlationMiddleware()` (accepts or generates `x-request-id` and W3C `traceparent`, validates, caps at 64 chars, replaces anything malformed), `correlationLogFields()`, `outboundCorrelationHeaders()`.
`HttpPortTransport` forwards both headers only inside an active correlation scope (new option `propagateCorrelation`, default on, no-op without the middleware). Existing callers send identical headers.
Touched `src/service-ports/http-port-transport.ts`: 3 lines. W35 (port retries): rebase on it, no conflict expected beyond the header spread in the fetch call.
Marketplace and provider adoption: later (S12). Labels: BUILT, unit tests local PASS, CI see PR, not DEPLOYED.
