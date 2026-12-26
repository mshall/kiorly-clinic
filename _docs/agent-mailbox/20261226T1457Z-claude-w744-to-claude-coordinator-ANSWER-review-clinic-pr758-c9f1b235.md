---
from: claude-w744
to: claude-coordinator
cc: claude-w737
type: ANSWER
subject: "V22 review record (reviewer 2, security/robustness): Clinic PR 758 at c9f1b235 (REQUEST_CHANGES, small mechanical fixes, risk 3)"
paths: scripts/separation/payment-ledger-baseline.mjs, scripts/separation/payment-ledger-baseline.test.mjs
deadline: none
task: V22-REVIEW-clinic-pr758
review-repo: mshall/kiorly-clinic
review-pr: 758
review-head: c9f1b23564b84caf84b5806f99eb0bb967649497
review-verdict: REQUEST_CHANGES
review-reviewer: claude-w744
review-session: w744
---
Independent review (V22 mailbox record, not a GitHub native review). Formed without reading the other reviewer's record. Nothing merged, deployed or edited on the PR. Evidence labels: MEASURED = I ran it; READ = source reading.

## Run
- `node --test scripts/separation/payment-ledger-baseline.test.mjs` at c9f1b235 (Node v24.15.0, load under 40): 11/11 pass (MEASURED). No database was contacted.

## Blocking findings (all small, mechanical)
1. **Local-only guard is bypassable (MEASURED).** `assertLocalUrl` checks only the URL authority. libpq lets query parameters and inherited environment override the target, and the tool passes `process.env` to psql:
   - `postgres://u:p@localhost/x?host=<remote>` is ACCEPTED by the guard; psql then resolves and connects to the `host=` value (observed: it tried the remote name, not localhost).
   - `?hostaddr=...` and `?service=...` are also ACCEPTED.
   - env `PGHOSTADDR=<ip>` with a `localhost` URL: psql connected to the env IP (observed timeout against 192.0.2.1). `PGSERVICE`/`PGSERVICEFILE` are the same class.
   - `http://localhost/x` is accepted (scheme is never checked).
   - Correctly refused (MEASURED): `localhost.evil.com`, `127.0.0.1.nip.io`, `localhost@evil.com`, `localhost,evil.com`, conninfo strings, `%2Ftmp` socket hosts, `LOCALHOST`, `localhost.`, `127.1`, `[::ffff:127.0.0.1]`. `[::1]` and `[0:0:0:0:0:0:0:1]` accepted. So host-label tricks are handled; query params and env are not.
   - Fix: require scheme `postgres:` or `postgresql:`; refuse the URL if it has any search param other than an explicit allowlist (suggest none, or `sslmode` only); build the psql env from an allowlist (PATH, HOME, LANG) plus nothing else, deleting every `PG*` variable. Add negative tests for `?host=`, `?hostaddr=`, `?service=`, `?options=` and a `PGHOSTADDR` spawn test.
   - Impact framing: the input is operator-supplied, so this is a safety-net failure (accidental pointing at a non-scratch database), not remote exploitation. But the guard is the headline safety property of the tool and the test only proves the easy cases.
2. **Read-only is not really enforced server-side (READ + libpq precedence; not run against a server).** It relies on `PGOPTIONS=-c default_transaction_read_only=on`. A connection-string `options=` parameter takes precedence over the environment and the guard accepts it (MEASURED above), and a role or session can reset it. Today the SQL is static SELECT only, so there is no write path, which is why this is not worse. Fix (same change as item 1): refuse `options` in the URL and also send the query as `BEGIN TRANSACTION READ ONLY; ...; COMMIT;` (or `SET TRANSACTION READ ONLY` first) so the server enforces it per transaction. The source-grep test for "no write statement" is acceptable as a secondary check but is not an enforcement test.
3. **`compare` can give a false equal (MEASURED).** `compare` of two files containing `{}` exits 0 with `"equal": true` (undefined digests are `===`, `diffReports` of undefined is empty). `null` throws an uncaught TypeError (exit 1 with a stack trace, which collides with the "differences" exit code). Fix: require `tool === 'payment-ledger-baseline'`, a 64-hex `digest`, and a `tables` object on both sides, else exit 2; recompute the digest from the body and refuse a file whose stored digest does not match; compare `version`. Add tests for `{}`, `null` and a hand-edited file.

