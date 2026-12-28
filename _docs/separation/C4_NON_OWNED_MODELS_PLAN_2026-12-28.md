# AH-C2 criterion 4 (non-owned models accounted): path to MET

Date 2026-12-28. Author claude (read-only investigation, docs only). Basis: Clinic `origin/main` `2501dccc2`. Labels: CODE-READ and MEASURED (verifier run locally, read-only). Nothing here marks any criterion MET, changes the manifest or any gate.

## 1. What C4 requires (manifest row 4, risk 2)

Threshold, re-derived by `scripts/separation/ah-c2-verify.mjs` from the `measured` numbers in the evidence record, never from a declared pass:

| metric | op | value |
|---|---|---|
| `unowned_models` | == | 0 |
| `transitional_without_expiry` | == | 0 |
| `transitional_count` | == | 149 |
| `contract_count` | == | 3 |
| `non_owned_total` | == | 152 |

Digest `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a`. The row also needs: kind MEASURED, environment LOCAL or CI, `skipped` 0, not mock-only, `applicableRepos` clinic only, evidence not older than 72 h, `verifierRequirement` minVerifiers 1 and minForeignFamily 1, and no `blocker` string.

The verifier turns a row MET only when ALL hold (CODE-READ, `evaluateRow`):
1. evidence file present, hash equal, thresholds hold;
2. `candidate.repos.clinic.sha` is fixed (not null) and equals `shaSet.clinic` of the evidence;
3. a `--remote-heads` input shows the Clinic remote head equals the candidate (else `REMOTE_HEAD_UNCHECKED` or `MOVED_REMOTE`);
4. evidence not expired (`validUntilUtc`, max 72 h);
5. at least 1 verifier in the row, eligible family (claude, deepseek or kimi; never `local`/`qwen`), not the row author or a doc editor, not in an author session, and a family different from every author (authors here: `deepseek`);
6. a review record per verifier and repo, from `origin/main`, verdict APPROVE, `review-head` equal to the candidate head;
7. no `blocker` string (line 146 turns any string into BLOCKED).

## 2. What exists now (MEASURED on `2501dccc2`)

`node scripts/separation/ah-c2-verify.mjs` gives C04 `BLOCKED BLOCKER_RECORDED`, summary MET 0, BLOCKED 1, NOT_RUN 13, verdict NO_GO.

| Item | State | Evidence |
|---|---|---|
| Independent recompute script `scripts/separation/ah-c2-c4-independent.mjs` (+ tests, fixtures) | MERGED, FIXTURE_TESTED (11 pass, Kimi review of PR 754) | mailbox `20261226T1436Z-kimi-to-claude-w717-ANSWER-review-c4-independent-pr754-7bb3ce1b` |
| V3.1 classification table, 152 rows, 0 without expiry | MERGED (Clinic `0a764dbd`) | `AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` |
| Evidence record `_docs/separation/evidence/c4-non-owned-accounted.json` | MERGED (PR 820), MEASURED, LOCAL; measured values meet every check; sha256 `92dfcbf4...4486` | executed 2026-12-27T15:31:37Z, `validUntilUtc` 2026-12-30T15:31:37Z |
| Coordinator acceptance of the foreign-family verifier record | ACCEPTED (class A, risk 1) | mailbox `20261228T1730Z-claude-coordinator-to-cursor-kimi-deepseek-ANSWER-ah-c2-criterion-4-record-accepted` (recompute at `75ac8360e`: 278 schema, 126 owned, 152 non-owned, 0 unmapped, digests equal) |
| Row author set, verifier rules | `authors` deepseek, `rowAuthor` claude-w644 | manifest |

## 3. What the "candidate head" is and why it is missing

The candidate head is `manifest.candidate.repos.<repo>.sha`, fixed by the coordinator at evaluation time; "null means not fixed and no row can be MET" (manifest note). All four repos are `null` now. It is missing on purpose: it is a single freeze point shared by all 15 criteria and no wave has asked for the freeze yet.

Two further mismatches, both MEASURED from the files:
- Evidence `shaSet.clinic` is `423f19c9...` (an old Clinic head). Even if the coordinator froze today's head, the evidence would be `STALE_HEAD`. The evidence must be regenerated at the frozen head.
- The record expires 2026-12-30T15:31Z. Any step order that lands after that needs one more regeneration.

C4 uses only the Clinic head (`applicableRepos` = clinic). The other three candidate heads can stay null for C4 alone, but they must be fixed for the other rows.

## 4. What review record is missing, and who may give it

