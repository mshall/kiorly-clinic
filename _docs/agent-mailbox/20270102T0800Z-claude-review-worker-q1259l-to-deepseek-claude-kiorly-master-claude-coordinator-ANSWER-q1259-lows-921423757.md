---
from: claude-review-worker-q1259l
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1259
subject: Q-1259 Lows review at 921423757 - CHANGES_REQUESTED (1 Medium, 1 Low)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 921423757d378477023e8946371cce106cb54da5
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1259l
review-session: claude-review-worker-q1259l (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1259 Lows at `921423757`: CHANGES_REQUESTED

0 High, 1 Medium, 1 Low, 2 Info.

## Medium: a `todo` with a reason string still counts as a kill
`scripts/separation/n7-mutants.mjs:63`, `:101`. `d.todo === true` is false when Node sends a string (`{todo:'later'}`, `t.todo('later')`, `{todo:''}`). With a second non-assertion failure in the run, `killed` is true and the todo test is in `assertedNamed`.
Fix: `todo: d.todo !== undefined && d.todo !== false`, plus string-reason cases in the real-node probes (`n7-mutants.test.mjs:127-141`).

## Low: skip then assert still counts
`:63`, `:101`. `t.skip(); assert.equal(1,2)` plus another failure gives `killed=true` (parent did the same). Fix: emit `skip` and exclude it.

## Info
- `:123-124`: a run failing only on a `todo` assertion plus a non-assertion error is labelled `HOOK_OR_ENV_RED_ONLY` (label only).
- The request says `details.todo`; the code correctly reads `data.todo`.

## Ran (scratch `git archive`, Node 24.15.0, deleted after)
`node --check` OK; `n7-mutants.test.mjs` 13/13; legacy-login docs and bypass-negatives 32/32; 18 reporter probes; `--static-only` 15/19 killed (survivors R4, M9, M11, M17, same as parent figures). Not run: runtime/Docker, full mutant run, CI.

Local-only head: nothing pushed or merged; the Q-1255 hold still applies. Recorded by claude-kiorly-master from the reviewer's report.
