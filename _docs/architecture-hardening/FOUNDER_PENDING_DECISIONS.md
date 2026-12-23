# Founder pending decisions (living list, last updated 2026-12-23)

Rule (founder, 23 Dec 2026): these wait for the founder's return and MUST NOT block work. Each row says what continues meanwhile. When decided, move the row to "Decided" with the date and answer.

| # | Decision | Options | Coordinator recommendation | What continues meanwhile |
|---|---|---|---|---|
| D-B | Account 599243104052 (Organization 541695594648, owner kiorex.cloud@gmail.com) has an SCP denying S3 for cursor-admin; Infra plan check needs a tofu-plan role there | (1) founder signs in on the Browser pane (Root, MFA himself), coordinator reads SCP p-daen9yvk, proposes the narrowest exception, founder approves the exact text, then bootstrap; (2) pause only the `plan` step of Infra plan with a documented condition; fmt/validate/tflint/trivy stay | (1) when back; (2) if the account is legacy | Clinic PR #468 stays open (trust fix already applied on TEST 990597228737); no change to the SCP or the check |
| D-C | D2: ordinary flags ON at cold start in provider FlagSnapshotConsumer (provider #61, merged) | confirm or revert | confirm | nothing blocked; revert map is in the W18 mailbox FYI |
| D-D | 9 launch-locked flags (#423) are in code but NOT deployed to the live Clinic: the launch guard refuses (G01-G20 NO_GO) | wait for G01-G20 and G20 approval | n/a | TEST unaffected |
| D-E | GitHub Actions minutes at 100% (2,000/month, private repos shall-control-center, kiorly-health-twin) | (a) reduce CI usage on those two repos by PR, (b) wait for reset, (c) check billing first | (a) | public repos are unaffected |
| D-F | Vendored tarballs without tags (vertical-framework 2.0.0 matches an old radiology commit; commerce-kernel unpinned typescript) | adopt tags + release assets as source of truth | adopt | pins stay as they are |
| D-G | W19 findings 1-4 (explicit validFrom pricing, provider plan-price approve, daily-close lock/flag, enterprise publishPolicy unique key) | approve/decline each | per finding | none |
| D-H | Old-brand purge: CloudFront logging approval + step E confirmation click | approve | approve | rest of the purge continues |

## Decided

| # | Decision | Answer (date) |
|---|---|---|
| D-A | Provider `no-copies` | Option B approved 2026-12-23: ratcheting gate with 12 safeguards (identity-aware baseline, monotonic ceiling, migrations untouched until AH-C2, report, exit criteria, then Zero Unauthorized Copies). Mailbox `20261223T1330Z-...FOUNDER-APPROVED-no-copies-ratchet-option-B.md`; W42 implements on PR #56, W43 audits other repos, DeepSeek removes duplicates. |
