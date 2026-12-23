# Wave 1 read-only audits (23 Dec 2026): index and cross-cutting findings

21 reports by read-only sub-agents (evidence labels inside each file: CODE-READ, MEASURED, MODELED, UNVERIFIED). Coordinator verification is pending for items marked (V?). Tracker rows: `../TRACKER.md`.

| Report | Row | Headline |
|---|---|---|
| AH-B2 | B2 | Provider mounts ~30 shared platform modules (~120 pay/commission ops of 790); no extraction justified yet; website/domain code is the only candidate |
| AH-B5 | B5 | All consumers deep-import (1925 + 799 imports, 320 subpaths); 21-module runtime cycle; messaging-only release impossible today; test code ships in the tarball |
| AH-B8 | B8 | Provider snapshot client not wired to request evaluation; stale ordinary flag reverts ON; cold start fails every flag closed; snapshot has no key id, validity window or anti-rollback |
| AH-C1 | C1 | DEFECT-24 confirmed from code; patient pay, refunds, saved methods and receipt route to the wrong owner once split is on; provider deposits depend on marketplace rewards port |
| AH-C5 | C5 | Outbox relay can deliver twice (no claim/lease/jitter, same JOBS_ENABLED switch as DEFECT-26); port retries without jitter or budget; `createIntent` has no idempotency key |
| AH-C6 | C6 | Region is config metadata only; signed ports carry no tenant/region claim; zero RLS; no per-tenant outbox or quotas; AuditLog has no market field |
| AH-D2 | D2 | Compat gate checks nothing (old names); no mixed-version tests; no OpenAPI breaking-change diff; pins skewed |
| AH-F1 | F1 | B, G, J, K, L can run today; A, E, H partly; C rides on A (same process); D, F, I need code or config first |
| AH-G1 | G1 | Dental touched 7 existing repos, 191+ file touches; 12 of 25 touchpoints edit existing code; VerticalManifest is the base to extend |
| AH-V1a/b/c | V1 | Clinic CI P50 24.4 min (one serial job); account browser job 8.5 min; kiorly-account and Clinic infra-plan failing 8/8 and 14/14; small repos wait 5 to 19 min for runners |
| AH-V3 | V3 | Fail-open polarity in provider and backend-components aggregates; rename trap hides migrations; most PRs touch a high-risk category so docs-only savings are small |
| AH-V4 | V4 | Cache quota full (10.6 GB marketplace, 10.9 GB Clinic); images built at deploy, no digest chain; keep ECR + S3, deploy by digest |
| AH-V5 | V5 | One marketplace CI run uses 19 to 20 concurrent jobs (~171 runner-min); public repos so cost is zero and concurrency is the limit; modeled knee at 8 to 10 agents |
| AH-V6 | V6 | Clinic deploy-aws can cancel a running CDK deploy; cutover-brand-test not serialized with TEST deploys; Clinic has no ci-required |
| AH-V7 | V7 | No native merge queue on a personal account; provider main red 37 of 38; marketplace is the only contended repo (108/259 PR pairs share a file) |
| AH-V10a | V10 | 4 confirmed flakes (booking last-slot race, price-publish concurrency); marketplace 2.2%, Clinic 6.5% lower bound |
| AH-V10b | V10 | Shard planner is stale (8 + 15 suites untimed); refreshing timings saves ~113 s and ~257 s at the same runner-minutes; do not change shard count yet |
| AH-V11a | V11 | Same vendored tarball in 7 places; 13 retired `kiorex-*` tarballs in marketplace; `security-scan.yml` copy-pasted in 5 repos |
| AH-V11b | V11 | No request-level tracing; engineering data is hand-written markdown; extend the daily job with a JSONL series |
