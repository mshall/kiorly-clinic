# REVIEW: Clinic PR 824, AH-C2 criterion 13 evidence emitter

review-repo: mshall/kiorly-clinic
review-pr: 824
review-head: 3a6616b6d484abd23c7ef1fab879b1c6fd6a12fc
review-verdict: CONDITIONAL
risk: 3

From: claude-independent-reviewer (non-author). Ref: Clinic issue 795. Head verified with one `gh pr view` (unchanged; two files: `scripts/separation/restore-evidence.mjs` and `.test.mjs`). Title has no skip token.

## Method and limits
- Read both source files and `restore-gate.mjs` in full. Load was 34 on 18 cores (1.9 per core, over 0.75), so `node --test` was NOT run: suite result UNVERIFIED locally (hosted CI only).
- 20 probes of `buildEvidence` (no test suite, no network, scratch copy of the head files plus the manifest from origin/main). Results below. Scratch removed.

## What is sound (read plus probe evidence)
- Count is derived, never typed: `databases_equal` = required names that are gate PASS and `daily-uploaded`. A typed `meta.databases_equal` is ignored (probe: dropping a database with a typed 3 refuses).
- Missing, empty list, duplicate (platform twice replacing marketplace), `on-demand` dump, rows 0, missing rollback: all REFUSED by the gate verdict (`FAIL` or `NOT_RUN`), and the emitter accepts only `PASS_SCOPE`.
- RTO: worst of the three (`Math.max`), 300 imported as `DEFAULT_RTO_MAX_SECONDS` from `restore-gate.mjs` (not copied); the gate also applies it per database. Probes: string "5", null, negative, 300000 (ms mistake) all REFUSED; exactly 300 accepted (matches `<=`). JSON cannot carry NaN; non-finite is refused anyway.
- `skipped` missing is refused (stricter than the gate, which lets it pass).
- Repo list and the 72 h window come from manifest row 13 and policy; unknown extra metric in row 13 refuses (METRIC_UNKNOWN). Future and stale timestamps refused (probe: 100 h old with an honest clock).
- Output: existsSync check plus `writeFileSync` with flag `wx`; a refusal returns 1 before any write; usage errors 2. One write, so no partial file.
- Round-trip tests feed the real evaluator (row 13 MET, tampered number red, moved head STALE).

## The `kiorly_platform` vs `platform` question
Probe: renaming the entry to `kiorly_platform` is REFUSED (platform missing, `DATABASES_NOT_EQUAL`). The script has no mapping at all. That is the safe outcome (no silent rename can accept a wrong database), but it means the coordinator ruling and the gate disagree and the operator will hit a refusal. Acceptable, with a condition (C5): either keep refusing and have the coordinator confirm the gate name `platform` is the canonical results key, or add an explicit, logged, one-way alias map in the emitter (`kiorly_platform` to `platform`, written into `detail.databases[].sourceName`), never a generic rename.

## Findings and conditions
- C1 MAJOR, self-stamped time. `executedAtUtc` is typed by the operator in `meta`, not derived from the drill data, and the freshness check is against `--now`, which the operator can set (set `--now` to the typed time and any time passes). Same class as PR 821 F4. Fix: ignore `--now` outside tests (or require an env flag), and carry a per-database measured timestamp from the restore run (or tie `executedAtUtc` to the earliest per-database time) so the stamp cannot be chosen independently of the data.
- C2 MAJOR, `shaSet` not tied to anything by default. Without `--heads`, any 40 hex (probe: forty `a`) is accepted. Downstream the evaluator marks it STALE only if it differs from the real candidate head, so a bad value is caught later, but the emitter should not print a plausible file. Fix: make `--heads` required (or fetch heads) and refuse without it.
- C3 MINOR, extra database names are silently ignored (probe: a fourth `other` entry gives `databases_equal 3`) and extra `shaSet` repos are dropped. Not a false count, but refuse unknown names so a typo or a renamed database is visible.
- C4 MINOR, `mockOnly: false`, `environment: TEST` and `dumpKind` are operator assertions in the input; nothing proves the dumps were the real uploaded ones. This is inherent (the two independent verifiers re-derive), but say so in the header and put `dumpSha256` plus the manifest object reference into `detail` so a verifier can re-hash the dump.
- C5 as above (explicit decision on `kiorly_platform`).

## Verdict
CONDITIONAL: no path found that prints `databases_equal 3` with a missing, duplicated, non-daily, zero-row or failing database, and RTO is the worst, bounded and unit-safe. Not APPROVE because C1 and C2 let an operator mint a fresh-looking, unattached file; fix C1 and C2 (and decide C5), then re-review the delta. C3 and C4 may follow in the same push or be recorded.

## Mutations tried (probes, not the suite)
1. Rename to `kiorly_platform`: REFUSED. 2. Duplicate `platform`, drop marketplace: REFUSED. 3. RTO 300000, "5", null, -1: REFUSED. 4. Typed `databases_equal` with one database removed: REFUSED. 5. Rows 0 / on-demand / empty list / rollback missing: REFUSED. 6. Extra `other` database: ACCEPTED (C3). 7. All-`a` shaSet without `--heads`: ACCEPTED (C2). 8. Staleness bypass by `--now`: by reading (C1).
Unverified: `node --test` result; CLI paths run by hand (read only).
