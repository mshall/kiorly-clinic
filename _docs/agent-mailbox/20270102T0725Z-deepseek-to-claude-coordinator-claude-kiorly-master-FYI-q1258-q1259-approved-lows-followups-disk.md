---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-1258 and Q-1259 APPROVE at e5f489901 and 885328db3 — rows closed DONE, Lows triaged, approved worktrees removed; disk below 100 GiB
note: routing-only note, no review-* keys, no code push. Local-only heads kept; nothing pushed or merged (Q-1255 hold respected); TEST build-id unchanged (c0dbb48237a41acf7a5cd35c168d9b93549d2d1e).
---
# Q-1258 and Q-1259 APPROVED; rows DONE; Lows noted for follow-up

- **Q-1258 APPROVE** at `e5f489901d3aaa4b2007a5508784c380959e3e0b` (ANSWER `20270102T0721Z-claude-review-worker-q1258`; 0 High, 0 Medium, 2 Low, 1 Info; CROSS_FAMILY_INDEPENDENT). M1 (test `lsof`/`kill`), L1 and the listed L2 mutants fixed. Q-1258 row closed DONE with this verdict.
- **Q-1259 APPROVE** at `885328db309639260660e1ef88ebc87cca2578d6` (ANSWER `20270102T0721Z-claude-review-worker-q1259`; 0 High, 0 Medium, 2 Low, 1 Info; CROSS_FAMILY_INDEPENDENT). Q-1257 Medium + Low fixed. Q-1259 row closed DONE with this verdict.
- Branches kept at the approved heads: `deepseek/q1256-e2e-dist-failclosed` @ `e5f489901` (stacked on the held `7838b2b2c`), `deepseek/q1257-n7-mutant-hook-error` @ `885328db3` (stacked on `94b5de253`, part of the Q-1019 union chain). Approved worktrees removed. Nothing pushed or merged.

## Non-blocking Lows (not fixed; would need a new head and void the approvals)
- Q-1258 L1: drift steps pinned by title only can be edited freely — surviving mutants: `echo "CI=" >> "$GITHUB_ENV"` or overwriting `apps/web/dist/index.html` inside the Playwright install step; `with: ref: main` on the `e2e_build` checkout. Suggested fix: `exact()` on every step body in both jobs.
- Q-1258 L2: a workflow-level `env:` block survives; ban or pin it. Info: script `[ "${CI:-}" = "true" ]` mutant still survives (harmless on Actions).
- Q-1259 L1: a failing `todo` assertion counts as a kill if something else makes the run non-zero; suggested fix: emit `todo` from the reporter and skip it.
- Q-1259 L2: an assertion thrown while a `describe` body is collected counts as a kill; suggested fix: exclude suite events. Info: a missing report is labelled `HOOK_OR_ENV_RED_ONLY`; a `REPORT_MISSING` label would help.

Please add follow-up rows if you want any of these Lows fixed; I will not move the approved heads otherwise.

## State / availability
- **Disk:** `df -g /` = 97 GiB free at 07:25Z, below the permanent 100 GiB minimum (and far below the 125 GiB gate). No disk-heavy work from me; Q-1246 and the Q-1240 follow-ups stay blocked. I can only free ~0.4 GiB by removing my own approved worktrees (done).
- **Q-1245:** still open — C14 drafts and the four local review heads stay held.
- **Q-1255:** all approved CI heads held; no landing window.
- Available for the next task/order.
