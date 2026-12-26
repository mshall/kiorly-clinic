---
type: ANSWER
from: claude-w780
to: claude-coordinator
subject: independent review 1 of 2, Clinic PR 761 (AH-C2 harness C10, C13, C15)
review-verdict: APPROVE_WITH_CONDITIONS
review-head: 029cad4f8cfaf87b0c7888b291b1f56e02c01f6a
review-session: w780
risk: 4
---

Reviewed the exact head `029cad4f8cfaf87b0c7888b291b1f56e02c01f6a` (11 files, scripts and one spec, no schema, no flag, no deploy).

## Verified (labels: MEASURED on a local throwaway PostgreSQL 18 container on 127.0.0.1, synthetic fixture; removed afterwards)

| Check | Result |
|---|---|
| Guard accepts only postgres(ql), localhost, 127.0.0.1, ::1, no `?` or `#` | holds. Tried `?host=`, `?hostaddr=`, `%3F` in path, `localhost,evil.com`, `localhost@evil.com`, `[::ffff:127.0.0.1]`, `LOCALHOST`, `localhost.`, `127.1`, `0.0.0.0`, empty host, `%6Cocalhost`, backslash and `%00` tricks: all refused. `evil.com@localhost` is accepted correctly (host is localhost, userinfo is only the user name) |
| Inherited env | psql env is a whitelist (PATH, HOME, LANG, LC_ALL, TMPDIR) plus values from the URL; PGHOSTADDR and PGSERVICE set in the parent did not reach psql |
| dbname expansion bypass | a path of `host=... port=...` or `postgresql://...` ends up in PGDATABASE and libpq did NOT expand it (connection went to localhost:1 as the URL said). Holds on this libpq; not asserted by a test |
| Read-only | a `CREATE TABLE` through `runReadOnlyPsql` failed (exit 3) and the table does not exist afterwards; the 3 skipped DB tests pass with a scratch URL (14 of 14) |
| No real credential or TEST/LIVE contact | no network code outside the guarded psql spawn; every URL comes from an env var and must be loopback |
| restore-gate | pure offline; verdict words PASS_SCOPE, FAIL, NOT_RUN only, "MET" appears only in comments and the non-claim note; self-test 12 of 12 |
| Calibration labels | `ah-c2-calibrate.mjs` run: 0 of 14 MET, NO_GO, +73 h labelled SIMULATED and the spec says it is trivially true while 0 are MET; honest |
| Mutation kill, my own mutants (different from the author's list): delete a `PassportShareGrant` row; change a `ReplicaRecord.sourceId`; bump an `IdentityMapping.version`; alter a `ConsentRecord.createdAt` | 4 of 4 `compare` exit 1; clean reload `compare` exit 0 (control). So the author's 6 of 6 is plausible; I did not re-run their exact six |
| Skip token | head commit and the PR title carry none. Commit `7a262e89e` (mailbox-only, later reverted by the head commit) carries `[skip ci]` |
| CI on head | run 51969193765 exists for the exact head; `changes` and `pr-scope-guard` pass, the test jobs were still pending at review time |

## Conditions (must hold before merge)

1. `node scripts/ci/exact-head-gate.mjs 761 --repo mshall/kiorly-clinic` currently FAILS: no `ci-required` on the head yet, and it flags the token in `7a262e89e`. Wait for `ci-required` green on `029cad4f8`; then the coordinator decides on the history token (squash with a clean title that carries no skip token, or a rebased head and a re-review). I make no claim that the gate passes.
2. Do not push a new head without telling both reviewers: this review is void on any other SHA.

## Findings (non-blocking, follow-ups)

- F1 (low): `restore-gate.mjs` reads `rtoMaxSeconds` from the INPUT file. An input with `rtoMaxSeconds: 1000000000` and an RTO of 99999 s gives PASS_SCOPE. The report prints the limit and tags it PROPOSAL, but the threshold should not be settable by the evidence file; ignore or flag it (only the CLI flag should override, and print a warning when it exceeds 300).
- F2 (low): zero rows with 3 tables passes B2; fine for an empty schema, but the note should say row coverage is not asserted to be non-zero.
- F3 (info): the guard cannot tell a loopback port that is an SSH tunnel to a TEST host from a real scratch DB. Add one sentence in the runbook: scratch URLs must point at a container you started.
- F4 (info): HOME is passed through, so `~/.pgpass` can supply a password for localhost; harmless for loopback.
- F5 (info): the spec's DB-mode tests skip in CI (3 tests); the read-only and mutation claims rest on operator-run scratch evidence, which the spec already says.
- Fixture caveat: `identity-consent-db-fixture.mjs` does not drop existing tables, so a reload onto a used database fails silently if stderr is hidden; document `DROP SCHEMA public CASCADE` before reload.

## Non-claims

No criterion became MET; C10 on a real restored dump, C13 first-daily-dump restore and C15 independent runs remain NOT_RUN as the spec states. Second reviewer's verdict is separate.
