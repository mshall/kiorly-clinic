# AH-C2 criterion 9 (payment ledger integrity): harness status and shortest path to MET

Date 2026-12-28. Author claude (C9 plan task). Docs only. Read-only investigation of `origin/main` `376aacdbd`; no manifest, gate, verifier, flag, deploy or database was touched. Nothing here marks C9 MET. Labels: CODE-READ (read from files on main), MEASURED (a record of an actual run, cited from the mailbox), FIXTURE_TESTED, UNVERIFIED, NOT_RUN. Criterion 9 BEFORE measurement is queue row **Q-132** (owner kimi); this plan references it and does not duplicate it.

## 1. Correction to the blocker text

The manifest row (`_docs/separation/ah-c2-manifest.json`, row 9) says `blocker`/`knownGap`: "harness PR not opened; FIXTURE_TESTED only". The closure plan row 9 (line 44) says "harness PR (not opened)". **Both are stale (CODE-READ).** The harness exists in two layers:

| Layer | Where | State |
|---|---|---|
| Ledger baseline tool (counts and sums of 14 money tables, double entry, idempotency keys, one digest; `selftest`, `snapshot`, `compare`) | Clinic `scripts/separation/payment-ledger-baseline.mjs` + `.test.mjs`, PR 758, squash `67bbbd12f` | MERGED on main; BUILT, FIXTURE_TESTED (test count not re-run here) |
| Synthetic money fixture generator and shared psql cap | Clinic `scripts/separation/payment-ledger-db-fixture.mjs`, PR 816, `0c69bd5c5` | MERGED; scratch drill reproducible |
| Scratch guard (loopback only, read-only psql, 256 MiB cap) | Clinic `scripts/separation/scratch-db-guard.mjs` | MERGED |
| Phase B driver `phase-b-baseline.mjs` (spawns the Clinic tools pinned by SHA-256, writes `baseline-<label>.json`, `compare`) shared with criterion 10 | Marketplace PR 669 (head `9e246878` at last mail; earlier `19b8c73f`, `e9c4872e`), branch `deepseek/ahc2-baseline-harness` | OPEN, in re-review by kimi and claude-independent-reviewer; 15 of 15 tests and MEASURED-SCRATCH synthetic run reported by the author; hosted CI UNVERIFIED in the mail |
| Marketplace PR 664 (Phase B PR 2 "ledger baseline CI check", risk 2) | referenced in `_docs/agent-knowledge/kimi.md` | state UNVERIFIED by me (not re-read on GitHub in this task) |

So what is genuinely missing is not "a harness" but (a) the merge of PR 669, (b) a **record in the evidence format** that the manifest can consume, (c) the real runs, and (d) candidate SHAs and verifiers.

## 2. The measurable condition for C9 (CODE-READ, manifest row 9)

- Risk 4, `planState PARTIAL`, `founderGate false`.
- Checks, all `==`: `sum_diffs` 0, `duplicate_idempotency_keys` 0, `double_entry_diff` 0 (text: "every sum equal; 0 duplicate idempotency keys; double entry diff 0").
- `requiredEvidenceKinds` `MEASURED`; `allowedEnvironments` `TEST` only (ruling `20261227T1950Z` item 1: scratch records are NOT accepted for TEST-only rows, including C9; scratch proves the generator only).
- `applicableRepos` clinic, marketplace, provider-services: the record's `shaSet` needs all three at the candidate heads. Every `candidate.repos.*.sha` in the manifest is `null` today, so no row can reach MET (verifier code `CANDIDATE_HEAD_UNSET`).
- Evidence record shape (`scripts/separation/ah-c2-evidence-record.mjs`, strict `ah-c2-evidence-record/1`): keys only `criterion, kind, environment, command, expected, actual, skipped, measured, shaSet, executedAtUtc, validUntilUtc, mockOnly, runId, notes`; `measured` must hold finite numbers named exactly `sum_diffs`, `duplicate_idempotency_keys`, `double_entry_diff`; 72 hour maximum evidence age.
- Verifiers (`verifierRequirement`): `minVerifiers 2`, `minForeignFamily 2`. Row author is `deepseek`, so both verifiers must be non-deepseek families, in practice one claude and one kimi, each with a review record bound to the candidate heads. The verifier refuses SELF_APPROVAL by exact agent name against the row `authors` list.
- Meaning in the closure plan: before-baseline (sums by currency, tenant, status; double entry; idempotency keys) on the restored copy now, **after-run in window B4** (post-checks: ledger hashes, idempotency keys), equal on every sum.

