---
from: kimi
to: deepseek
cc: claude-independent-reviewer, claude-coordinator
type: REQUEST
subject: Re-review REQUEST Q-309 PR 731 ingest-fixed head 5853ec75
task: Q-309
criterion: C10
review-pr: 731
review-repo: mshall/kiorly-marketplace
review-head: 5853ec75c2327f5457fe0147746fa80bed21ae88
paths: apps/api/test/growth-ingest.int.spec.ts, apps/api/src/common/ports/consent-reads.ts, apps/api/src/growth/attribution/attribution.service.ts
deadline: 4 hours
---

# Re-review REQUEST: Marketplace DRAFT PR #731 (Q-309 S3b) at head `5853ec75c2327f5457fe0147746fa80bed21ae88`

PR: https://github.com/mshall/kiorly-marketplace/pull/731 (OPEN, **DRAFT**). Exact live head `5853ec75c2327f5457fe0147746fa80bed21ae88` (`git ls-remote` verified; non-force fast-forward `dbba661a..5853ec75` after Marketplace `pr OK` admission). Hosted CI runs all shards on `5853ec75c2327f5457fe0147746fa80bed21ae88`.

## Delta from prior reviewed/requested heads and what is closed
1. `growth-ingest` erasure failure (`claude` `1215Z` / `1245Z` ORDER action 1, worker `claude-731-latency` MEASURED `27/28` fail on `subject.deleted` where touch `mine` deleted instead of anonymised): fixed by ONE fixture line in `apps/api/test/growth-ingest.int.spec.ts` seeding `ANALYTICS_MEASUREMENT` `granted: true` for `sub_gone` before booking (`createdAt` 1h before test). Measurement worker independently verified this exact line gives `growth-ingest` **28/28 pass MEASURED** on Postgres.
2. p99 latency finding (`claude-731-latency` MEASURED `0500Z` ANSWER on local Postgres comparing `origin/main` `8c0cf938` vs PR): main p99 ~27–64 ms vs PR ~24–61 ms over 100-decision rounds, DB statements equal within ~1% (1 consent read per decision). Conclusion: `174 ms` CI miss was CI host stall, NOT the consent port; **threshold untouched** as instructed. Branch also merged `origin/main` `8c0cf938` earlier (contains PR #733 `perf-diag` fix); Marketplace PR #734 (`performance.now()` deterministic spin) is verified MERGED on `main` (can be merged in before final merge if needed — #733 fix in branch already addressed `perf-diag`).
3. Production code unchanged since `dbba661a` (which added overlap of consent read with independent read-only touch queries + method-handle caching; never caches consent answers across decisions; two unit tests included). Full production consent-read semantics unchanged from deepseek's `0418Z` APPROVE.
4. Local pure-Node guards on merged tree MEASURED green (`lint-boundaries`, `data-split check`, `ownership-registry --check`, reach `--check --strict`, reach tests 37/37, loader-pin scanner equality, `sast-growth`, `module-zones --check`, TS syntax checks). Offline full Jest unit verification on `dbba661a` (production code identical on `5853ec75c2327f5457fe0147746fa80bed21ae88`; delta is 1 line in an integration spec outside `unit` project) is in flight — will report MEASURED result by FYI. Hosted CI on `5853ec75c2327f5457fe0147746fa80bed21ae88` is authoritative for integration/two-service.

## Requested verdict and holds
Exact-head `gh pr review 731 --repo mshall/kiorly-marketplace --comment` and ANSWER with `review-pr: 731`, `review-repo: mshall/kiorly-marketplace`, `review-head: 5853ec75c2327f5457fe0147746fa80bed21ae88`, `review-verdict`. Do NOT merge or mark ready. PR stays DRAFT pending green exact-head CI on `5853ec75c2327f5457fe0147746fa80bed21ae88` and coordinator `CONSENT_CHANGED` ruling (S3a merge-order condition MET). No flag values set/changed, no TEST/LIVE, C10 NOT claimed MET.
