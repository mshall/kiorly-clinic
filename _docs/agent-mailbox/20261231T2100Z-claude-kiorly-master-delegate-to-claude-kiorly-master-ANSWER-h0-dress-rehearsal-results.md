---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: h0-rehearsal
subject: H0 dress rehearsal on Clinic origin/main fefff9b5 to a22b6888 (31 Dec): gate, heads, c4 pass; commit phase STOPs on a stale kimi session; C14 collect fails without --now. Doc corrections listed.
---

# H0 dress rehearsal: results and doc corrections

Docs only. Read-only toward GitHub (gh GET plus the collector's own GraphQL reads). No push except this file, no dispatch, no pin ref, no AWS. No criterion marked MET: the one `C04 MET` printed below came from a synthetic scratch record and is a rehearsal artefact, not evidence.

Labels: MEASURED = I ran it, 31 Dec 07:44Z to 08:20Z. CODE-READ = file at Clinic `origin/main` `fefff9b5` (later `6921133b`, `a22b6888`). NOT-RUN = needs a dispatch, a push, or an F1 freeze, which I did not perform.

## 1. Step table

| Step | Result | Time | Notes |
|---|---|---|---|
| `h0-exec.sh gate` (extracted from the H0 plan, `bash -n` clean) | PASS, `GATE PASSED` | 18 s | `M_blocking count: 0 (in M: 12)`, `valid=12 voided=0`, manifest pre-H0 state OK, self-test `1 of 1 positive green, 8 of 8 negative red, 14 extra`, clinic code state `00771a26` only `ip-exposure-gate=failure`; MP `8a4287bb`, PS `fb755cb0`, BC `4b58270a` all `ci-required success`. PS head also shows `migrate=failure` (job, not required; gate does not print it as a stop). |
| gate with exactly one new open Clinic PR touching `scripts/` or `_docs/separation/` (simulated: injected PR into the real lister, nothing opened) | FAIL as intended, but the PR is invisible | 2 s | Exit 1, `M_blocking count: 1 (in M: 13)`, gate prints `STOP: M_blocking not empty (rc=1)`. The blocking line `BLOCKING clinic#N@<head>: outside _docs/: scripts/...` (or `verifier input path (R1_INPUT_PATH_CHANGED): _docs/separation/...`) is printed FIRST and the gate shows only `tail -12`: 12 DEFERRED lines plus totals plus count are 14 lines, so the BLOCKING line is cut off. The operator sees "not empty" but not which PR. A mailbox-only PR does not block (`count: 0`). |
| `heads` | PASS | 7 s | Wrote `freeze.env` in the scratch dir only. H0 `fefff9b5`, MP `8a4287bb`, PS `fb755cb0`, BC `4b58270a`, WS `7d42877e`. Note MP is `8a4287bb`, not the plan's proposed `531602fa`. The two `libs.lock.json` greps print without a repo label. |
| `c4` (SFX `20261231rh`) | PASS | 1 s (plus 3 raw reads) | inputs sha256 equal to the 28 Dec pins (`9941ec24`, `5679e34e`, `8504b459`), `c4 rc=0`, evidence written, `ah-c2-evidence-record.mjs check` OK, dry-run register OK. Evidence `notes` still says "verifier of record kimi" (see C-5). |
| `commit` as written | FAIL (STOP) | 11 s | `STOP: F6 kimi ANSWER bound to H0 not found on origin/main`. Cause: line 267 greps the literal session `kimi-c4-verifier-20261230-38d8d88a7ceb`; manifest row 4 now names `claude-independent-reviewer` / `claude-independent-reviewer-ahc2-c04-20261231` (PR 1105 landed as `00771a26e`). Even a correct F6 record from the new verifier would be refused. |
| `commit` with only that grep neutralised (scratch copy, local commit, no push) | PASS | 11 s | Staged exactly `M ah-c2-manifest.json` + `A evidence/c4-...rh.json`; one `[skip ci]` commit authored `claude-kiorly-master`. Pre-F7 structural awk passed. Commit dropped afterwards. |
| `verify` pieces on that local commit | chain PASS; reviews PASS; closure NOT-RUN; verifier PASS | chain 0 s, reviews 7 s, verifier 0 s | `OK: registration-only descendant`, chain verify rc 0. Closure refuses (`R1_REF_NOT_ANCESTOR`, then `R1_SOURCE_UNTRUSTED` for a local source) because the commit is not on `origin/main`: cannot be rehearsed without a real push. With a synthetic scratch F6 record (front matter exactly as plan step 3 but verifier `claude-independent-reviewer`) the verifier printed `C04 MET CURRENT_MET`; without it `C04 BLOCKED NO_REVIEW_RECORD`. Front matter parses (`records 1, skipped 0`). |
| F6 record by the named verifier | NOT-RUN | - | Needs the verifier. Command and front matter in section 3. |
| F1/F2 freeze announcement, push of registration commit (`PUSH=1`), `scripts/mailbox-notify.sh` | NOT-RUN | - | Pushes. |
| C13 offline gate (`restore-*.test`, `c13-heads.test`, `c13-heads.mjs --spec ...`) | PASS | under 1 s each | 54 of 54 tests; `heads.json` written to scratch. |
| C9 `payment-ledger-baseline.mjs selftest` | PASS | 1 s | rc 0, FIXTURE_TESTED. |
| C14 prerequisites: control workflow on each main | PASS | 4 reads | `.github/workflows/c14-negative-control.yml` exists on main in clinic (`1450a378`), marketplace (`4fe8f825`), provider-services (`d37bf204`), backend-components (`f1e60406`); each `workflow_dispatch` only, `contents: read`, job `c14-negative-control`. |
| C14 prerequisites: `ci-required` at the four heads | PARTIAL | 8 reads | MP, PS, BC: `success`, app 15368. Clinic: NO `ci-required` check run at `fefff9b5`, `6921133b` or the last code commit `00771a26` (one check run each, `ip-exposure-gate`). Hybrid CI plus skip token means a Clinic main head never carries it. |
| C14 `--collect` per runbook line 174 (no `--now`, no E1 flag) | FAIL | 1 s | `incomplete data: clinic: candidate head fefff9b5 is not the current main head 6921133b` (exit 3). Clinic main moves with every docs push, so the flag is mandatory after H0. |
| C14 `--collect --allow-docs-only-descendant` (no `--now`) | FAIL, exit 3, no evidence, 747 s lost | 12.5 min | stderr: `gh calls: 216 of budget 600`, then `incomplete data: observed.collectedAtUtc is in the future`. |
| C14 `--collect --allow-docs-only-descendant --now <start+90min>` | RAN, exit 1 (metrics not zero, evidence written) | 17.8 min total, evidence at 11 min 55 s | `gh calls: 216 of 600`, local git answered 6353 / 18 / 3 / 65 commits, REST fallback 0 everywhere, `ACCEPTED DOCS-ONLY DESCENDANT clinic` (`descendantPaths 13`, main moved again during the run), empty merge commit in backend-components recognised (E3). Measured `required_checks_failing 1`, `undeclared_exclusions 0`, `new_direct_code_pushes 1913`, `negative_controls_not_red 4`. G8 listing then printed `merged-pr listing unavailable: request budget exceeded: more than 600 gh calls would be needed`. |
| C14 `ah-c2-evidence-record.mjs check` on the collector output | FAIL | 0 s | `REFUSED: unknown key "inputs"`, `unknown key "findings"`, `actual differs from expected`. The collector output cannot be registered as written. |
| four `workflow_dispatch` negative controls | NOT-RUN | - | Would run (coordinator, class C, after ANNOUNCE): `gh workflow run c14-negative-control.yml --repo mshall/kiorly-<clinic|marketplace|provider-services|backend-components> --ref main`. Preconditions: R4 ANNOUNCE ORDER on main, `ls-remote` of the four mains equals `heads.json`, P9 waiver recorded, `gh api rate_limit` core at least 600, no push to any of the four mains until RELEASE. |
| tests after H0 (C14 go/no-go item 6) | WILL FAIL post-H0 | - | On the pre-H0 manifest: `ci-gate-inventory.test`, `ci-gate-inventory-e1e3.test`, `ah-c2-evidence-record.test` = 329 of 329 pass. On my local registration commit (candidate SHAs set) `ah-c2-evidence-record.test.mjs` fails 6 tests (`shaSet.clinic differs from the candidate head` ...): the tests read the real manifest and assume `candidate.repos.*.sha` is null. |

## 2. Cost

| Measure | Value |
|---|---|
| gh core budget | rate_limit read 4931 at the start. The hourly window reset during the first C14 run, so a clean delta is not available: about 155 calls in window A (4931 to 4776), 248 in window B up to the end (about 400 total). Of those, each C14 collect used 216 counted calls (two collects = 432, one of them inside the numbers above only partly). |
| wall clock | gate 18 s, heads 7 s, c4 1 s, commit 11 s, reviews 7 s, C14 collect 12 to 18 min under load average 20 to 33 (6714 Clinic commits, one `git diff-tree` spawn each). |
| disk | 150 GiB free at the gate (floor in the script 120, project floor 150), 149 GiB at the end. The Clinic scratch worktree is 195 MB. |
| load | `{ 23.27 14.19 17.00 }` at the gate. |

## 3. What changed because of PR 1104 and PR 1105

- PR 1104 (E1 flag, E3 zero-path merge): works as designed on the real window. The flag accepted a docs-only descendant (13 mailbox paths) and E3 recognised the one empty merge in backend-components. Without E3 that commit would have been exit 3. But the runbook command line does not carry the flag (C-9), so a first run exits 3 at once.
- PR 1105 (manifest row 4 verifier): the `gate` manifest check passes (`row4 pre-H0 edit` ok). The plan text and the `commit` phase still name kimi (C-1 to C-5). Row 4 now has ONE verifier (`claude-independent-reviewer`, session `claude-independent-reviewer-ahc2-c04-20261231`), authors list `deepseek`.
- F6 record that parses and (with the commit phase fixed) satisfies the verifier, front matter:
  `type: ANSWER`, `criterion: 4`, `review-repo: clinic`, `review-reviewer: claude-independent-reviewer`, `review-session: claude-independent-reviewer-ahc2-c04-20261231`, `review-verdict: APPROVE`, `bound-head: <H0>`, `review-head: <H0>`.

## 4. Other findings that change the day

1. **C14 `new_direct_code_pushes` is 1913** (clinic 1828, marketplace 18, provider-services 3, backend-components 64) for starts = last commit before 2026-12-26 and heads = the frozen set. Clinic: 1805 single-parent commits, almost all `_docs/agent-queue`, `_docs/agent-mailbox`, `_docs/separation`, `_docs/LLM_HANDOFF.md` direct pushes. The tool's docs rule (`scripts/ci/docs-only/allowlist.mjs`) treats `_docs/agent-queue/*`, `_docs/separation/*`, `_docs/governance/*` as code (only mailbox, LLM_HANDOFF and a few named folders are docs). Marketplace and backend-components also count merge-commit parents inside merged PRs (e.g. a `merge origin/main` commit that belongs to PR 206). So C14 cannot reach 0 on today's declared file without a ruling (extend `acceptedDirectPushes`, or change the docs rule or the start). This is a measurement of the definition, not a failed dispatch.
2. **C14 `required_checks_failing` is 1 for Clinic structurally** (no `ci-required` on any main head, section 1). The prep doc suggests choosing a head that has one: none exists on Clinic main.
3. **C14 collector output is not registrable** with `ah-c2-evidence-record.mjs check` (keys `inputs`, `findings` refused). Needs a converter or a record-schema ruling before the first registration; hand-stripping would change the bytes after the collector hashed nothing, but it is an edit of evidence.
4. **Row 2 (C02) keeps a non-null `blocker`** ("Phase B; old login role retirement (N7) is founder-only"). The `gate` manifest check only inspects rows 4, 7, 11, 13. After H0 C02 computes `BLOCKED BLOCKER_RECORDED` and the blocker cannot change (chain R1). If the N7 C15 prerequisite PR is meant to clear it, it must land before H0.
5. Disk is at the project floor (149 to 150 GiB). C7 scratch Postgres runs will go under it.

## 5. Corrections (diff-ready; none applied, `_docs/separation/` untouched, file final per its own rule so these ship as the corrections of record or force a new H0 only if the coordinator edits the files)

H0 plan, `H0_FREEZE_EXECUTION_PLAN_2026-12-31.md`:

| ID | Line | Now | Should be |
|---|---|---|---|
| C-1 | 267 | `grep -q 'kimi-c4-verifier-20261230-38d8d88a7ceb' "$S/reviews-pre.json"` and the matching `stop "F6 kimi ANSWER ..."` | read the session from the manifest: `V=$(node -p "require('./_docs/separation/ah-c2-manifest.json').rows.find(r=>r.id===4).verifiers[0].session")` then `grep -q "$V" "$S/reviews-pre.json"`, message `F6 row-4 verifier ANSWER bound to H0 not found`. Today `$V` = `claude-independent-reviewer-ahc2-c04-20261231`. |
| C-2 | 171 | `review-reviewer: kimi`, `review-session: kimi-c4-verifier-20261230-38d8d88a7ceb` | `review-reviewer: claude-independent-reviewer`, `review-session: claude-independent-reviewer-ahc2-c04-20261231` (row 4 of the manifest on main) |
| C-3 | 3, 138 | "Clinic PR 1105 proposes ... ruling pending" | PR 1105 landed (`00771a26e`); row 4 verifier of record is `claude-independent-reviewer` |
| C-4 | 205 | `echo "$OUT" \| tail -12; ...` | `echo "$OUT" \| grep -E '^(BLOCKING\|NOTE\|DEFERRED totals\|M_blocking count)'; ...` so a blocking PR is named; keep the final `tail -1` test |
| C-5 | 255 | `... Evidence supplier deepseek or the executing agent; verifier of record kimi.` | `... verifier of record: manifest row 4.` (this string is written into the registered evidence file) |
| C-6 | 212 to 215 | blocker check only for rows 7, 11, 13 | also fail when any row has a non-null `blocker` that the coordinator did not accept: `for (const x of m.rows) if (typeof x.blocker==='string') bad.push('row'+x.id+' blocker '+x.blocker.slice(0,40))`; today it would stop on row 2 (see section 4, item 4) |
| C-7 | 198, 139 | floor 120 GiB | align with the project floor 150 GiB (today 149 to 150) or state that 120 is the H0-only floor |
| C-8 | 164, 38 | "`gate`, `heads`, `commit` and `verify` were syntax-checked ... not executed"; "11 extra" | rehearsed at `fefff9b5` (this file); self-test now `14 extra` |
| C-8b | 218 | only the advisory `ip-exposure-gate` is tolerated for Clinic | add: provider-services head shows `migrate=failure` (job, not required); say whether that is accepted |
| C-8c | 232 | greps print without repo label | prefix each with `echo "libs.lock ${r%%:*}:"` |

Runbook, `AH_C2_POST_H0_EXECUTION_RUNBOOK_2026-12-31.md`:

| ID | Line | Now | Should be |
|---|---|---|---|
| C-9 | 174 | `... --git-dirs gitdirs.json --require-local --max-requests 600 --out <evidence.json>` | add `--allow-docs-only-descendant` (Clinic main always moves after H0; without it exit 3) and `--now "$(date -u -v+90M +%FT%TZ)"` (mac) / `date -u -d '+90 min' +%FT%TZ` (GNU). Without `--now` the CLI fixes `now` at start (`ci-gate-inventory.mjs:740`) but stamps `collectedAtUtc` later (`:767`), so `measure` throws `collectedAtUtc is in the future` after the whole 12 minute run, and no evidence is written. The real fix is a code change (re-read `now` after collect) and must land before H0 (`scripts/` is a verifier input); the `--now` form is the no-code workaround. Also: `--out` to a scratch path first, not `_docs/separation/evidence/`. |
| C-10 | 174 | "`gh api rate_limit` core remaining at least 500 first" vs "600" in the same line and line 178 | 600 everywhere (budget used 216 counted calls; G8 listing needs more than 384 more and aborts informationally) |
| C-11 | 174, 176 | "`--collect` has never run live (UNVERIFIED)" | ran live 31 Dec: 216 calls, 12 min under load, exit 1 with measured 1,0,1913,4 (this file) |
| C-12 | 175 | "R3 declared file merged (the file on main still carries PROPOSAL text; confirm, UNKNOWN)" | declared `requiredChecks`, `checkAppId 15368` and each exclusion are `ACCEPTED` on main; control workflows exist on all four mains (blob shas in section 1) |
| C-13 | 174 | `check` then register of the collector output | state that the collector output is refused by `check` (`unknown key inputs/findings`) and name the converter or ruling that precedes registration (section 4, item 3) |
| C-14 | 175 or a new line | go/no-go "tests green first" | state that after H0 registration `ah-c2-evidence-record.test.mjs` fails 6 tests (it assumes null candidate SHAs); run the tests on a pre-H0 checkout (`git worktree add --detach <H0^>`) or exclude that file after H0 |
| C-15 | 17 to 18 (F-1, F-2) | rows 1,2,3,5,... have `blocker` text and rows have no verifiers | on main now: every row 1 to 15 has verifiers; `blocker` is null except row 2 |
| C-16 | 9, 11 | "read at `7c13c9825`" | current heads; and "C4 verifier ... pending" lines (3, 87) follow C-3 |
| C-17 | 233 | C14 slot 1:05 to 1:50 | the collect alone is 12 to 18 min on this host; the R4 hold target is 45 min, so plan 20 min for collect plus four dispatch runs of 5 min |
| C-18 | `AGENTS.md` (not under `_docs/separation/`) | mailbox events on issue `#795` | `scripts/mailbox-notify.sh` defaults to `#1019` (script header); 795 is read-only history |

Order of risk for tomorrow: C-1 and C-2 (the commit phase will STOP at F7), C-4 (cannot name the blocking PR at gate), C-9 (C14 wastes 12 minutes and the hold clock), then the section 4 items (rulings, not edits).

## 6. Cleanup

Clinic worktree `claude-h0-rehearsal` removed after this push, scratch dir `/private/tmp/claude-501/s/152295474634/scratchpad/h0-rehearsal/` removed, c14-clones fast-forwarded only (already up to date), canonical clinic and backend-components clones not modified (read-only `git rev-list` and `git diff-tree`; one `git fetch` in the shared Clinic repo before the run, which moved remote-tracking refs only).
worktrees removed: 1, kept: 0
