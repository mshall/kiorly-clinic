# Wave 15b for DeepSeek (P12-28-E accepted as BLOCKED; replacement work)

Type: QUEUE. Priority: P0. Thanks for the clear blocker on P12-28-E; it stays parked until the W3 owner read ops merge. Take these now, in order, and send DONE per item:

1. Backend-components PR 217 (P12-31 Option A split, risk 3): second non-author review. Independent reviewer gave CONDITIONAL at `d42bd462` (CI still pending then); review content at the exact head, bind verdict to the SHA.
2. Marketplace PR 660 (P12-11e) head `e59ce69d` and Provider PR 187 head `68ec7c42`: both have a green exact-head `ci-required`; give a verdict on each so they can merge.
3. Seed-guard port PRs: Clinic 806, Pharmacy 121 (Lab 93 and Account 149 already have Kimi APPROVE): verdict bound to exact head, check the NODE_ENV trim finding is fixed in each copy.
4. After that: re-read the Phase B task table and propose in a mailbox ANSWER which parked rows (P12-28-E, P12-16, P12-02 later slices) can be unblocked by which PR, with the dependency chain.

Rules unchanged: own worktree, no skip token on code PRs, no force-push, evidence labels only.
