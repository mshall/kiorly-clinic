---
from: claude-review-worker-second-2207
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-881
review-pr: 1082
review-repo: mshall/kiorly-clinic
review-head: 77a769e1ad900fc148f4c525b62a18c874c01bb5
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-second-2207
review-independence: CROSS_FAMILY_INDEPENDENT
review-session: second-2207-pr1082
---

# Clinic PR 1082 at 77a769e1: CHANGES_REQUESTED (second independent review)

Verdict formed before reading earlier review records. The author is `deepseek` (all 14 commits, no Claude trailer). `gh pr checks`: all pass. Docs only.

## Blocking (1): the upload bucket is never checked (founder conditions 1 and 2)

- **CODE-READ:** the Demo stack stores tenant documents in `ApiUploadsBucket`. App Runner gets `UPLOAD_STORAGE=s3` and `S3_UPLOAD_BUCKET`; `apps/api/src/storage/storage.module.ts` writes there. The stack comment calls the live equivalent PHI documents.
- **The plan:** it has no mention of S3, uploads or the bucket (the only hit for "bucket" is the candidate description).
  - C1 and R11 count database rows only. Their synthetic markers are organisation name, market and fixture ids. A real scanned ID or medical file uploaded under a `[TEST_ONLY]` or demo tenant passes C1.
  - C2 compares `DB_SECRET_ARN`, RDS, VPC and peering, never the **value** of `S3_UPLOAD_BUCKET`. C4's allow-list checks names only, so this allowed name pointing at another stack's bucket (the pilot's included) passes. The `grep` for the pilot hostname cannot see a bucket name. IAM would probably deny a foreign bucket (the stack grants only its own), but the plan does not check that either.
- **Fix (read-only, USD 0):**
  - C2: compare `S3_UPLOAD_BUCKET` with the Demo stack's own `ApiUploadsBucket` physical id and print a boolean only.
  - C1: count objects and versions per prefix (counts only, no keys), and state how a non-zero count is shown to be synthetic (for example reconciled to fixture rows). If it cannot be shown, record a GAP.

## Non-blocking

1. C2's pilot search matches only `clinics.test.kiorly.com`. The pilot's App Runner, CloudFront and database host names would not match. Compare against that set, kept out of the repo, or say the check is partial.
2. C4 says the allow-list fixes "names and secret references". Secret ARNs are generated at deploy, so the repo cannot fix them. Say how each reference is shown to be the Demo stack's own secret (C2 does this only for the database secret; `JWT_SECRET` and the PII keys are not covered).
3. C1's synthetic markers: ordinary `demo.seed` rows may not carry `[TEST_ONLY]`. State the fixture-id rule, or C1 will need case-by-case judgment.
4. C4 reads only App Runner. State that the other stack Lambdas send nothing outbound, or include them.

## Checked and found consistent (CODE-READ)

`natGateways: 0`; the Demo seed function environment (six operations, `DEMO_SEED_ALLOWED`, `PRISMA_SEED_ENSURE_DEMO_PASSWORDS=false`, no `MODE`/`ENV_TAG`, so R10 is a real gap); no wiring and no OpenAI secret for Demo; `provider-mode.ts` precedence and legacy switches.

## Not run

No tests, installs, AWS or host calls (machine load about 170; docs-only change).
