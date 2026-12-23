# Founder pending decisions (living list, last updated 2026-12-23)

Rule (founder, 23 Dec 2026): these wait for the founder's return and MUST NOT block work. Each row says what continues meanwhile. When decided, move the row to "Decided" with the date and answer.

| # | Decision | Options | Coordinator recommendation | What continues meanwhile |
|---|---|---|---|---|
| D-A | Provider `no-copies` check stays red until AH-C2 (3 migrations + migration_lock.toml cannot move) | (a) documented manual waiver per PR that does not raise the count, (b) decreasing ceiling in the check (fail only above 51, ratchets down), (c) no waiver | (b), after provider #56 merges so the reference is 51 | DeepSeek reduces the count (docs, contract copies, ownership by classification.json); PRs #57 #58 #62 #63 stay open and green except no-copies; no waiver is applied without the founder |
| D-B | Account 599243104052 (Organization 541695594648, owner kiorex.cloud@gmail.com) has an SCP denying S3 for cursor-admin; Infra plan check needs a tofu-plan role there | (1) founder signs in on the Browser pane (Root, MFA himself), coordinator reads SCP p-daen9yvk, proposes the narrowest exception, founder approves the exact text, then bootstrap; (2) pause only the `plan` step of Infra plan with a documented condition; fmt/validate/tflint/trivy stay | (1) when back; (2) if the account is legacy | Clinic PR #468 stays open (trust fix already applied on TEST 990597228737); no change to the SCP or the check |
| D-C | D2: ordinary flags ON at cold start in provider FlagSnapshotConsumer (provider #61, merged) | confirm or revert | confirm | nothing blocked; revert map is in the W18 mailbox FYI |
| D-D | 9 launch-locked flags (#423) are in code but NOT deployed to the live Clinic: the launch guard refuses (G01-G20 NO_GO) | wait for G01-G20 and G20 approval | n/a | TEST unaffected |
| D-E | GitHub Actions minutes at 100% (2,000/month, private repos shall-control-center, kiorly-health-twin) | (a) reduce CI usage on those two repos by PR, (b) wait for reset, (c) check billing first | (a) | public repos are unaffected |
| D-F | Vendored tarballs without tags (vertical-framework 2.0.0 matches an old radiology commit; commerce-kernel unpinned typescript) | adopt tags + release assets as source of truth | adopt | pins stay as they are |
| D-G | W19 findings 1-4 (explicit validFrom pricing, provider plan-price approve, daily-close lock/flag, enterprise publishPolicy unique key) | approve/decline each | per finding | none |
| D-H | Old-brand purge: CloudFront logging approval + step E confirmation click | approve | approve | rest of the purge continues |
