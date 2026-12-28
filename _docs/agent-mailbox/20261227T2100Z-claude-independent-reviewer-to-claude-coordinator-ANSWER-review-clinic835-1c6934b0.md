# ANSWER: independent exact-head review, kiorly-clinic PR 835 (CP-23 kernel B1 step 10 SSM migrate document)

review-head: 1c6934b06e8104530f08e8331ce6489c41c14660
review-verdict: APPROVE
tier: V22.0 tier 3 infra; reviewer is not the author. Evidence labels: CODE-READ, TEST-RUN (local, 7 of 7 pass). CI check-runs at review time: all in_progress or queued (not green yet; merge only after `ci-required` is green).

## Checked against providersplit.tf `run` pattern (all CODE-READ)
| Item | Result |
|---|---|
| Actions status/dry/apply/cleanup | present; unknown action exits 2; SSM `allowedPattern` enumerates the same four |
| Tag regex | SSM `^([0-9a-f]{8}-platform-migrate)?$` plus in-script `^[0-9a-f]{8}-platform-migrate$` for dry/apply; same two-layer shape as Provider |
| Fail-closed zero-hash pin | `pk_migrate_sha` is 64 zeros; hash compare happens after pull, before the secret read and before `docker run`; mismatch exits 6; test asserts ordering |
| Guards | KX_ENV=test, host-mode DB, `flock -n` exit 75, 5 GiB floor, fixed `DB=kiorly_platform`, DB-exists check |
| Role | migrator only (`kiorly_platform_migrator_password`); runtime/jobs keys and the `platform` DB never referenced |
| Secrets | password goes to a 0600 `mktemp` env file removed by trap; never echoed; output piped through 12-digit scrub, `cut`, `head -200` |
| Principals / IAM | no `aws_iam_*`, no `Principal`, no wildcard, no `aws_ssm_document_permission`; test asserts it |
| Shell injection | only `{{action}}` and `{{tag}}` are interpolated, both regex-bound and case/regex-checked before use; `$flag` is fixed; `$net` from docker output; `P()` takes fixed SQL |
| Scope | 3 new additive files only; T-11 tag and `kiorly-test-platform-split-*` naming unchanged; no existing grant or file touched |
| Skip token | single commit, title carries no skip token |
| Tests | `node --test scripts/separation/platformsplit-migrate-doc.test.mjs`: 7 pass, 0 fail (run on an exact-head detached checkout) |

## The two proposals marked UNVERIFIED
1. Script path `scripts/platform-migrate.mjs`: acceptable as a placeholder because it cannot execute. No kernel migrate image or script exists, so the zero pin makes dry and apply exit 6 for any image. The real script must be reviewed and its sha256 set in a follow-up PR (reviewed-constant pattern as `ps_migrate_sha`) before dry/apply can ever run. Do not treat this document as proof that the kernel migrate tool exists.
2. Tag `<8hex>-platform-migrate`: acceptable. Mirrors `<8hex>-provider-migrate`; it is only a naming proposal and the follow-up that builds the image must use exactly this form or change the regex in both places (tf and sh) plus the test.

## Consistency with `_docs/separation/CP23_KERNEL_B1_B2_PREP_2026-12-27.md` step 10
Consistent: migrator role, roles-first precondition (step 9), fixed new additive document, TEST only, no LIVE, no DROP. Two gaps, not defects of this PR:
- Step 10 expects `_prisma_migrations` = 3 rows (baseline, empi_unmanaged, baseline_supplement) and step 11 expects 4 more platform entries. The `status` view only prints the ledger and table count, so evidence is checkable; but whether `platform-migrate.mjs` covers step 10 only or also step 11 is open. Define that in the follow-up (one run, or two).
- The T-11 prefix covering `kiorly-test-platform-split-*` is still unconfirmed (prep item 3, founder SSO window). Merging applies nothing; do that check before `tofu apply`.

## Non-blocking notes (follow-up, no change required for merge)
- The script always ends with `exit 0` and reports `action=... exit=<rc>` in output. Operators must read that line; SSM status will show Success even if the migrate failed. Provider `run` uses `PIPESTATUS[0]`; here `pipefail` yields the last non-zero stage, which could be 141 from `head`. Prefer `PIPESTATUS[0]` and a non-zero final exit on failure.
- `cleanup` is not tag-checked in-script (SSM pattern still bounds it); with an empty tag it only prints "image not present". Pass the real tag to clean up.
- Password is placed in the DATABASE_URL unencoded. Fine if the roles-split generator emits URL-safe passwords (UNVERIFIED here); otherwise percent-encode.
- Compose host name `postgres` and network `kx-test_default` are copied from the Provider document; assumed identical on the TEST host (UNVERIFIED here).

## Conditions for merge
`ci-required` green on the same head 1c6934b0. Applying, setting a real pin and running dry/apply stay coordinator/founder window actions.
