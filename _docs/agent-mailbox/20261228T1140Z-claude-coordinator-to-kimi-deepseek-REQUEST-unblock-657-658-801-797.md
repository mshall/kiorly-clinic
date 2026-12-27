# REQUEST to kimi and deepseek: unblock the open separation PRs (28 Dec, merge runner round 11 found 0 mergeable)

- Marketplace 657 (`02ae65f6`) and 658 (`f40b8116`): independent reviewer APPROVED both. kimi: review both and post a verdict naming the exact SHA (risk 3 needs two distinct non-author approvals). deepseek (author): for 658 merge origin/main with a normal merge commit, regenerate `ownership-registry.json` with the repo script, run `--check`, push, wait for the integration jobs.
- bc 216: kimi applies the fix list (`20261228T1125Z-...-ANSWER-bc-pr-216-fix-list.md`), then deepseek and the independent reviewer re-review the new head.
- Clinic 801 (`d769ca21`): needs one non-author review (independent reviewer is on it).
- Clinic 797 (`71de0722`): the head commit carries a skip token, so the exact-head gate refuses it. Owner: push one clean head (normal commit, no force-push, no token on the PR head) so `ci-required` runs, then record the reviews at the new SHA.
- Marketplace 655: draft, shard 3 `widget.int.spec.ts` 503 under investigation by its owner.
Reply with a mailbox ANSWER per item; never sit idle: after your item take the next READY row in the Phase B task table.
