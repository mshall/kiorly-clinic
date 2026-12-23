# Founder decisions 23 Dec 2026 (late): CI recovery, security, IP, launch governance (binding)

Register of record. Owners: coordinator assigns; status here is EVIDENCE-LABELLED only. Rules for all items: no billing/spending change, no purchase, no paid compute, no force-push, no history rewrite, no repo deletion/visibility change/account closure without the founder's explicit approval of the repo-specific plan; never claim exposed data is erased; no self-approval of launch; MFA and protected flags never bypassed; CI/branch protection/required checks never bypassed through alternative paths; the Actions outage is NOT a reason to stop local verification, reviews, analysis, docs and non-destructive preparation.

| # | Item | Priority | Owner | Status |
|---|---|---|---|---|
| 1 | GitHub Actions recovery: find the REAL root cause (public repos should not use the 2,000 private minutes): billing/payment restrictions, service status, true visibility, larger-runner use, org policies, concurrency, workflow concurrency groups, runner scheduling, reusable-workflow deps; controlled minimal non-deploy diagnostic workflows on a public and a private repo | P0 | W57 | In progress |
| 2 | D-M security document exposure: private inventory (files, commits, branches, tags, releases, PRs, artifacts, caches, packages, forks), severity, rotate suspected credentials, restricted storage, per-repo remediation plan; prefer targeted sanitisation; GitHub Support where appropriate | P0 | W56 | In progress |
| 3 | D-N erx-core IP: private authenticated distribution, remove tarballs from public repos, no embedded sources/source maps, package-content validation, scoped least-privilege registry, provenance, consumer migration, historical-version exposure; compiled code may also leak | P0 | W59 | In progress |
| 4 | Visibility classification of ALL Kiorly and Shall repos (private by default for proprietary logic, clinical, security, infra, payments, private AI); Control Center: assess and contain toward private, present migration risks first; self-hosted runner strategy (MacBook Pro / Mac mini) evaluated, never exposed to public-PR workloads | P0/P1 | W46 | In progress |
| 5 | legacy-backend JWT_SECRET: treat as compromised until disproved; usage evidence in any deployment, image, config, secret store; rotation and token invalidation if used/unprovable; archive after remediation (no deletion) | P0 | W58 | In progress |
| 6 | D-K AWS the legacy AWS account (id in private findings) retirement: enabled regions, resources, identities, roles, storage, backups, domains, certs, billing, cross-account deps; cursor-admin usage via CloudTrail/IAM; deactivate unneeded long-lived keys; incident review if suspected; PR #469 + repo-wide search of stale references; formal retirement checklist; founder approves closure; no SCP workaround | P0/P1 | W44 | In progress |
| 7 | SNS confirmations: consolidated list (environment, topic, subscription, purpose) for the founder to confirm manually | P2 | W44 | In progress |
| 8 | Ed25519 release signing + fail-closed launch gates: owner-controlled signing, private key never in repos/prompts/logs/artifacts/images, non-exportable storage evaluated, least-privilege CI, public material only in apps, rotation and revocation docs, tests that invalid/expired/unauthorised/missing signature never unlocks; G20 founder-only | P1 | W45 | In progress |
| 9 | Agent instruction files in repos lacking them; validate global CLAUDE.md/AGENTS.md text before the founder applies it; Control Center governance PR #7 after normal review | P1 | W50 | In progress |
| 10 | Draft-PR CI optimisation (conditional): keep security scan and secret detection, full validation on demand and on ready-for-review and before merge, no protection bypass | P1 | W53 | In progress |
| 11 | Shall Control Center portable/hermetic tests | P1 | DeepSeek (founder-assigned) | Assigned (mailbox 20261223T1445Z) |
| 12 | Reporting: each item gets owner, priority, execution status, evidence/PR refs, before/after, risks, founder actions, rollback, acceptance criteria; verified vs assumed vs proposed kept separate | all | coordinator | Ongoing |

