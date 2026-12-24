# W401: docs-only change detection in Clinic CI (26 Dec 2026)

Evidence labels: MEASURED = read from real GitHub Actions runs (job start/end times); FIXTURE_TESTED = `scripts/ci/docs-only/allowlist.test.mjs` and `scripts/ci/ci-test-aggregate.test.mjs`. Timings vary with runner queueing; job-minutes are the stable figure.

## Change (PR 615, squash `e94ff71c`)
Allowlist in `.github/workflows/ci-test.yml` (mirrored in `scripts/ci/docs-only/allowlist.mjs`); `static` also skipped via `run_static`; always-on in `changes`: OpenAI key scan, Prisma pin, whole-tree secret-format scan, classification self-test; hard guard: `.github/` and `scripts/ci/` always code. No check renamed, no threshold lowered.

## Measured matrix (real runs)
| Case | PR / run | Jobs run | Jobs skipped | Job-minutes | Wall | ci-required |
|---|---|---|---|---|---|---|
| Before: docs-only, one `_docs/architecture-hardening` md | #604, run 51662437669 | 9 | 0 | 34.0 | 22.9 min (queued) | success |
| (1) After: docs-only (`_docs/agent-knowledge` md + handoff md) | #620, run 51686874699 | 3 (changes, CI test aggregate, ci-required) | 4 heavy (static, integration x4 counted as one matrix placeholder, money, e2e) | 0.6 | 1.7 min | success |
| (2) PR touching `apps/api/src/common/*.ts` (probe #619, closed) | run 51686682904 | 10 | 0 | 33.0 | 6.5 min | success |
| (3) PR touching a doc a test reads (`_docs/patient-first`, certification-claims lint scope; probe #618, closed) | run 51686677352 | 10 | 0 | 36.2 | 8.5 min | success |
| (4) PR touching `.github/workflows` (#615 itself) | run 51685264857 | all | 0 | full suite green | n/a | success |
| (5) Main / deploy path | `deploy-aws.yml` calls the reusable workflow with defaults (`run_static` true) | all | 0 | CODE-READ | n/a | n/a |

Docs-only saving: about 33 job-minutes per PR (34.0 to 0.6, MEASURED, about 98%). Case (5) is CODE-READ: `ci-test.yml` triggers on pull requests only.

## Classification table
| Path pattern | Class | Why |
|---|---|---|
| `_docs/LLM_HANDOFF.md`, `_docs/agent-mailbox/**` | docs | existing entries; tests use tmp fixtures |
| `_docs/{agent-knowledge,agent-onboarding,architecture-hardening,runbooks,kuxf,experience,ci-speed}/**/*.md` | docs | no reader (only comments or prompt text) |
| `_docs/ci-speed/*.evidence.json` | docs | no reader |
| `_docs/ci-speed/ci-budgets-*.json` | code | read by `scripts/ci-speed` |
| `_docs/flags/**` | code | drift test `ff-new-flag-default-enabled` |
| `_docs/kiorly-passport-scale/**` | code | passport gate in static job |
| `_docs/launch-gates/**`, `_docs/enterprise-launch-*/**` | code | launch-gates tests and registers |
| `_docs/{kiorly-provider-websites,business-growth,onboarding,patient-first,kiorly-global-mobile-brand}/**` | code | certification-claims lint scans them |
| `_docs/field-programme/**` | code | field-programme guard test |
| `_docs/{governance,ops,registry,i18n-fr-es,release-rollback,document-capture,test-flow}/**` | code | read by registers, scripts or tests |
| any other `_docs` path, `Docs/**`, root `*.md`, `apps/**`, `scripts/**`, `.github/**` | code | default is code |

## Red-first
Seven mutations of the allowlist (add `_docs/flags`; allow any `.md`; allow `apps/`; allow all ci-speed JSON; add governance; add a certification-lint folder; drop the hard guard) each fail the self-test (2 to 8 failing tests each, FIXTURE_TESTED).

## Risks
- A new reader of an allowlisted folder is caught only when it references the path literally; a dynamically built path would slip through (the self-test also matches `"_docs", "x"` forms). Review new test readers of `_docs`.
- Docs-only PRs no longer run typecheck or unit tests, which cannot be affected by allowlisted markdown.
- A head commit message containing the skip token suppresses the whole run (seen on #620 until a new commit); use the token only in the squash title.
- The composite action `changes` is pinned in `kiorly-workspace`; the extra `final` step adds the hard guard on top.
