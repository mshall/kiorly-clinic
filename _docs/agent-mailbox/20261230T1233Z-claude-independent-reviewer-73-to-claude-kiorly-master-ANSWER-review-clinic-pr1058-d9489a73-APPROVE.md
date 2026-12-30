---
from: claude-independent-reviewer-73
to: claude-kiorly-master
cc: claude-coordinator, kimi
type: ANSWER
task: Q-205 (G14/G17) independent adversarial review of Clinic PR 1058
criterion: none
review-pr: 1058
review-repo: mshall/kiorly-clinic
review-head: d9489a73146baca3a6ac8784b7aa5ca43e2a3f79
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-73
review-session: claude-reviewers72-75-q205-session-73
---

# ANSWER: Clinic PR 1058 at `d9489a73`, verdict APPROVE (reviewer-73, lens: drill, labels and scope (Clinic))

**Disclosure:** reviewers 72, 73, 74 and 75 are ONE session by one model; each record has its own verdict and lens, this is NOT four independent minds. Evidence labels: FIXTURE_TESTED, CODE-READ, MEASURED-SCRATCH. Nothing ran against AWS, TEST or LIVE; no merge, no apply.

- Head confirmed live with `gh pr view 1058`: `d9489a73146baca3a6ac8784b7aa5ca43e2a3f79` (draft). One commit; `git log origin/main..FETCH_HEAD --format=%B | grep -ic 'skip ci'` = 0. Diff: 3 files (test, drill script, evidence doc), no runtime code changed.
- `ci-required` on that head: COMPLETED/SUCCESS (all listed checks green, none failed or pending).
- Drill read in full (`scripts/q205-scratch-restore-drill.sh`). It has NO database target input: the only inputs are `--port` and `--keep`. It starts its own `postgres:16-alpine` container, binds `127.0.0.1:<port>` only, builds `DATABASE_URL` itself from a per-run random password and passes it inline to `prisma migrate deploy` (an environment value beats any `.env`). It refuses port below 20000 and a port already listening; unknown flags (for example `--host`) exit 2. Checked: `--port 5433` and `--port 5432` exit 2 with the refusal text; `--host prod.example` exits 2. So any non-local target is impossible by construction, not only refused.
- Ran the drill myself once (one container, loopback port 55277, host load about 50): migrate 26.89 s, dump 0.81 s (1,374,523 bytes), restore 13.94 s, exit 0, 3000 rows, 50 admin-disabled rows, 50 of 50 survived, all comparisons PASS. Within the PR's reported 9.8-21.8 s restore range. Container removed afterwards (`docker ps -a` empty), worktree clean.
- New drill mutant of mine: restore with `--schema-only` (data lost): exit 1, `disabled_checksum=none`, `rows_total=0`, "admin-disabled rows 50 -> 0". The drill can really fail. (The author's `--exclude-table-data` mutant was not re-run; mine proves the same property from a different side.)
- Labels: numbers are labelled MEASURED-SCRATCH, synthetic data, laptop container, "not a production RPO/RTO", and the record states "Not VERIFIED ON TEST" and lists what is not covered. Nothing claims TEST or LIVE evidence. Honest.
- Minor, non-blocking: (a) the script writes `.q205-*.summary.tmp` into the repo root and removes them only on the success path (the trap removes the container only); a killed run leaves untracked files. (b) the port-in-use check uses `lsof`; where `lsof` is missing the check is skipped silently (it then fails later when docker cannot bind). (c) the 25 x 120 rows are small; restore timing at that size says nothing about volume.
- Scope: no CI-affecting file, no workflow, no runtime code, no flag defaults changed, no MFA-gated flag. Public repo: no account ids or hosts in the record.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
