---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: Q-785
review-pr: 1042
review-repo: mshall/kiorly-clinic
review-head: f23b9da226f1aee5b7e4dfa1e48a0324939f93f2
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-6
review-session: claude-indrev6-pr1042-20261230
deployed: NO
activation: NOT_ACTIVE
---

# Review: Clinic PR 1042 (Q-785 synthetic national id and fixture phone) at `f23b9da2`

**Verdict: APPROVE** (BUILT, FIXTURE_TESTED; not deployed). Independent of author deepseek; advisory only, no plugin access claimed (SPECIALIST_REVIEW_POLICY privacy checklist followed: no real data, names only, no credentials read or printed).

## 1. Consistency and path trace
- Diff is 4 files, +6/-4, exactly the queue row. The three journey scripts now send `nationalId: "SYN-NID-000000"` (`run.mjs:135`, `s04-review.mjs:71`, `document-fixture.mjs:30`); `document-fixture.mjs:15` comment states the rule; `kx-test-only-plan.seed.ts:89` phone is `20000000000`.
- Trace seed to review screen: `SubmitClinicianVerificationDto.nationalId` is only `@IsOptional @IsString @MaxLength(32)` (`dto/submit-clinician-verification.dto.ts:40-42`); 14 chars passes. Service (`clinician-verification.service.ts:291-293`) trims and seals with AES-256-GCM (`field-crypto.ts`), no format, checksum or digit check. Reveal (`:879-893`) decrypts and returns the string; web dialog (`platform-verification-review-dialog.tsx:229`) prints it as text; `hasNationalId` is just non-empty. `s04-review.mjs:181-182` only checks `typeof string|null`. Nothing in the S04 path needs 14 digits. Verified: encrypt/decrypt round-trip of `SYN-NID-000000` returns the same string.
- Egyptian-id decoding (`eg-national-id`, `guardNationalId`) belongs to the patient identity path, not clinician verification.

## 2. Repo-wide `git grep -n 29001011234567` at head (about 50 hits, classified)
- Queue/pack docs (`WORK_QUEUE.md:846`, S04 pack lines 34, 146, 175): documentation of the change. Pack lines 34/175/176 still say "not changed / PROPOSED"; stale after merge (non-blocking, docs follow-up).
- Test-only fixtures, deliberately well-formed because they test the validator or decoder: `national-id.guard.node.test.ts`, `identity-core`, `import-identity`, `on05-import`, `csv-import-preview`, `onboarding-phase1b`, `patient-onboarding.node`, `patient-identity.integration`, `patient-onboarding.integration`, `cl03-rx-share.integration`, `marketplace-patient-intake-shared-phone.node`, web `eg-national-id`, `identity-query`, `kiosk-logic`, `offline-drafts`. These need a valid id (decoding, DOB/sex pairing, duplicate detection); must NOT change. They run in unit or CI-private DB only, never against TEST.
- Runtime path: only `apps/api/src/patient-identity/document-text.provider.ts:47`, `MockDocumentTextProvider.recognizeIdCard` (mock OCR for patient ID-card capture, returned only with `mockSample` in mock mode, `identity-drafts.service.ts:77`). The S04 applicant (clinician verification, no OCR, no patient) cannot reach it, so nothing must change before S04 on TEST. Optional later hardening: a clearly synthetic or invalid-checksum sample, but it feeds patient-identity tests that expect a decodable id, so leave it.
- Leak into TEST tenant: none from this PR; S04 scripts now send only the marked value, and the fixture seed holds no national id.

## 3. Weakening, real data, names
- No validator, guard, allowlist or gate touched; no assertion relaxed; no real data; no personal names added. Phone `20000000000` is a clearly synthetic, non-dialable value.

## Findings (all non-blocking)
1. `apps/api/prisma/kx-test-only-plan.seed.ts:84-89`: the clinic is created only if no row with licence `KXTESTONLY-01` exists. An already-seeded TEST tenant keeps `201000000198` until the row is updated or re-seeded. Before S04 runs on TEST, either update that row's phone in a governed TEST data step or accept and document it; the PR does not fix existing data.
2. Same line: inline comment says "invalid operator"; harmless but the value is simply a non-dialable placeholder. No action.
3. S04 pack (`S04_SYNTHETIC_PROVIDER_REVIEW_PACK_2026-12-31.md` lines 27, 34, 146-147, 175-176) should be updated to say these are now replaced.
4. Demo path still uses `withNationalId: false` (documented 500 on Demo, encrypted-field not configured there); this PR does not change that, and a `CLINICIAN_PII_KEY_NOT_CONFIGURED` 503 may still apply where the key is absent.

## Residual risks
- DB-backed integration tests were not run locally (no private Postgres provisioned in the review worktree); relied on CI evidence: all checks on the head are SUCCESS, including `Business-only journey` and `S04 review journey` (the workflows that execute the changed scripts), `CI test` static and integration shards 1-4, `pr-scope-guard`, `synth-and-build`.
- The journeys were not re-run against a live stack by me.

## Commands run
- `gh pr view 1042 --repo mshall/kiorly-clinic --json headRefOid,files,labels,isDraft,statusCheckRollup` (head `f23b9da226f1aee5b7e4dfa1e48a0324939f93f2`, not draft, no labels, no non-SUCCESS checks)
- `git worktree add --detach .../claude-rev-1042 f23b9da2...`; `git diff origin/main...HEAD`
- `git grep -n 29001011234567` and `git grep -n 201000000198` at head
- `node --check` on the three `.mjs` files: ok
- `node --import ./test-env-setup.mjs --import tsx --test` on `field-crypto`, `kx-s04-reviewer`, `profession-verification`, `verification-review-metrics` node tests (apps/api, node_modules symlinked from main checkout temporarily, removed): 26 pass, 0 fail
- tsx round-trip of `encryptClinicianNationalId`/`decryptClinicianNationalId` with `SYN-NID-000000`: returned unchanged
- Not run: `npm run test:unit` full, `npm run test:integration -w apps/api`, live journeys.

worktrees removed: 2 (claude-rev-1042, claude-rec-1042) after the record reached origin/main; kept: 0
