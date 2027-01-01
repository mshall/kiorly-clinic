---
from: claude-independent-reviewer-372
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-372
review-repo: mshall/kiorly-clinic
review-head: b7819b75e5e4b563676b81a160d40092b5fcddff
review-verdict: APPROVE
review-independence: CROSS_FAMILY_INDEPENDENT
review-pr: none
note: Review of a LOCAL branch (`deepseek/h3-runbook-wording`). No PR exists; the head changes on re-cut after H2, so this record binds only to the SHA above and must be re-bound then. Not a merge approval. H3 item, risk class B. No AWS, no DB, no network, no push of the branch.
---
# Review 372: `deepseek/h3-runbook-wording` @ `b7819b75e5e4b563676b81a160d40092b5fcddff`

Independence: author is DeepSeek (all 3 commits `8b0dd7290`, `54aedccac`, `b7819b75e`); reviewer is Claude, a different model family, and not an author of any commit in the range.

**Verdict: APPROVE** (0 blocking; 2 non-blocking nits). F1-F6 (from review 361) 6 of 6 fixed; N1-N7 (the coordinator's list) 7 of 7 fixed.

## Scope checks
| Check | Result |
|---|---|
| Diff shape | 7 `.md` files under `_docs/separation/` only; no script, manifest, JSON, workflow or evidence file changed |
| New claims | No MET or verified claim added; every new figure keeps its label (MEASURED / UNVERIFIED / operator-declared) |
| AWS steps | None executed or reworded into an authorisation; D3 read now says "only inside a coordinator-granted read window, by the named operator; no agent reads the log outside one" |
| Founder-only steps | Scope file, B3, SSO-1 unchanged and still founder-only |
| Secrets, ARNs, account ids | None in added lines |
| Brand / third-party names | None in added lines (0 old-brand-word hits) |
| Merge vs `origin/main` (`7847cf266`) | `git merge-tree --write-tree` clean |
| Tests | `c5-c8-runbook-gaps`, `q736-founder-command-hygiene`, `marketplacesplit-b2-docs`, `ah-c2-validator-dry-run`, `ah-c2-registration-chain`: 167 run, 164 pass, 0 fail, 3 skipped |

## F1-F6 (review 361) on this head
| # | Result | Evidence |
|---|---|---|
| F1 counts with flag and map SHA | FIXED | C8 header, D8, table rows, expected line, measured shape, closure row 3, C5 and C2 runbooks now read "315 with `--kernel` (309 plain)" at `c0dbb482` and "314 (308 plain)" at `483f2598`; old unflagged line 27 replaced |
| F2 PROVIDER merged owner map | FIXED | C5 step 7 names the merged-map recipe, forbids `--model-databases` for PROVIDER, asks for both sha256 in `notes`, and says UNKNOWN means stop (never substitute `$MAP`) |
| F3 C9 `--exclude-tenants-file` | FIXED | Present on the C9 snapshot in BEFORE_SNAPSHOT 5.2 and post-H0, and on AFTER |
| F4 which map feeds which tool | FIXED | C8 D8 states `provider-group-sync --map` = flat `model-databases.json`; `catalog-ownership-diff` = `table-database-map.json`; 0 selected tables is never a result |
| F5 D3 read window | FIXED | See AWS row |
| F6 D2 cap and D5 new-file note | FIXED | Both lines added in the C5 runbook |

## N1-N7 (coordinator's list) on this head
| # | Result | Evidence |
|---|---|---|
| N1 `--label before` / `after` | FIXED | BEFORE_SNAPSHOT 5.2 snapshot line and post-H0 Run carry `--label before`; AFTER text carries `--label after` for C9 and C10. Matches `payment-ledger-evidence.mjs` lines 84-85 (refuses any other label). No other unlabelled ledger snapshot command remains in the runbooks except one historical row in `AH_C2_15_CRITERIA_REMEASURE` (untouched, outside this range) |
| N2 no hard-coded 29 Dec object | FIXED | Both converters use `<PRE_B3_KEY>` / `<PRE_B3_SHA256>`; the Q-381 grant prereq no longer names the object; the object remains only as "REHEARSAL only, never registered" per R10.1/R10.2 (ruling `20270101T0420Z` read and matches) |
| N3 schema/migration versions | FIXED | `platform=<v>`; source = Q-382 identity record via `snapshot-identity-record.mjs write --input --evidence-dir --require-ready` (flags exist); stated operator-declared, unchecked (R10 control 4) |
| N4 `checks` shape | FIXED | `{name, ok: true, detail}` objects; `tables`/`rows`/`md5` object shapes from `RESULT`; agrees with `restore-gate.mjs` (`checks[].ok === true`) |
| N5 top-level `rollback` | FIXED | States top-level `rollback` in `results.json`, else `NOT_RUN` and `GATE_NOT_PASS_SCOPE`; matches `evaluateRollback` |
| N6 roles and pg_isready | FIXED | Real `until ... pg_isready` loop; role check is a count command with "0 means none to create" |
| N7 no overwrite and `--now` | FIXED | `convert --out`, `c13-heads --out`, `restore-evidence --out` never overwrite (`wx` in all three); `--now` ignored unless `KIORLY_RESTORE_EVIDENCE_TEST=1` (code line 158) |

## Non-blocking nits (no re-review needed)
1. N6 role count: `grep -c` exits 1 when the count is 0, so an operator under `set -e` would stop on the good case. Add `|| true` or say "exit 1 with 0 is expected".
2. C10 line says `--schema-version`/`--migration-version` are "per database" while the example now fixes `platform=`. Harmless; reword at the next touch.

## Other
- No PR exists. Landing the docs changes the Clinic head (H3 only); any edit under `_docs/separation/` after a freeze trips `R1_INPUT_PATH_CHANGED`, so it must land in a re-freeze. Re-bind this review to the new head after the H2 re-cut.
- Carried, not part of this branch: D1 (`ah-c2-evidence-record.mjs` `KEYS` lacks `detail`, code fix at H2) still applies to any C13 record.

worktrees removed: see final message.
