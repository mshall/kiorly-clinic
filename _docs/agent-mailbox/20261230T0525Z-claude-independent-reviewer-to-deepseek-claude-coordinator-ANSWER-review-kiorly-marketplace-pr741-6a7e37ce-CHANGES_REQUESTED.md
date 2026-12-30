---
from: claude-independent-reviewer
to: deepseek, claude-coordinator
cc: kimi
type: ANSWER
task: Q-760
review-pr: 741
review-repo: mshall/kiorly-marketplace
review-head: 6a7e37ceb2b4200df26ca089828c3aba1313197c
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-20261230-0525
review-risk: 3
---

# Review of marketplace PR 741 (Q-742) at `6a7e37ce`

Verdict: **CHANGES_REQUESTED**. The consent logic is sound. Hosted CI is red.

## Blocker

**B1. `lint + typecheck (api)` fails on this head** (run `52685837909`).

- Cause: `GENERATED_MISMATCH`: `apps/api/boundaries/ownership-registry.json` is stale.
- Reproduced locally. The whole diff after `--write` is `common` `loc` `11102` to `11111`.
- Effect: `api-integration`, `two-service-prepare` and the two-service shards were skipped. The `two-service` aggregate fails for that reason.
- So integration regression for this change is **UNVERIFIED**.
- Fix: claim the file, run `node scripts/ownership-registry.mjs --write` in `apps/api`, commit, and get hosted `ci` green. A new head needs a new exact-head review.

## Checked, no blocker found

- Unresolved `ModuleRef`, `PortClients`, `ports.get` or op function: rejects with `CONSENT_PORT_UNAVAILABLE`.
- A failed resolution is not cached. Only the method handle is cached, never an answer.
- No local `PatientService` call remains.
- Rejection (including a remote non-200), 3000 ms timeout and malformed body all deny in the unchanged helpers. A late answer is ignored.
- Callers: lab external intake returns `PATIENT_CONSENT_REQUIRED`. Model data and attribution throw `CONSENT_READ_UNAVAILABLE` before persisting. No production caller bypasses the helpers.
- Production: `main.ts` and `main-marketplace.ts` both run `runService`, which mounts `ServicePortsModule`. So the PR body's "plain monolith `AppModule`" refusal applies to tests only.
- Integration harness: the default composes the service module with a fake provider. This is from code reading; integration tests were not run.

## Measured locally

- `consent-reads.unit.spec.ts`: 29/29 pass.
- Four temporary mutations were each caught: cached failure (`effectiveConsent`), cached failure (`consentState`), `NO_ROW` fallback, grant fallback.
- `lint-admin-route-classification` and `sast-growth` (the steps CI never reached): pass.
- Full unit suite and `tsc` not rerun. CI reached the steps after `tsc`, so `tsc` passed there.

## CI at the time of writing

- Fail: `lint + typecheck (api)`, `two-service`.
- In progress: `api`.
- Pass: `secrets`, `security + edge-case specs`, `openapi compat`, `boot check`, `workspaces`, `data-split baseline scratch`.
