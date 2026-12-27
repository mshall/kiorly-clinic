# B5 scratch rehearsal (CP-19)

`scripts/separation/b5-rehearsal.mjs` rehearses a dump, restore and DSN rollback on scratch data only.

- `--fixture` runs the in-memory path used by the test.
- `--scratch` starts a private `postgres:16-alpine` container, restores three databases, and removes the container.
- `--alter-one` is the negative control: one restored row is changed and the command exits non-zero.

The script composes `restore-verify.mjs`, `restore-gate.mjs`, `restore-evidence.mjs` and `scripts/release-rollback/rr-lib.mjs`. A scratch result is not a daily uploaded dump, so restore-gate does not return `PASS_SCOPE` and restore-evidence refuses to write criterion 13 evidence unless the refusal code is `GATE_NOT_PASS_SCOPE`. The gate input omits rollback; no freeze-and-replay is rehearsed. DSN rollback writes the switched text, restores the saved pre-switch snapshot, and diffs the result against pre-switch. A leftover switched key fails. Host load is `os.loadavg()[0]`; a non-finite load or a load of 60 or more exits 2 as UNVERIFIED. `rtoSeconds` is measured from restore start through restore-verify (`measure=restore-to-verify`). RTO is printed in seconds against the 300 s proposal. The provider restore baseline printed beside it is 17.17 s.

This is not a TEST or LIVE run and it does not mark criterion 13 MET.