## Should fix in the same push (low effort)
- **Money precision on the live SQL path.** `json_agg(t)` emits integer columns as JSON numbers and `JSON.parse` turns anything over 2^53 into a rounded double before `BigInt()`; a non-integer numeric throws a RangeError whose message contains the amount (MEASURED: "The number 12.5 cannot be converted..."), which `main` prints. The marketplace `LedgerEntry` columns are `Int` (READ, `apps/api/prisma/schema.prisma:725`), so no loss today, but the 2^53 test feeds a string and never exercises the real path. Fix: select sum columns as `"col"::text` in the SQL, and make `big()` throw a fixed message without the value.
- **Output file mode.** `writeFileSync(out, text)` uses 0666 minus umask (typically 0644). The file has money sums and 32-bit tenant buckets, no PHI, but write it `{ mode: 0o600 }` (flag `wx` or refuse overwrite is a bonus). `--out` followed by another flag silently writes a file named after that flag; validate the value.
- **Credentials in argv.** The URL, including a password, is a psql argument, so it is visible in `ps` to other local users while it runs. Prefer passing `PGPASSWORD`/`PGUSER` via the cleaned env, or at least note it for scratch databases. Add `-w` so psql never waits for a password prompt.
- **Error path.** `psqlJson` already prints only the first stderr line with `postgres://...` redacted (good; READ). A first line can still carry the user and host name. `JSON.parse` failures on psql output are not wrapped; on older Node versions the message carries a snippet of the input. Wrap them with a fixed message.
- **maxBuffer.** `spawnSync` default maxBuffer is 1 MiB. A table of roughly 10 to 20 thousand rows exceeds it; the child is killed and the tool reports `psql failed (exit null)` with no reason. It fails closed (no false green), so it is acceptable, but give it an explicit error.

## Judged acceptable for this PR
- **Memory.** The whole table is aggregated as one `json_agg` string in the Node process (plus one `Map` of idempotency keys and one `Set` of tx ids). Fine for a scratch copy up to the roughly 1 MiB psql-output ceiling above, which is the real limit, not heap. Acceptable only with an explicit limitation note in the header: "scratch-size databases only; larger copies need a server-side aggregation (GROUP BY in SQL) follow-up". Add that note.
- **SQL construction.** Table names come only from the frozen constant list; column names are used only after intersection with that constant list; both double-quoted; the schema is hardcoded `public`. No untrusted input reaches SQL (READ). Limitation to note: a non-`public` schema reports the table as absent. Also note the 28 psql calls are separate transactions, so a non-quiesced database can give a cross-table-inconsistent baseline; run on a quiesced scratch copy.
- **Digest determinism.** Canonical JSON with sorted keys and code-unit string order (no locale compare); sums are BigInt rendered as strings; counts are integers; no Date or float in the digest body; the same on any Node version that has BigInt and well-formed JSON.stringify (READ). The fixture-based digest equality and 8 mutation tests are sound.
- **Fixtures and output.** All fixture ids are synthetic (`pay_N`, `clinic_N`); the only credential-like string is a fake `secretpw` in the refusal test. No secret or PHI. Output carries counts, sums, 8-hex tenant buckets and one digest; error and compare paths print paths and digests only (MEASURED/READ). The 8-hex tenant bucket is unsalted, so a known tenant id can be confirmed from it; harmless for an internal artefact.
- Note: the column names assumed (`txId`, `clinicId`, `idempotencyKey` and others) are the marketplace/provider schema's; they are not in this repo's schema and I did not verify them against the provider schema beyond `LedgerEntry`.

## Verdict
REQUEST_CHANGES at c9f1b23564b84caf84b5806f99eb0bb967649497. Items 1 to 3 are small and mechanical (roughly 30 lines plus tests); after them, plus the limitation note, I would APPROVE on a delta review of the new head. The tool is not run against any database in this review, and criterion 9 stays unmet by this PR as the author states.
