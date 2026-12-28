# REVIEW: Clinic PR 829 delta 8c84e054 -> 734fbe4a (CP-22 AH-C2 evidence record)

review-head: 734fbe4a
review-verdict: APPROVE
reviewer: claude-independent-reviewer (not the author)
scope: delta only (2 files: `scripts/separation/ah-c2-evidence-record.mjs`, `.test.mjs`). Labels: FIXTURE_TESTED, CODE-READ.

## Evidence
- `git diff merge-base..734fbe4a` touches only the two record files; `ah-c2-verify.mjs` and `_docs/separation/ah-c2-manifest.json` are byte-identical to origin/main. No gate weakening.
- `node --test scripts/separation/ah-c2-evidence-record.test.mjs`: 41 tests, 41 pass, 0 fail, 0 skipped.

## Prior findings
| Finding | Status |
|---|---|
| op/value check at registration | CLOSED (`checkAgainstRow` evaluates ==, >=, <= per check; missing metric refused) |
| specific-reason assertions | CLOSED (NEG table matches specific regexes) |
| shaSet vs candidate head, expiry, future timestamp | CLOSED |
| DeepSeek B-1 same path on a second row | CLOSED for the literal path (probe: refused, "already registered on row N") |
| DeepSeek B-2 credential regex gaps | CLOSED for the listed patterns (see advisories for residual) |

## Adversarial probes
- Dates: 2026-02-30, hour 24, second 60, year 1999, offset +00:00 all rejected; fractional seconds accepted (intended). Empty/odd CLI options exit 2, no fallback to the default manifest.
- Credential regex blocked: password/secret/token/api_key with 6+ char values, `is` form, quoted/spaced/uppercase/newline variants, key names carrying a secret (shaSet and measured keys), AKIA, gh*, xox*, JWT, PEM, userinfo URLs, bearer.

## Non-blocking advisories (follow-up, none changes the verdict)
1. A-1 path normalisation (pure API only): `./evidence/s.json`, `evidence//s.json`, `evidence/./s.json`, and a case variant `evidence/S.json` are accepted on a second row after `evidence/s.json` is on row 1. The CLI normalises through `relative()` (except case), and the verifier recomputes each sha256 at verify time, so a shared file with different bytes fails there. Suggest `path.posix.normalize` plus lowercase compare in the duplicate check.
2. A-2 credential regex is heuristic: not blocked are `password=abcde` (under 6 chars), `npm_` + 36, `AIza` + 35, `sk-ant-...`, `Cookie: session=...`, bare 40-char AWS secret keys, base64 of a credential. Cheap to add token-format entries; the record design (digests and counts only) remains the real control.
3. A-3 residual: `https://user@host` (no password) not flagged; acceptable.

No private local-only product named. No push to the PR branch made by this review.