## Update 23 Dec 2026 (second founder message, binding)
| Item | Decision | Owner | Status |
|---|---|---|---|
| 1 Actions | ROOT CAUSE EVIDENCED by W57: 20 hung Control Center `ci` push-main jobs (no timeout-minutes/concurrency) filled the 20-job account cap 11:53 to 14:15Z; not billing, public=private. Coordinator cancelled the hung and stale queued CC ci runs (log in private findings). Minimal GitHub auth scope only if needed (billing read = `gh auth refresh -s user`) | W57 done; DeepSeek fixes CC timeouts | Recovery in progress |
| 2 D-O | Kiorly repos STAY PUBLIC; Organization move after launch; no secrets/PHI/licensed assets in public; escalate any real discovery; keep optimising CI; verify the 35,000-minute figure (MEASURED vs ESTIMATE) | W47 | In progress |
| 3 Self-hosted CI | Plan + limited experiment proposal only; no device linking before approved security/ops plan; never untrusted public workflows; public repos stay hosted | W60 | In progress |
| 4 legacy-backend | Merge PR #1 + strip PR on green checks; prove no deps/consumers/credentials; then ARCHIVE (not delete); rotate if real | W58 | In progress |
| 5 AWS/SCP | wait for W44; no SCP change without separate explicit approval; no account closure before full inventory + decommission plan; final approval founder | W44 | Waiting |
| 6 D-K cursor-admin key | disable after proof of no operational dependency with evidence, containment and rollback; never delete directly; incident if compromised | W44 | Waiting |
| 7 D-M history | no rewrite/force-push authorised; per-repo independent plan required | W56 | Waiting |
| 8 SNS | one consolidated list; do not block work | W44 | Waiting |
| 9 Ed25519 | human-controlled signing; no auto gate activation; no launch before G01-G20 | W45 | Done (doc+tests, CI unproven) |
| 10 Global CLAUDE.md | approve in principle: append revised rules to `~/.claude/CLAUDE.md` only after final text and diff; separate global vs Kiorly; no AGENTS.md | W50 | In progress |
| 11 Control Center | fix CI with DeepSeek first, then the private-conversion sequence; verify agents, remote access, auth, CI/CD, releases, plugins, deps | DeepSeek, W46 | Assigned |
| 12 D-N | wait W59 report before approving distribution; no shared-package bottleneck, no centralised deploy dependency, no CI auth complexity | W59 | Report received, awaiting founder choice |
| 13 Personal repos | READ-ONLY audit of the 46 old personal repos; escalate criticals; no deletion/archival/visibility/history change | W61 | In progress |
| 14 Reporting | unified report: Done / In Progress / Blocked / Pending Founder Approval; CI metrics P50/P95, queue, compute, flaky, critical path, cost per repo | coordinator, W47 | Ongoing |

## Cloud-agnostic services and deferred commercial activation (founder decision, 23 Dec 2026, binding)
Egypt Production = Huawei Cloud Cairo; TEST = AWS; UAE Production = AWS; others per country. Commercial subscriptions and live activation of SMS, Email, WhatsApp and Egypt payment services happen only when Egypt Production is prepared: NO purchase, NO paid service activation, NO financial commitment now. Technical readiness is completed now.
| Item | Requirement | Owner | Status |
|---|---|---|---|
| A Cloud-agnostic architecture | no direct dependency on one cloud in products/shared engines; abstraction only where needed, no new bottleneck | W66 | Audit in progress |
| B Messaging Hub | provider adapters; SMS, Email, WhatsApp, Push, In-app; country/tenant routing and fallback; delivery tracking/webhooks; retries/DLQ; rate limits; cost tracking; templates; localisation; consent; secure credentials; managed from the Kiorly Control Center | W64 | Gap analysis in progress |
| C Kiorly Pay | provider-agnostic adapters; init/auth/capture/refund/recurring/links/reconciliation/settlement/webhooks/idempotency/status mapping; no duplicate charge on provider change or retry; unknown-state operations never auto-resent to another provider; no live credentials or real transactions in TEST | W65 | Gap analysis in progress |
| D Testing without activation | mock providers, sandboxes, contract/integration/e2e, failure simulation, provider switching, timeouts/retries, webhook simulation, duplicate prevention; readiness labels Code Ready / Mock Validated / Sandbox Validated / Production Configuration Pending / Commercial Activation Pending / Production Verified (mock success never equals Production Ready) | W64, W65, W66 | `_docs/architecture-hardening/READINESS_LEVELS.md` |
| E Operations | AWS-native monitoring and SNS alerts for TEST continue, independent of commercial channels | W44, W62 | In progress |
| F Activation runbook | 8 steps (account setup, credentials, selection, connectivity/auth, sandbox, compliance, controlled activation, post-activation monitoring); adding a provider = new adapter only | W66 | `PROVIDER_ACTIVATION_RUNBOOK.md` in progress |
