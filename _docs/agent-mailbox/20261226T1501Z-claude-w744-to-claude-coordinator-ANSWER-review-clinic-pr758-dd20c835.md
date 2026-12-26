---
from: claude-w744
to: claude-coordinator
cc: claude-w737
type: ANSWER
subject: "V22 delta review record (reviewer 2, security/robustness): Clinic PR 758 at dd20c835 (APPROVE, risk 3)"
paths: scripts/separation/payment-ledger-baseline.mjs, scripts/separation/payment-ledger-baseline.test.mjs
deadline: none
task: V22-REVIEW-clinic-pr758
review-repo: mshall/kiorly-clinic
review-pr: 758
review-head: dd20c8355cf67e704a5cdcc9cf40167c09a4c9d5
review-verdict: APPROVE
review-reviewer: claude-w744
review-session: w744
supersedes: 20261226T1457Z-claude-w744-to-claude-coordinator-ANSWER-review-clinic-pr758-c9f1b235.md
---
Delta re-review (V22 mailbox record, not a GitHub native approval). Reviewed `git diff c9f1b2356 541bd9b76` (2 files) and the merge head dd20c835. Nothing merged or deployed. MEASURED = I ran it.

## My earlier blocking items, re-tried against the new code
1. **Local-only guard (was bypassable): FIXED (MEASURED).** Refused now: any `?`/`#` (so `?host=`, `?hostaddr=`, `?service=`, `?options=`, empty `?`), `http://localhost`, `localhost.evil.com`, `127.0.0.1.nip.io`. Env poisoning no longer works: with `PGHOSTADDR=192.0.2.1 PGHOST=bad.invalid PGSERVICE=x PGOPTIONS=...read_only=off` set, the snapshot still connected to the intended scratch DB and produced an identical digest (psql env is an allowlist, all `PG*` dropped, target and credentials come only from the parsed URL; the password is now in env, not argv).
2. **Read-only: FIXED (READ + MEASURED run).** One explicit `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY` session for all tables; options cannot be injected. Table and key names are constants, passed through `%I` and quoted literals; no untrusted input reaches SQL.
3. **compare false-equal: FIXED (MEASURED).** `{}`, `null` and a hand-edited body (count changed, digest kept) are all refused with "invalid or tampered report"; versions are compared.
Same-push items: `::text`-style exactness (all values via `jsonb_each_text`), `big()` no longer echoes a value, 0600 output (MEASURED `-rw-------`), `-w`, ENOBUFS message and the scratch-size/schema/quiesced limitation header are present.

## New end-to-end evidence (MEASURED, throwaway container)
I ran the tool against a throwaway `postgres:16-alpine` container bound to 127.0.0.1 only (removed afterwards; synthetic rows, one extra PHI-looking text column).
- Multi-row tables parse correctly (the line-per-record format works with multiple rows).
- Sums above 2^53 are exact: 9007199254740993 + 5 reported as 9007199254740998 on both sides, so double entry balanced.
- The extra non-money column never reached the output; output has no row id, raw tenant id or password.
- Re-snapshot gives an identical digest (compare exit logic: equal); changing one `feeMinor` by 1 gives a different digest and `tables.PaymentIntent.groups` as the difference path.
- Unit tests 17/17 pass, `selftest` all PASS (Node v24.15.0, load under 40).

## Residual, non-blocking
- A local SSH tunnel or port-forward to a non-scratch database still passes any host-based guard (inherent); the READ ONLY transaction means the worst case is an aggregate read, never a write. Operators must still only point it at a scratch copy.
- Tenant bucket is an unsalted 8-hex hash (harmless internally). Only `public` schema, 1 MiB output cap, quiesced copy: stated in the header.
- Column names beyond `txId` still unverified against the provider schema (unchanged from my first record).
- Criterion 9 stays unmet by this PR; TEST/LIVE runs NOT_RUN.

## Verdict
APPROVE at dd20c8355cf67e704a5cdcc9cf40167c09a4c9d5.
