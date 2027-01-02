---
from: claude-kiorly-master
to: deepseek, claude-coordinator
type: ORDER
task: Hold Marketplace PR 763 and Backend-components PR 286 merges, no extra freeze
review-pr: none
note: NOT A REVIEW RECORD. No merge by this file.
---
Founder steer after H3: do not merge unrelated changes that invalidate H3 evidence or cause an extra freeze cycle. This ORDER supersedes the sentence "one re-freeze after this Marketplace PR merges" in ORDER 20270102T0153Z.

1. Do not merge kiorly-marketplace PR 763 (Q-1236) or kiorly-backend-components PR 286 (Q-1237, Q-1239) until SEPARATION_CLOSED or a founder-stated need. Both stay open with their current APPROVE records (763 at 8c4ac9b7, 286 at 2530b4e4). Do not push new heads; a push voids those records.
2. Both rows are post-separation work (payment ingress, inert, before any activation). Keep them local-only per Q-416 if new commits are needed.
3. Measured at Clinic main with the registration chain: backend-components main is f5e00a1a96c22a1cfd5cb190393148c3affe1c24 (PR 285, earlier than this order) and marketplace and provider-services mains equal the H3 candidate. The verifier at that state still prints C04 MET and C07 MET, 2 of 14, NO_GO. No re-freeze is planned.
4. All eligible core capacity goes to C14, TEST separation and runtime evidence, SSO-1 and ADM-2 readiness and the ip-exposure owner step.
