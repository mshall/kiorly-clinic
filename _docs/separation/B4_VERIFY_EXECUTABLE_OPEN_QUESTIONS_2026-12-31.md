# B4 `b4-verify` executable: open interface questions (31 Dec 2026)

Author: `claude`. **Docs only. DRAFT.** Nothing run on TEST, LIVE, AWS or any database; no secret. No AH-C2 criterion marked MET. Task: AH-C2 matrix item 5 (R-B4-1). Statuses: implementation NOT_BUILT (blocked on the questions below); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

## 1. Why no code was written

Audit on `origin/main`: no `b4-verify`, no `marketplacesplit-b4-*` file exists; sibling scripts under `scripts/separation/` are `node:test`, zero-dependency `.mjs`. The spec (`B4_VERIFY_DOCUMENT_SPEC_AND_RUN_SHEET_2026-12-31.md` section 3) defines a different artefact from the one requested: an SSM shell document (`kiorly-test-marketplace-split-b4-verify`) that queries PostgreSQL live, reuses `marketplacesplit-switch-lib.sh`, prints `b4_<check>=PASS|FAIL|INFO` rows and `b4_verify=PASS|FAIL`, with exit 8 (probe failure), 1 (FAIL), 2 (unknown view), tested on a real PostgreSQL scratch. It gives no input format for an offline evaluator of recorded evidence. Writing one would mean inventing the interface, which the task forbids.

## 2. Open questions (each blocks a test-first implementation)

| Id | Question | Why the spec does not answer it |
|---|---|---|
| Q1 | Which artefact: (a) the SSM shell document of spec section 3, or (b) an offline Node evaluator over recorded evidence, or both (the evaluator as a parser of the document's rows)? | Spec and task differ; R-B4-1 text says "executable document, read only, real PostgreSQL test" |
| Q2 | Evidence input format for (b): recorded `key=value` lines per step, one JSON per step, or the mailbox text? Exact key names for C5, C6, C7, C8, C10, C11 | Only C1 to C4 keys are named in the sources (`installed_tables`, `table_set_differences`, `ledger_entries_ok`, `ledger_rows`, `b2_verify_counts`, `failures`, `skipped_table_absent`); hashes, orphan and FK counts, outbox ids, env database name have no key |
| Q3 | Exit codes: spec says 0 PASS, 1 FAIL, 2 unknown view, 8 probe failure; the task says 0/1/2. Which wins, and is a missing or malformed evidence file 2 or 8? | Conflict |
| Q4 | Expected values still unstored: C3 md5 (R-B4-2), C4 per-table counts after writes (R-B4-5), C8 target-side open outbox types (R-B4-4). May the evaluator treat them as INFO only, as the spec says, and never PASS? | Open risks, no decided fallback |
| Q5 | C5 rule depends on "no write since snapshot": how is that fact supplied (flag in the evidence, or derived from C4)? A wrong default gives a false PASS or false FAIL | Not specified |
| Q6 | C1 expectation of 314 user tables and owner `kiorly_marketplace_migrator`, C2 `failures=0`: fixed constants or read from `marketplacesplit-b2-tables.txt` and the manifest at the verified head? | Spec section 4 DRY_RUN mentions the table-count recheck only as a manual step |
| Q7 | Wiring: `scripts/separation/*.test.mjs` is picked up by which CI job or npm script (no entry was confirmed in this audit)? Needed to wire the tests "like siblings" | Not audited as pure read-only checkout work; ask the coordinator for the glob |

## 3. Proposed resolution (PROPOSAL, for the independent reviewers)

Build (b) as a thin parser plus rule engine in `scripts/separation/b4-verify.mjs` over the exact `key=value` rows the live document and `b2-verify` print (so it validates the recorded mailbox evidence offline), with INFO-only for C3 md5, C4 after writes and C8 target side, exit 0/1/2 and 8 mapped to 2 with reason `probe`, and the SSM shell document (a) as a separate later PR with the PostgreSQL scratch test. Needs a reviewer answer to Q1 to Q7 first.

## 4. Non-claims

No executable, no test, no window, no TEST or LIVE command, no AWS call, no flag or gate change, no criterion MET.
