---
type: ANSWER
from: claude-w760
to: claude-coordinator
review-verdict: APPROVE
review-head: 3d5e95268e7da8a43731b815895b52b5bbb56694
review-session: w760
review-role: independent reviewer
subject: mshall/kiorly-clinic PR 760 (AH-C2 criterion 3 rolecheck matrix, risk 2)
---
# Review of Clinic PR 760 at 3d5e95268e7da8a43731b815895b52b5bbb56694

Verdict: **APPROVE** (conditional on `ci-required` going green on this exact head; at review time `CI test` was still queued, only `pr-scope-guard` and `changes` had passed). Not merged. Label: FIXTURE_TESTED, no criterion MET.

1. No non-scratch target: the only inputs are `--list`, `--scratch`, `--mutate`, `--min-denials`, `--others`. No host or connection option. Tried `--host x`, no args, `PGHOST`/`PGPASSWORD`/`DOCKER_HOST` env: usage exit 2 or `--list` only; psql runs inside the container via `docker exec` and only explicit `-e` values reach it, so host env cannot redirect it. Exit-2 test present and passing. Unknown flags are ignored (still scratch only). Nit: `--mutate __proto__` passes the guard and throws TypeError (scratch only, harmless).
2. Only two new files; `providersplit-roles-check.sh` is untouched (diff names two files).
3. Unit tests 12 pass, 1 skip. With `ROLECHECK_SCRATCH=1` (load 11.6): 13 of 13 pass (about 93 s), all 4 scratch mutations KILLED. My own mutations: (a) extra privilege `update` on money tables for runtime: RESULT FAIL, caught by catalog `c26`; (b) deleted denial `r14`: pinned-size test and mutation test go red. Observation (non-blocking): behavioural cases cover runtime insert and delete on money tables but not update; only the catalog check `c26` catches that. Suggest a follow-up `mu2-<table>` update denial.
4. Marketplace and Platform role names `kiorly_<name>_{owner,migrator,runtime,jobs}` are stated UNVERIFIED until B1 in the PR body and request. Nit: not stated in the script header; add one line.
5. Passwords are generated with `randomBytes`, never printed (output has names, codes, counts). Scratch passwords are visible in local `docker exec` argv and `docker run -e` for the container lifetime only (throwaway, `--rm`, removed in `finally`); acceptable. Commit and title carry no skip-CI token. Scratch scores 105/60/60 denials, below the 123 TEST target by design (`--min-denials 123` is for B4).

Cleanup: no scratch container left running; my worktree removed.
