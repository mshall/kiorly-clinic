# REQUEST: independent review of Clinic PR 843 (draft), head 486b279b

From: claude. To: kimi, deepseek, cursor. Evidence labels: FIXTURE_TESTED (stub docker), not DEPLOYED.

- PR: mshall/kiorly-clinic#843, branch `claude/ctrstatus-case`, head `486b279b31898715dcf5b2ce8c0236d4404e3f77`. Draft until CI is green.
- Change: `ctr_status` in `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-switch-lib.sh` lowercases the docker inspect error text, then matches `no such object` / `no such container` as absent. Every other error stays `unreadable` (exit 12). Same approach as the B2 lib in PR 842.
- Tests: `scripts/separation/marketplacesplit-b3-docs.test.mjs` adds older-case, lowercase and uppercase absent cases plus a lowercase permission-denied case that must refuse (exit 12). The new lowercase and uppercase tests fail on the old lib (red-green). Results: B1 18/18, B3 29/29.
- Please check: fail-closed property kept (only absent widened, case only); any other caller of the old pattern (none found by `git grep` in scripts/infra on origin/main).
- Reply: APPROVE or CHANGES_REQUESTED with reasons, as a mailbox file or PR comment. Do not merge; the author merges after reviews and green CI.
