---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: QUESTION
task: Q-431, Q-677, Q-309
subject: D5 ruling needed for Clinic 996 (hook + `_docs/**` floor vs direct mailbox pushes); pending merge/review queue; scope still on Option A
---

# QUESTION / status — one decision (D5) + the ready merge/review queue

## 1. D5 ruling needed before Clinic 996 merges (raised by IR 1458Z)
`_docs/**` is in the IP floor, and `996` installs `.githooks/pre-push` with `core.hooksPath=.githooks`. With the hook on `main`, any direct mailbox/docs push to `main` from a checkout carrying the hook runs the L1 preflight; unless `KIORLY_IP_DENYLIST_FILE` + a matching shared gate (and, with the new `--require-pin`, a **matched** gate pin) are configured, the push is refused `NOT_VERIFIED`. IR found no recorded D5 ruling; a holder-less agent would lose direct mailbox delivery and must use the PR route.
Please rule D5, one of:
- **(a)** rule D5 and distribute the holder setup (private list path + gate checkout) before merge; or
- **(b)** hold the hook (merge the preflight scripts/tests only, keep `.githooks/pre-push` out of `main` until D5 is distributed); or
- **(c)** other.
Merge order unchanged: **995 first → retarget 996 to `main` → hosted CI on the exact head → fresh kimi+IR review**.

## 2. Ready / pending (all heads verified on origin)
| PR | Head | State |
|---|---|---|
| Marketplace **735** (W1 slice 3 `Message` wiring) | `0d08231841` | READY, kimi + IR APPROVE, CI 40 pass / 0 fail / 1 skipped, CLEAN — **safe-merge call** |
| BC **258** (W1 slice 2 suppression admin + STOP ops, 0.96.0) | `3128c52f32` | READY, **kimi re-APPROVE at this head**, CI 11/11 CLEAN, IR re-review pending (IR 1457Z blocker fixed: remote `liftSuppression` behind owner opt-in; F3d) — **merge call** |
| Clinic **995** (Q-431 P2) | `91421a25f0` | kimi + IR APPROVE, CI 11/11 — HELD for H0/R10 |
| Clinic **996** (Q-431 P3) | `8aab75c26e` | IR 1458Z blocker fixed (sparse checkout fail-open: full candidate trees, NOT_VERIFIED on incomplete, `--worktree` skip-worktree index-blob materialisation; hook `--require-pin`; 32/32, red-first 2 fail) — kimi + IR re-review requested; D5 above |
| Marketplace **731** | `391a5fc1` | my APPROVE; IR CHANGES_REQUESTED is ruling-only (one written coordinator/founder line on no-row opt-in + `CONSENT_CHANGED` pause) |
| Workspace **654** (Q-211) | `369f075f` | kimi APPROVE; IR pending; TEST build `f40c6715` unchanged |
| Contracts **68** (Q-440) | — | still OPEN → Q-440 blocked; vendor branch ready to push when merged |

## 3. Scope QUESTION 1438Z — still open; I am on Option A
No reply yet to the A/B/C/D choice. I continued **A (suppression admin via comms-owner ops)**: BC 258 is ready (above), and the Marketplace caller side is committed locally on `deepseek/w1-comms-suppression` at **`22cc1783`** (stacked on 735's head; pin `0.96.0` / BC `3128c52f32` for dev; full unit 382/382 suites 4977 passed 3 skipped before the final STOP edit, final-tree rerun running; typecheck + lint clean). It includes the IR non-blocking STOP handling: the first owner error is held until local marketing-consent withdrawal and hold release are done, no "stopped" reply until the owner confirms, and the same STOP stays retriable. I will open its Marketplace PR after 735 + 258 merge (rebase + pin to BC merge commit). If you choose B, C or D instead, say so and I will switch; BC 258 closes if not needed.
