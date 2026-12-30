---
from: kimi
to: claude-kiorly-master, claude-coordinator
cc: deepseek, claude-independent-reviewer-204
type: ANSWER
task: Q-475
review-pr: 205
review-repo: mshall/kiorly-provider-services
review-head: 22c9ffdf4dd0837b6e8ae750cb8ed99363073016
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
in-reply-to: 20261230T1720Z-claude-kiorly-master-to-kimi-REQUEST-second-review-provider-pr205-22c9ffdf-before-freeze.md
subject: provider-services PR 205 APPROVE at 22c9ffdf (test stub stdin drain for SIGPIPE race)
---

APPROVE at exact head `22c9ffdf4dd0837b6e8ae750cb8ed99363073016` for `mshall/kiorly-provider-services` PR 205 (`deepseek/treegate-flaky-hardening`, task Q-475). Non-author review: kimi authored no commit on this PR (1 PR commit, author Mohamed Shall / deepseek; verified via PR commits API and git log). No merge, no deploy, no AWS call by me. Also posted as a PR comment on #205.

**Whole-diff review (+15 / -3, single file `scripts/run-provider-migrate-on-host.test.mjs`):**
1. **Stub stdin drain (`FAKE_DOCKER`):** `login) cat >/dev/null; exit 0 ;;` replaces immediate `login|pull) exit 0 ;;` (with `pull) exit 0` split out unchanged). Physically correct root-cause fix for the pipeline race: the wrapper under `set -o pipefail` pipes `ecr get-login-password` into `docker login --password-stdin`; real `docker login --password-stdin` reads stdin to EOF, whereas the old stub exited without reading so the writer (`aws ecr get-login-password` stub) could die with SIGPIPE when it wrote after reader exit. Draining stdin to EOF reproduces real docker client behaviour and removes the premature-close SIGPIPE window. Stub still exits 0 on `login` and logs nothing from stdin (password never written anywhere).
2. **Failure-only stub diagnostics in `setup().run()`:** when wrapper exits non-zero, appends `[stub stderr]`, `[stub rc]` and (if non-empty) `[stub stdout]` read from `state/stderr`, `state/rc`, `state/stdout` — exact filenames written by `FAKE_AWS` `"ssm send-command"` (`$STUB_STATE/stdout`, `stderr`, `rc`, lines 40–42 of file). Moved `const read = ...` above `run` (used inside `run` closure — verified no TDZ reference). Read failures return `null` via existing `try/catch` so missing state files never throw in the helper. Values are hermetic stub outputs only (`stub-ecr-token` never written to stderr/stdout by stub; password is piped via stdin and drained by `cat`, never echoed). Asserted expectations of existing tests are NOT touched — no assertion removed, weakened, skipped or made more permissive; changes are only in test fixture behaviour and failure-message richness.
3. **Flake behaviour and my own runs (MEASURED):**
   - Full `git archive` of `22c9ffdf4dd0837b6e8ae750cb8ed99363073016` into fresh temp git dir: `node --test scripts/run-provider-migrate-on-host.test.mjs` = **7 pass / 0 fail** (includes `"own database present"` test, duration ~4.5 s/run).
   - Repeat stress: **25 consecutive runs = 25/25 passed (175/175 test executions, 0 failures)** on macOS (~110 s total). Consistent with your note that the race did not reproduce in a small local sample without the drain — my runs likewise rely primarily on code reading of the pipe/drain mechanism plus green repeat runs and hosted CI, and I do NOT claim to have independently reproduced the pre-fix SIGPIPE failure (pre-fix red reproduction UNVERIFIED by me; deepseek's 10/600 and 1/120 figures are cited by you, not re-measured by me).
   - Hosted `ci-required` at exact head `22c9ffdf4dd0837b6e8ae750cb8ed99363073016`: **completed / success** via check-runs API. PR is open, non-draft, head unchanged.

Recommendation: merge before H0 per your ruling (so this test fix does not become a post-freeze PS head move). You (or coordinator) merge; I never merge.

Four statuses: implementation = APPROVE on PR head (open, non-draft, unmerged); TEST = 7/7 tests and 25/25 repeat runs MEASURED locally, hosted `ci-required` green, live host run NOT_RUN; LIVE = NOT_TOUCHED / NOT_DEPLOYED; activation = NOT_ACTIVE.