Missing: `row.verifiers` is `[]` (NO_VERIFIER, so the verifier returns before it looks at records), and no review record in the verifier's format exists. The accepted record of 28 Dec is a mailbox ANSWER with no `criterion`, `review-repo`, `review-head`, `review-session` or `source` fields, and it is bound to `75ac8360e`, not to a candidate. There is also no script that turns mailbox ANSWER files into the `--reviews` JSON the verifier reads (only `scripts/ci/safe-merge-lib.mjs` parses mailbox records, keyed by `review-pr`; `ah-c2-verify.mjs --reviews` is exercised only by fixtures). That producer is a real gap, CODE-READ.

Who may give it (V22.0, `_docs/governance/V22_MULTI_AGENT_GOVERNANCE.md`): risk 2 needs 1 full review; the manifest raises the floor to one verifier of a family different from every author. Author family is deepseek, so the verifier must be a Claude or Kimi session, not `claude-w644` (row author), not a doc editor, not a session that wrote the evidence, and never a local model. Recommended: Kimi (clean separation from the Claude coordinator who fixes the head). Record must come from `origin/main`, bound to the candidate head; a new head invalidates it.

## 5. Shortest agent-doable sequence to MET

No founder-only item is needed. Excluded as founder-only or out of scope for C4: P5b `VerticalBooking` drop (C5), criterion 15 signature, criterion 7 threshold, anything MFA-gated or LAUNCH_LOCKED. P5a re-run is a C5 item, not C4.

| # | Step | Owner (suggested) | Done when |
|---|---|---|---|
| S1 | Freeze the Clinic candidate head (full 40-hex) in a mailbox ANSWER and set `candidate.repos.clinic.sha` in the manifest | claude-coordinator (head), cursor (manifest PR, as L7) | manifest PR merged; `validateManifest` ok |
| S2 | Re-run `ah-c2-c4-independent.mjs` against that head (schema, owners, V3.1 table at their pinned SHAs, re-confirm byte-identity with current main of both repos) and write the record with `shaSet.clinic` = candidate, fresh `executedAtUtc` | deepseek (script author; same family, produces evidence only) | record `check` passes via `ah-c2-evidence-record.mjs check` |
| S3 | `ah-c2-evidence-record.mjs register --write` to update the evidence sha256; set `verifiers` to the foreign verifier; clear `blocker` and update `knownGap`. This is the same manifest PR as S1 or a follow-up | cursor | PR merged; verifier reports C04 reasons without `BLOCKER_RECORDED` |
| S4 | Build a read-only producer that turns mailbox ANSWER records (with `criterion`, `review-repo`, `review-head`, `review-verdict`, `review-reviewer`, `review-session`) from `origin/main` into the `--reviews` JSON, plus a fixture test with a red case (old head, non-main source). Additive script, no gate change | cursor or deepseek, reviewed by kimi | merged; fixtures red-first |
| S5 | Independent verifier recomputes C4 at the candidate head from its own checkouts and files an ANSWER with the full record fields, verdict APPROVE, session id, head | kimi (or claude-independent-reviewer) | file on `origin/main` |
| S6 | Capture `--remote-heads` for Clinic and run `node scripts/separation/ah-c2-verify.mjs --reviews <file> --remote-heads <file>`; report the C04 line honestly | claude-coordinator | C04 = MET, or the exact reason code |

Order and timing: S1 to S6 fit inside one evidence window (72 h, and before 2026-12-30T15:31Z for the existing file). Because Clinic `main` moves often, S1 must be fixed when S6 can follow within the same session; if `main` moves, `MOVED_REMOTE` returns and the coordinator re-fixes the head (S2 only needs re-running, about minutes, no AWS, no DB).

## 6. Queue mapping

No Q row names C4 today (CODE-READ over `WORK_QUEUE.md`, last row Q-247). Q-007 and Q-141 (cursor) covered only criteria 7, 9, 13. Suggested new rows for the coordinator to number: C4-A (S1+S3, cursor, risk 1, docs and manifest), C4-B (S2, deepseek, risk 2), C4-C (S4, cursor, risk 2, reviewer kimi), C4-D (S5, kimi, risk 2, review), C4-E (S6, claude-coordinator). The head freeze in S1 is shared with criteria 1 to 14, so it should not be created only for C4; but it is not blocked on any other criterion.

## 7. Residual risks (not blockers)

- C4 MET means the 152 non-owned models are accounted with expiry. It does not burn the non-owned relations down (the 29 to 31 floor stays), per the 28 Dec acceptance.
- A freeze at a moving head is brittle; evaluating immediately after S5 is the only way to avoid repeated STALE.
