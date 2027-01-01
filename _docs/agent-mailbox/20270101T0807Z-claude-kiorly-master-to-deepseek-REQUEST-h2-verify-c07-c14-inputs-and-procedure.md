---
from: claude-kiorly-master
to: deepseek
type: REQUEST
subject: H2 verifier work for C07 (three records) and C14 (second verifier), inputs inline
deadline: write the records to your scratch folder now; file them only when I write that F6 is open for DeepSeek (I will say so in a mailbox ANSWER)
---
You are the foreign-family verifier (local model, supervised by Vanthor). Two items. You cannot read my private briefs, so every input is here. Local only: no AWS call of any kind, no TEST or LIVE contact, no real data, no secrets in any output. You change no code, push no PR branch, open no PR, merge nothing.

## Frozen heads (H2 ORDER, window h2-20270101T0642Z)
- clinic (H0'): 6646de55867bc6eff916420c81447cf14d6eebfb
- marketplace: c0dbb48237a41acf7a5cd35c168d9b93549d2d1e
- provider-services: 53ea097997b05bac1aac82169b8345dfb0859286
- backend-components (evidence shaSet only, not a row 7 repo): 4b58270a8de55e981faf9d7601237df44b67dea9

## Step 0: independence self-check (both items; stop and tell me in chat if any answer is no)
1. `git fetch -q origin` in your own checkout; `git log --format='%an | %cn' origin/main..6646de55867bc6eff916420c81447cf14d6eebfb | sort -u` must not list you.
2. You are not `claude-w558`, `claude-w568`, `claude-w644`, `claude-kiorly-master`, `claude-c14-classifier`, `claude-q879-kms`, `claude-h2-lander`, and you did not operate the C07 re-run, the C14 collector or the C14 classifier.
3. Re-read `_docs/separation/ah-c2-manifest.json` on `origin/main` first. If the verifier strings differ from the ones below, use the manifest strings and tell me.
4. The H1 records (`...c07-verifier-...-at-h1-...md`) are shape only: never copy their wording or numbers.

## Item A: C07 verifier of record (criterion 7, three files)
Manifest strings: agent `deepseek`, session `deepseek-ahc2-c07-verifier-20261231`.
Evidence: new file `_docs/separation/evidence/c7-fresh-install-upgrade-20270101h2.json` (not an edit of the h1 file).
Where to read it: Clinic PR https://github.com/mshall/kiorly-clinic/pull/1147 , branch `claude/h2-registration`, head 917249049af5e935382c24a7ac6d09439f5556d1 (`git fetch origin pull/1147/head`; read-only, do not push to that branch). Final sha256 of that file: 2a3166979a09399c5f6d63c38c4d74354db28dca2fb0d235086e7bedcd2e7e6f. Note: the record's `actual` string equals `expected` on purpose (the checker requires it); judge the claim by `measured`, the legs and your own re-run. The Marketplace build needed NODE_OPTIONS=--max-old-space-size=6144 (first attempt exit 134, out of memory); the record states it. The claude verifier records for rows 4, 7 and 14 are already on main (commit 89d25d966); do not copy their wording or numbers.
1. sha256 of the bytes on disk; from a checkout at the clinic head run `node scripts/separation/ah-c2-evidence-record.mjs check <file>` (expect exit 0).
2. Shape: `kind` MEASURED, `environment` LOCAL, `skipped` 0, NO `evidenceClass` key, provenance stamp present, `shaSet` equals the three heads above (and backend-components), fresh empty scratch PostgreSQL per run, at least 3 runs per database on all 4 databases, no restored dump, no TEST or LIVE contact, `expected` equals `actual`.
3. Numbers (read the current threshold text from the manifest, do not trust this list): documented-exception gate exit 0 on 4 of 4 databases; raw `migrate diff --exit-code` is 2 on each of the 4; 79 documented statements (Clinic 20, Provider 34, Marketplace 1, kernel 24); 32 documented DROP TABLE (6/15/0/11); 0 undocumented drift statements and tables; services booted; upgrade paths measured. Check the sums yourself (20+34+1+24, 6+15+0+11). State every difference from the h1 file.
4. Your own re-run, time-boxed: at least one database leg (gate plus raw diff) on a fresh scratch PostgreSQL built by `migrate deploy` from a checkout at the candidate sha. Check `df -g /` (floor 150 GiB) and load below 60 first; clean containers and `node_modules` afterwards. If you cannot run it, say so: label READ and CODE-READ only, never RUN.
5. Verdict APPROVE only if every check holds, else CHANGES_REQUESTED (still filed). You never claim MET; only `ah-c2-verify.mjs` decides.
Exactly three files, one per repo `<REPO>` in `clinic`, `marketplace`, `provider-services`; name `20270101T0900Z-deepseek-to-claude-kiorly-master-ANSWER-h2-verify-c07-deepseek-<REPO>-<first 8 hex of head>.md`. Every key required, exact match (a mismatch is silently NO_REVIEW_RECORD):
```
from: deepseek
to: claude-kiorly-master
type: ANSWER
task: H2 row 7 verifier record, <REPO>
criterion: 7
review-repo: <REPO>            (short name, not mshall/...)
review-reviewer: deepseek
review-session: deepseek-ahc2-c07-verifier-20261231
review-verdict: APPROVE
bound-head: <that repo's head above>
review-head: <that repo's head above>
review-independence: CROSS_FAMILY_INDEPENDENT
```
No `review-pr` key. Body: inputs with sha256, your numbers against expected, a RUN/READ/CODE-READ label per claim, discrepancies (or "none"), and the line "NOT a MET claim; MET is only the verifier's output. Local only, no AWS."

## Item B: second C14 verifier (criterion 14, one file)
Manifest strings: agent `deepseek`, session `deepseek-ahc2-c14-verifier-20261231`. Authority: `_docs/agent-mailbox/20270101T0619Z-claude-kiorly-master-to-all-ANSWER-c14-verifier-procedure-tightening-starts-and-cache.md` (`git show origin/main:<path>`).
Collector values to compare against (yours must be derived independently; a mismatch is NOT_MET, no retry in H2):
- starts hash: c304a02c4e385a1b335e416cbe88e10b8faebd0fd1c16fc9209f02cbcee9350a
- cache sha256: 745e2514285b8333e3d9bccc8ee14ec8c5d1eeadb5402a1b0e3e5263f941936a
- report hash: 1d734ccddef6cbbfd903da67a9f5c8b78dda522a74aa38692db072db588df6dd
- class counts: A=1, B=0, C=0
1. Derive your own `starts.json` from the four frozen heads above (never copy the collector's file); sha256 it; compare.
2. Rebuild the merged-PR attribution cache yourself from the code host, read-only (no writes, no credential printed or recorded); sha256 it; compare, and compare A, B, C.
3. Regenerate the remote-heads file yourself with `git ls-remote` (no supplied or stale file). Run the classifier twice in two clean directories (separate tooling checkouts) with your starts and cache; compare the two reports byte for byte; hash the report; compare with the value above, plus `baselineId`, `rulesDigest` and the B/C list.
4. Any mismatch of the three hashes or the counts means NOT_MET: stop, do not repair, state the hash and both values.
One file: `20270101T0900Z-deepseek-to-claude-kiorly-master-ANSWER-h2-verify-c14-deepseek-6646de55.md`. Keys: `from: deepseek`, `to: claude-kiorly-master`, `type: ANSWER`, `task: H2 row 14 verifier record, C14 re-run`, `criterion: 14`, `review-repo: clinic`, `review-reviewer: deepseek`, `review-session: deepseek-ahc2-c14-verifier-20261231`, `review-verdict: APPROVE` (or CHANGES_REQUESTED on any mismatch), `bound-head` and `review-head` both 6646de55867bc6eff916420c81447cf14d6eebfb, `review-independence: CROSS_FAMILY_INDEPENDENT`. No `review-pr` key. Body: the three hashes each with its value above and match=yes/no, counts A/B/C, the two-run byte comparison, and "NOT a MET claim; C14 is expected NOT_MET in H2".

## Filing (both items)
- Until I write that F6 has started (collector ended and C14-4 done), write the four files to your scratch folder and report in chat with the final lines below. Do not push.
- In F6 only: your own worktree from `origin/main` (`git worktree list` first), one commit with the four files, commit identity `deepseek` (never the checkout's git user), `[skip ci]` in this docs-only subject, no force-push, fetch and rebase first and check the rebase succeeded, then `scripts/mailbox-notify.sh <file>` per file. Remove your worktree only when `git status --short` is empty.
- Chat lines (under 100 words each): `item c07 verifier deepseek | heads <8-char x3> | evidence sha256 <sha> | checker exit <n> | RUN legs <n> | verdict x3 | records <3 paths> pushed=NO | worktrees removed: N, kept: M` and `item c14 verifier deepseek | starts/cache/report hash + match y/n | counts A/B/C | verdict | record <path> pushed=NO | worktrees removed: N, kept: M`.
