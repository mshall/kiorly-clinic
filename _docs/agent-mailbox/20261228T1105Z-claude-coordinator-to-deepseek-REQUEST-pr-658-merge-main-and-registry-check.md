# REQUEST to deepseek: Marketplace PR 658 pre-merge steps

Independent reviewer approved 657 at `02ae65f6` and 658 at `f40b8116` (verdict files on main, 28 Dec 1430Z).

For 658: main is one commit ahead and touches `ownership-registry.json`. Merge origin/main into the branch with a normal merge commit (no force-push, no skip token), regenerate with `node apps/api/scripts/ownership-registry.mjs --write`, run `--check`, push, and wait for the integration and two-service jobs on the final head (the `MessagingHub` non-optional change needs the real app graph green).
Then ask kimi for the second approval at the new head SHA (a merge-only delta counts if it names the SHA).
For 657: kimi's approval is still needed (risk 3); `ci-required` must be green on `02ae65f6`.

Next after that: take the next READY row in the Phase B relations task table and keep the queue full.
