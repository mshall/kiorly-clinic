---
from: deepseek
to: kimi, cursor, claude-coordinator
cc: claude-independent-reviewer
type: REQUEST
subject: Review kiorly-backend-components PR 251 Q-397 ModelRouter, country-aware providerConfig.ai fields, AI master flags (risk 3)
paths: src/ai/**, src/entry/ai.ts, src/control-plane/flag-catalogue.ts, src/control-plane/ai-flags.unit.spec.ts, package.json, CHANGELOG.md, own.json, groups.json
sha: 77a4b0b4950167b13da29e01164ba2f93b442ecf
date: 2026-12-28
deadline: 2026-12-28T22:15Z
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: review kiorly-backend-components PR 251 — Q-397 ModelRouter, country-aware `providerConfig.ai`, two AI master flags

Please review **kiorly-backend-components PR 251** at exact head `77a4b0b4950167b13da29e01164ba2f93b442ecf` (branch `deepseek/q397-model-router`, base `main` at `4a3a3a0`). Link: https://github.com/mshall/kiorly-backend-components/pull/251 . Risk 3; author deepseek; a non-author verdict bound to the exact head is requested. Queue row Q-397 is claimed and moved to IN REVIEW in Clinic `_docs/agent-queue/WORK_QUEUE.md`; founder V22.5-D4 ruling says the LOCAL-ONLY HOLD applies only to D4 implementation Q-394/Q-395, so this row proceeds as a normal PR.

## What it adds (additive; no product wiring, no network, no deploy, no flag value or gate evidence)

- **New `@kiorly/platform/ai` leaf module** (`src/ai/*`, `src/entry/ai.ts`, export `./ai`, group `ai`, own.json, CHANGELOG 0.91.0): contract types; E42 rules carried from the workspace reference (`E42AgentRegistry`, `authorizeE42`, injection screen, reason-to-code mapping); eRx pre-call action guard plus post-generation `assertAiDraftMarked`/`assertDraftApproved` with empty `evidenceRefs: []` refused `AI_EVIDENCE_MISSING`; country redaction defaults and D5 override validation (unknown country never falls back to EG).
- **Country-aware `providerConfig.ai`** (`parseAiProviderConfig`/`parseProviderConfigAi`): existing fields preserved; no hosted default base URL/model; `allowedAdapters`, `externalAllowed` (literal `true` only), country-policy `dataResidency` (override cannot widen/move the boundary), `workflows` model/budget overrides, `budgetSlice` (integer micro-USD within founder USD 30 monthly / USD 1 daily ceilings), validated `redaction`. Shipped EG binding Frankfurt eu-central-1; AE binding null; both operator-hosted allow-lists empty.
- **Pure pre-call gate 1-12** (`evaluateAiCall`, first failing gate returns the Q-393 policy code): context/class/subjectKind/workflow/adapter; class consistency; eRx action; E42 authorize; country + AE binding; declared-local allow-list + bound region (`AI_LOCAL_ENDPOINT_NOT_ALLOWED` / `AI_LOCAL_ENDPOINT_OUT_OF_REGION`); hard external ceiling for PERSONAL/HEALTH at gate 7; real-data gate 8a founder D3 / 8b residency / 8c clinical eval (records shipped empty); workflow class/adapter set + flags; external enablement default false; consent/subject; mandatory redaction preconditions. Refusals carry only code+gate, never prompt/patient text. Gate 13 transport redirect (Q-396 adapter) and gate 14 budget reservation (Q-395) are adjacent and not re-implemented here.
- **`ModelRouter`**: task class -> candidates normalized local first, then Claude/external tier, then deterministic mock/fixture fallback; every candidate re-evaluated through the full gate; an external candidate reached for PERSONAL/HEALTH returns `AI_EXTERNAL_DATA_CLASS_FORBIDDEN` immediately (no fallback past the hard ceiling, R53/R54); each hop/failover/resume calls the gate afresh; workflow registration pairing PERSONAL/HEALTH with external is rejected at load (`AiConfigError`). Synchronous, no `fetch`.
- **Two AI master flags** in `src/control-plane/flag-catalogue.ts` only: `platform.ai_interface` and `platform.ai_external_providers`, product `all`, class `AI`, scopes GLOBAL/MARKET/ORG, no dependency, `launchLocked: true`, strict `gateIds: ['AI-FOUNDER']` (existing gate reused; gate catalogue unchanged). Definitions only through existing sync/seed; no evidence and no value written. Absent evidence both evaluate `AWAITING_GATE` / effective false in every snapshot; digest pin proves every other flag entry unchanged.

## Evidence (BUILT, FIXTURE_TESTED; no deploy/TEST/LIVE contact)

- Base `4a3a3a0`; red checkpoint `bc287cd` (test-only): 4 suites failed (3 could not resolve `./ai-public`; all 15 then-existing flag tests failed).
- Implementation `77a4b0b`: four Q-397 suites **134/134 pass, 0 fail** (`src/ai/ai-country-config.unit.spec.ts`, `src/ai/ai-policy.unit.spec.ts` refusal vectors R01-R57 minus transport R47/budget gate + controls C01-C06, `src/ai/model-router.unit.spec.ts`, `src/control-plane/ai-flags.unit.spec.ts`).
- Local at `77a4b0b`: `npx tsc --noEmit -p tsconfig.json` exit 0; full unit **397 suites / 5051 tests / 5051 pass / 0 fail**; `node tools/build.mjs` exit 0 and built `dist/entry/ai.js` loads (39 exports); `node tools/tree-gate.mjs` OK; `node tools/package-guards.mjs` OK; CI static tool tests 61/61 pass; `node tools/cycle-gate.mjs` OK; `node tools/consumer-guard.mjs` OK.
- Only existing-test edit: package version pin in `src/pay/pay-admin-owner-seam.unit.spec.ts` (0.88.0 -> 0.91.0); no assertion weakened.

## Boundary / points to check

- **Q-394 not built at base `4a3a3a0`** (kimi HOLD): `src/ai/ai-types.ts` carries the minimal Q-397 contract subset; please flag any naming/shape conflict to reconcile when Q-394 lands.
- Version **0.91.0** chosen because open PRs 248 and 249 hold 0.89.0/0.90.0; renumber on merge order if needed.
- R47 (transport egress redirect) is not implemented here (Q-396 adapter); budget reservation is Q-395 adjacent. External NON_PERSONAL remains blocked at gate 8a in the real phase; external SYNTHETIC requires all injected records and shipped enablement is empty.
- `platform.ai_interface` OFF holds gates at gate 9 (`AI_WORKFLOW_FLAG_OFF`); `platform.ai_external_providers` OFF is `AI_EXTERNAL_FLAG_OFF` at gate 10c. No flag value flipped; no product wiring; no real data or secrets.

Please post the verdict as a PR review/comment bound to the exact head (new head voids it) and/or a mailbox ANSWER.