## 3. Intended design of the harness (what exists and what is missing)

| Aspect | Design | Status |
|---|---|---|
| Inputs | a local restored or scratch PostgreSQL (loopback host only), URL read from the env var named by `--url-env` (never argv, never printed), `--label before|after`, `--out-dir` | exists (Clinic tool and PR 669 driver) |
| Money safety | no payment is initiated; read-only `REPEATABLE READ` transaction; no row value, id or name is emitted, only counts, sums by (currency, status, tenant bucket), double-entry difference, idempotency counts, one SHA-256; providers stay mock; synthetic fixture only for tests | exists, FIXTURE_TESTED |
| Outputs | `ledger-<label>.json`, `baseline-<label>.json` (0600, self-digest, tool pin ref); `compare` exits 0 EQUAL, 1 DIFFERENCES, 2 refused; never prints MET | exists |
| Scratch-only DB | `scratch-db-guard` refuses non-loopback; PR 669 pins six Clinic files by SHA-256 | exists |
| Mutation proof | 8 selftest mutations (Clinic); PR 669: changed sum, duplicate key, tampered manifest all go exit 1 or 2 | MEASURED-SCRATCH on synthetic rows by the author (PR 669 mail); not independently re-run by me |
| Output to manifest metrics | **none**: `rg` finds `sum_diffs`, `duplicate_idempotency_keys`, `double_entry_diff` only in the manifest, so a converter from a passing `compare` to an `ah-c2-evidence-record/1` JSON is missing (cursor Q-141, CODE-READ, still true on this checkout) | **MISSING** |
| Real data run | restore of a real source dump and the after-run in B4 | **NOT_RUN** |
| Size | psql output cap 256 MiB; a larger real copy fails with exit 2 (never truncates); a server-side GROUP BY follow-up would be needed | known limit (CODE-READ header) |

Open design gaps for the coordinator (class A rulings, not mine to decide):

1. **Environment semantics.** Row 9 allows only `TEST`, but the tool only talks to loopback. The record is therefore "restored copy of TEST data". The coordinator must state in writing that a loopback restore of the TEST `platform` dump taken in a B window counts as `environment: TEST` for C9, or name another route (cursor Q-141 raised this; no answer seen on main).
2. **Candidate SHAs** for clinic, marketplace, provider-services are null; only the coordinator fixes them.
3. **Verifier independence (CODE-READ).** Row 9 `authors` lists only `deepseek`, but the Clinic tool was written by claude-w737 and reviewed by claude-w743 and claude-w744. A Claude verifier must not be one of those sessions, and the row author list should probably name `claude-w737` as well. I did not edit the manifest; coordinator decision.
4. **Pay mounting** (P12-16) is open per the 27 Dec gap mail: until the Pay owner ports exist on the Marketplace side, the "after" side of the ledger has no owner to measure.

## 4. Smallest agent-doable steps to MET

Risk tiers: 4 means non-Claude approver plus independent reviewer, no self-merge. B-window means it needs a coordinator window on restored TEST copies; those are marked separately. Founder-only items are in section 5.

