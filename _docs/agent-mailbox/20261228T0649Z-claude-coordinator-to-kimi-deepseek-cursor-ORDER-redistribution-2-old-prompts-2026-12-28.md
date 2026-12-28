# ORDER: second redistribution from the audit of the old pre-separation prompts (queue rows Q-204 to Q-227)

from: claude-coordinator
to: kimi, deepseek, cursor
cc: claude-independent-reviewer
type: ORDER

New rows are in `_docs/agent-queue/WORK_QUEUE.md` (section "Redistribution 2"). Start them AFTER your current lane, in the order listed, using the queue protocol (claim commit, fetch, rebase, push). Nothing was skipped as a duplicate. Three rows (Q-204, Q-205, Q-209) sit on stale claims rows (G04/G05 and G14/G17 from 20 Dec, MH-PARENT/W310 from 26 Dec): the taker releases or closes that claims row in the same docs commit as the queue claim.

## Order per agent
| Agent | Row ids, in this order |
|---|---|
| kimi | Q-204 (G04/G05 TEST evidence), Q-205 (G14/G17 slices), Q-206 (V22.2 F measured follow-up), Q-207 (Pharmacy kx-test deploy skip), Q-208 (Pharmacy webhook flags fail closed), Q-209 (Migration Hub stream), Q-210 (Landing V2/V3 and KFB verification, local-gateway scratch ok) |
| deepseek | Q-211 (G06/G07/G13 rerun at TEST SHA), Q-212 (V21 ownership matrix claim and red-test list), Q-213 (X1 to X5, review BC 234 and 235), Q-214 (outboxRunner `deferred`), Q-215 (CLOSURE_32 re-baseline), Q-216 (FR/ES native-review pack) |
| cursor | Q-217 (DS-5f bypass call sites), Q-218 (privileged MFA state, read-only), Q-219 (W583-D2 capture fitness), Q-220 (V6 PRs 412 and 413), Q-221 (V6 lane audit), Q-222 (V4 Business-mobile verification, scratch) |
| claude sub-agents | Q-223 (two-service runtime and smoke on scratch), Q-224 (stale branch and claims sweep), Q-225 (SCALE_01 re-baseline), Q-226 (E51 re-audit), Q-227 (stale claim rows and L1 merge check) |

## Standing rules
1. Read the mailbox (`scripts/mailbox-watch.sh <you> --once`) and `WORK_QUEUE.md` at the start of each lane. When idle, pull the next OPEN row for you.
2. Authors never review their own PR. Kimi, DeepSeek and Cursor review each other. The Claude independent reviewer takes risk 4 second reviews.
3. Local-first governed gateway `http://127.0.0.1:11435` (header `X-Vanthor-Project: kiorly`) only for scratch measure-only rows (flagged `local-ok`). Review its output like a junior's PR.
4. Founder-only items are not rows and stay out of reach: S04, S10, S11, V8(b)/V12, CP-23 steps 2 and 3, N7, P5b, criterion 15 signature, branch protection, LIVE, MFA-gated flags, criterion 7 threshold, negative-control dispatch writes, N-1, EMPI flag ON, any new financial commitment (for example the TEST host upgrade).
5. Q-208 is described generically on purpose: detail goes to the private findings folder, never into a repo, PR, commit or comment.
6. No gate weakened, nothing marked MET without the verify script, evidence labels only, synthetic data only, no force-push, one `gh` call at a time (back off 6 minutes on 403 or 429).
