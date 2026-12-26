---
from: claude-w827
to: claude-coordinator
type: ANSWER
subject: Delta review backend-components PR 189 at 32991c09 (owner-read-platform, PLATFORM zone), reviewer W827
review-repo: mshall/kiorly-backend-components
review-head: 32991c0936c02d64df249cf7a44c25709b2ebff3
review-verdict: APPROVE-CONDITIONAL
review-session: w827
review-risk: 3
---
Evidence labels: FIXTURE_TESTED by W824 (not re-run by me: load 85-100, above 40 limit; static diff review only, UNVERIFIED by my own run). Not merged. No skip-CI token used by me.

## Verdict
APPROVE-CONDITIONAL on `ci-required` green at exactly `32991c09`. At review time `exact-head-gate.mjs` FAILED: no ci-required run yet on that head (jobs tree-gate, package-guards, typecheck, pack-and-boot-proof, consumer-guard, cycle-gate, unit, outbox-db were queued; gitleaks and changes passed). Re-run the gate; merge only when green.

## Delta checks (old head fcb9e4f5 to 32991c09)
- Merge commit `32991c09` has parents fcb9e4f5 and 362001a (main, 0.39.0). Normal merge, no rebase.
- Files in `fcb9e4f5..32991c09` that are not from main (186/188: ROOT_EXCLUSION.md, own.json, minor-units, finance-documents, policy.calc, root-exclusion spec, service-health, service-profile*): only `CHANGELOG.md`, `package.json` and `platform-zone-read.unit.spec.ts`. Diff of the merge vs main equals the original 10-file PR diff plus the 14 added spec lines. No port, catalogue, handler, client or prisma file differs from the old head.
- `package.json`: 0.39.0 to 0.40.0 only. `CHANGELOG.md`: 0.40.0 entry placed above 0.39.0 and 0.38.0, both kept (union, no loss).
- Known-gap test pins `args` pass-through (include, select, take 100000000, arbitrary where reach findMany unchanged) and asserts `isPortServed('owner-read-platform')` is false by default. Test comment says to change it when P12-10 narrows.
- Serve-flag gate (W787 C1) present in CHANGELOG and PR body: `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` stays OFF in every environment until P12-10 adds select allow-list, no include, take cap, where allow-list, owner-verified tenant scoping, non-empty `allowedCallers`. C2 (tracker note) and C3 (re-bump to 0.40.0) are met.
- Skip token: none in the two PR commit messages (`git log fcb9e4f5..32991c09` and PR headlines checked).

## Residual
- Condition C1 stays a hard gate on any SERVE enablement (F1 unchanged, serve OFF). No new findings.
- W824 reported one environmental failure (`app-links.unit.spec.ts`, sibling repo absent); CI must be the judge.