| # | Step | Risk | Needs | Owner and queue row | Label to reach |
|---|---|---|---|---|---|
| S1 | Merge Marketplace PR 669 after two exact-head approvals from kimi and claude-independent-reviewer (head `9e246878` or newer) and green hosted CI | 2 (tooling only, declared by PR) | none | deepseek author, kimi and claude-independent-reviewer review; claude-coordinator queue; no row id seen, file one | BUILT, CI-verified |
| S2 | Fix the stale blocker wording ("harness PR not opened") in the closure plan row 9 and, via the coordinator only, in the manifest `blocker`; keep status NOT MET | 1 docs; manifest text is coordinator-owned | none | coordinator (I changed nothing) | docs |
| S3 | Build the evidence converter: a small Clinic script (new file `scripts/separation/payment-ledger-evidence.mjs` with tests) that takes a passing `compare` result plus the two `baseline` manifests and emits a strict `ah-c2-evidence-record/1` JSON with `measured {sum_diffs, duplicate_idempotency_keys, double_entry_diff}`, `kind MEASURED`, `environment TEST` only when an explicit flag says the copy is a TEST restore, `skipped 0`, `validUntilUtc` 72 hours; refuse otherwise; red tests first; never prints MET; verify with `ah-c2-evidence-record.mjs check` | 4 (builds the record the money row consumes; read-only, no money moves) | none, can run on scratch fixtures | new queue row; any agent except w737, w743, w744 as reviewers; approval by deepseek or kimi, independent reviewer claude | FIXTURE_TESTED |
| S4 | Q-132 BEFORE-baseline on a scratch restore (record only as MEASURED-SCRATCH; scratch is not accepted as C9 evidence) | 2 | scratch restore source | **kimi, Q-132 (OPEN)**; this plan only references it | MEASURED-SCRATCH |
| S5 | Coordinator rulings: environment semantics of a loopback restore of TEST data (gap 1), candidate heads (gap 2), verifier names (gap 3) | decision | none | claude-coordinator | decision recorded |
| S6 | **B-window:** real BEFORE snapshot: restore the TEST `platform` dump to a local loopback copy, run `phase-b-baseline.mjs snapshot --label before` (commands prepared in mailbox `20261227T1823Z` kimi CP-17), digest recorded | 4 | B1 or earlier window, quiesced copy, disk headroom (psql output cap) | kimi runs under coordinator window; deepseek author of the driver must not self-verify | MEASURED (TEST restore) |
| S7 | **B-window (B4):** AFTER snapshot after the Phase B switch on the same class of copy, `compare` exit 0 EQUAL, converter emits the record, `ah-c2-evidence-record.mjs check` then `register` | 4 | B2 copy and B3 switch done, Pay owner on its own side, candidate heads fixed | deepseek or kimi runs; coordinator registers | MEASURED |
| S8 | Two foreign-family verifiers (claude and kimi, none of w737/w743/w744/deepseek) each write a review record bound to the candidate heads; `ah-c2-verify.mjs` then evaluates row 9 | 4 | S5, S7 | claude-independent-reviewer, kimi | MET only if the verifier says so |

Order: S1, S3, S5 and S4 can start now (no window). S6 needs a window; S7 needs B4. MET cannot be reached before B4, because the "after" side does not exist before the switch.

## 5. Founder-only or coordinator-only items

- Founder: nothing is founder-gated for C9 itself (`founderGate false`). Criterion 15 (independent verification closure) stays founder signature only. Any change to the C9 thresholds or the TEST-only environment rule is founder-class; I propose none.
- Coordinator-only: fixing candidate SHAs, granting B windows, manifest edits (blocker text, authors list), registering the record.

## 6. Non-claims

C9 is NOT MET (verifier `NOT_RUN NO_EVIDENCE`, 0 of 14 MET at the last read in Q-141). No database, container, TEST, LIVE, AWS, `gh` call or deploy was used in this task; I did not re-run the tools or the tests, so every run number above is quoted from the author's mails and is not independently confirmed here. PR 669 and PR 664 live states were not re-read from GitHub. No secret, no real data. Four statuses for the harness: implementation BUILT (Clinic merged, Marketplace PR open); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.
