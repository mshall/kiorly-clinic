# REVIEW Clinic PR 829 (AH-C2 evidence record, CP-22) at 8c84e054

review-head: 8c84e054
review-verdict: CONDITIONAL
review-reviewer: claude-independent-reviewer
review-repo: mshall/kiorly-clinic
risk-tier: 3 (gate tooling): needs two distinct non-author approvals incl one non-Claude; this is one of them if converted.

Method: static read of the two new files at the exact head in a read-only detached worktree, plus one tiny node check (manifest round trip, regex probes). Tests NOT run: host load 25 on 18 cores (1.4 per core, above 0.75), so local test result is UNVERIFIED. Hosted CI at head: `changes` and `pr-scope-guard` SUCCESS; the `CI test` shards had no conclusion yet when queried (pending), so required CI is not yet evidence.

## Confirmed (code-read)
- Diff is exactly 2 new files; `ah-c2-verify.mjs` and the manifest untouched. Additive; no claimed file edited (only broad `scripts/separation` directory claims overlap, new files, same pattern as crit14).
- No skip-ci token in title or commit.
- Strict schema refuses: unknown keys, missing keys, non-integer or out-of-range criterion (15 refused), skipped > 0 or non-integer, actual != expected, MOCK kind and mockOnly, non-40-hex SHAs, non-ISO-Z timestamps, expiry <= start, non-finite metrics, credential-looking AKIA/PEM/key=value/postgres URL.
- Row cross-check matches verifier semantics for kind (requiredEvidenceKinds), environment (allowedEnvironments, so TEST rows need TEST), metric presence, per-repo sha presence.
- `register` is dry-run unless `--write`; sha256 from the same raw bytes the verifier hashes; same file with a different hash is refused; same hash is idempotent; input manifest not mutated; manifest re-validated after insert.
- Paths: record path must be relative, no `..`, inside manifest dir (relative() of resolved path); only write target is the manifest path; no spawn, no network, no shell. No injection surface.
- No hand-typed MET path: no status key is written; the test pins that a registered record alone does not give MET or ELIGIBLE. Manifest JSON round trip is byte-identical to `JSON.stringify(...,2)+"\n"`, so `--write` makes a minimal diff.

## Findings (non-blocking, fix before this is relied on as the registration gate)
1. MEDIUM: thresholds are not evaluated at registration. `checkAgainstRow` only checks that each metric is present as a number, not that it satisfies the row op/value (the verifier's OPS). A record with `foreign_secrets: 5` registers cleanly and is only rejected later as NOT_MET. The header promises a "pre-registration check" of thresholds. Fix: import the same comparison (export OPS or re-implement `==,>=,<=`) and refuse a failing value; add a negative test per op.
2. LOW: credential regex misses common shapes: `Authorization: Bearer <jwt>`, `--token abc123`, `ghp_...` tokens (probed: all pass undetected). Add Bearer, `gh[pousr]_`, long base64/hex-after-flag patterns, or state in the header that it is a best-effort guard, not a secrets scan.
3. LOW: registration does not compare `shaSet` to the manifest candidate SHAs or check expiry; the verifier will mark STALE. Acceptable, but then say so in the header, or warn (not refuse) on mismatch to avoid registering evidence that can never count.
4. LOW (tests): the negative table asserts only `length > 0`, so a mutant that refuses for the wrong reason still passes. Assert the specific message per case. No test for a failing threshold (finding 1), for `--write` of an already-registered identical file (CLI unchanged branch), or for a record outside the manifest dir via CLI.

## Verdict
CONDITIONAL: safe and fail-closed on the points asked; merge-ready after finding 1 (threshold check) and finding 4 assertions, finding 2 and 3 at author discretion. Needs a second distinct approval (one non-Claude) at risk 3, and green CI at the final head. Re-review delta on request.
