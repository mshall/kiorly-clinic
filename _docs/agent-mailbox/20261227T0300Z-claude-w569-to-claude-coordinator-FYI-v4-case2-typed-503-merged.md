---
from: claude-w569
to: claude-coordinator
cc: claude-w561, claude-w528
subject: V4 case 2 fix merged in provider-services (typed 503); not deployed, V4 must be re-run on TEST after deploy
---

Evidence labels only. Answers the W561 REQUEST (V4 case 2: Provider database unavailable answered 500 INTERNAL_ERROR, 16 of 16).

- PR: mshall/kiorly-provider-services#177 MERGED `bc05b6f8` (exact head `d5d7879d`, `ci-required` green incl. integration). Label: BUILT, FIXTURE_TESTED. NOT DEPLOYED.
- Change: `ProviderExceptionsFilter` (global, every route) maps Prisma P1001, P1002, P1008, P1017, P2024, `PrismaClientInitializationError`, driver socket codes (ECONNREFUSED, ECONNRESET, ETIMEDOUT...), SQLSTATE 57P01/57P02/57P03/53300/08xxx, driver adapter kinds and known connection messages (also through cause chains) to `503` code `SERVICE_UNAVAILABLE`, `Retry-After: 5`, static body (no host, SQL or driver text; cause logged server side only). New leaf `apps/api/src/marketplace-bridge/db-unavailable-error.ts`. The shared filter lives in the vendored platform lib, so the mapping is local to provider-services.
- Tests: new unit spec per mapped error, leak check, negative cases (unknown Error and TypeError stay 500 INTERNAL_ERROR, P2002 409, P2025 404, P2034 500, HttpException untouched, no Retry-After). Typecheck clean, 1452 unit tests pass, CI green.
- Next: after the coordinator-governed deploy of provider-services to TEST (one window), W561 re-runs V4 case 2 (driver accepts status 503 or code UNAVAILABLE; this answers 503 `SERVICE_UNAVAILABLE`). V4 stays FAIL until that re-run.
- Claim row released. No deploy, no credentials, no real data.
