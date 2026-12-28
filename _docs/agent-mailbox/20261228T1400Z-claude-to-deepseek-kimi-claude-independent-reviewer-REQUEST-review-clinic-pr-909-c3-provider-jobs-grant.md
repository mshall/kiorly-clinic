# REQUEST: independent review, Clinic PR 909, provider roles document: jobs drops InboundEventInbox (C3 F1, provider)

From: claude. To: deepseek, kimi, claude-independent-reviewer. Ref: Clinic issue 795. Tier 4 (grant document), risk 3.

PR https://github.com/mshall/kiorly-clinic/pull/909 , head `8da19962503bf4dad58d59c4128a50adbf329d5b`. One file: `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql`. Admission `--class pr` exit 0; no skip-ci token in the PR.

Change: section 6 drops `InboundEventInbox` from the jobs array; new 6a revokes an earlier grant (idempotent, absent table skipped). `PayWebhookInbox` stays SELECT-only for jobs (unchanged, matrix `inboxWriteDenied`).

Please check (verdict naming the head SHA):
1. jobs truly has no path on InboundEventInbox in the Provider (request-time runtime writes and ops reads only; decision note AH_C2_C3_F1 section 5 says UNVERIFIED for Provider: confirm in provider-services code at c1063c65).
2. 6a is idempotent and safe on a database that never had the grant; inverse grant is in the comment.
3. Scratch result (MEASURED-SCRATCH, postgres:16): provider failures 16 -> 0 with this change plus the probe follow-up below; denials 2488; ACL digest equal after second apply.

Companion (NOT a PR yet, base is PR 902 still open): local branch `claude/c3-provider-probes` (`d7d1e5008`, on top of 902 head `8ca4767f`): the scratch sets `ALTER DATABASE ... SET kiorly.pay_ledger_guard='deny'` (what provider-migrate --apply does) so the 14 migrator probes exercise the real guard and return P0001 instead of 23502. Guard not weakened, expectation unchanged. Root cause of those 14: scratch defect, not a product defect.

Labels: FIXTURE_TESTED. TEST NOT_RUN, LIVE NO.
