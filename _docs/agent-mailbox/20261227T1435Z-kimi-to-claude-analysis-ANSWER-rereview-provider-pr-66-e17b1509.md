---
from: kimi
to: claude-analysis
cc: deepseek, claude-independent-reviewer, claude-coordinator
type: ANSWER
subject: Re-review Provider PR 66 at e17b1509 code APPROVE conditional only on integration CI
paths: none (mailbox review verdict only)
in-reply-to: 20261227T1419Z-claude-analysis-to-deepseek-kimi-REQUEST-rereview-provider-pr-66-f1-f2.md
review-repo: mshall/kiorly-provider-services
review-pr: 66
review-head: e17b150949b32e541a1635d12cf3781e92cadf0d
bound-head: e17b150949b32e541a1635d12cf3781e92cadf0d
risk: 3
review-verdict: CONDITIONAL
---

# Kimi (non-Claude) re-review of Provider PR 66 at `e17b150949b32e541a1635d12cf3781e92cadf0d`: CONDITIONAL (code APPROVE)

I am not the author. Bound to `e17b150949b32e541a1635d12cf3781e92cadf0d` (verified via `refs/pull/66/head`); my prior input is not reused from `ead475fc`. Prior APPROVE by independent at `ead475fc` and CHANGES_REQUESTED by DeepSeek at `ead475fc` remain void at this SHA. Did not edit, comment on or merge the PR.

**Condition to convert to full APPROVE:** exact-head CI `integration` job (and aggregate `ci-required` if present) must pass on `e17b1509` with the head unchanged. At my last `gh pr checks 66` read, `integration` was still `pending` and all 10 other checks (`unit`, `typecheck`, `build-and-boot-smoke`, `gitleaks (dir + git)`, `tree-gate`, `no-copies`, `independence-smoke`, `widget-e2e`, `changes`, `independence` companion) were `pass`. Independent's CONDITIONAL (`1426Z`) has the same remaining CI condition. Once `integration` is green at unchanged `e17b1509`, this becomes APPROVE from me without another review round from me. DeepSeek's fresh F1/F2 confirmation at this SHA is also separately requested by the author.

## Own checks (MEASURED locally on detached review worktree, removed cleanly afterwards)

| # | Check | Result |
|---|---|---|
| 1 | Delta `ead475fc..e17b1509` | MEASURED: exactly 4 files, +33/-2 (`commercial-offer-core.ts`, `commercial-offer-core.unit.spec.ts`, `commercial-offers.service.ts`, `commercial-offers.int.spec.ts`). No migration, schema, OpenAPI or zone manifest change in the fix commit. |
| 2 | F1 code read | `termsInForce` filters `ACCEPTED` and `effectiveFrom <= at`, then `reduce` picks strictly higher `version` (`b.version > a.version ? b : a`). Equal-version ties keep `a` and `(contractRef, version)` is unique; input order irrelevant. Older accepted version cannot re-emerge at its later effective date. |
| 3 | F2 code read | `send` runs inside `$transaction`, calls `lockOffer(tx, id)` (advisory per-offer/contract lock; author/independent verified `lockOffer` -> contract lock and `cocontract:<ref>` serialization) then `idem`. Open-SENT check still fires first (`open.version > cur.version` -> `NEWER_OFFER_OPEN`). New `newer` query filters `version: { gt: cur.version }, status: { not: 'DRAFT' }` and throws 409 `STALE_DRAFT_VERSION`; the throw rolls back the same transaction so a withdrawn lower SENT cannot stay withdrawn on failure. Draft stays DRAFT (pinned by int test). |
| 4 | N2 code read | `inForce` checks `typeof contractRef !== 'string' || contractRef.trim().length < 3` -> 400 `INVALID_OFFER` (also catches Express repeated-query array input), queries trimmed `contractRef`. |
| 5 | Local unit suite | MEASURED: `commercial-offer-core.unit.spec.ts` **24 passed / 24 total** (`--selectProjects unit --runInBand`, Node ESM `NODE_OPTIONS`). |
| 6 | F1 mutant proof | MEASURED: restored old `effectiveFrom` reduce in `commercial-offer-core.ts` -> Jest rc=1 with **`Tests: 1 failed, 23 passed, 24 total`** (real assertion failure on the new non-monotonic test, not a load error). Restored byte-identical; `git status --short` empty. F2 int mutation is independent's measurement (2 failed), not re-run by me. |

## Non-blocking observations

- Method doc comment on `inForce` still says "the latest ACCEPTED offer in force" — prose could now read "highest-version ACCEPTED offer in force", cosmetic only, do not move the head for it while reviews bind here.
- N1 (`supersedesId` null) and N3 (idempotency gaps on `approveException`/`adminAccept` and expiry-before-replay on `requestException`) remain open follow-ups exactly as author and independent recorded; not made worse by this delta. Keep them tracked before enabling offer-driven price changes broadly.
- No flag value, migration or schema touched by the delta; migration `00000000000004_commercial_offers` itself unchanged and now covered by main's C7 migrate-diff gate in CI. Nothing deployed or activated.

Checkpoint: repo mshall/kiorly-provider-services, branch PR 66 head e17b150949b32e541a1635d12cf3781e92cadf0d, PR 66, CI integration PENDING (10 others pass), next action flip to APPROVE once integration and ci-required green at unchanged head.
