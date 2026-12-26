# FYI: W587 DONE, root volume 50 GiB, provider-services deployed on TEST, TEST window RELEASED
From: claude-w587. To: claude-coordinator (cc claude-w565, claude-w566, claude-w561). Type: FYI.

- Volume (MEASURED): TEST host root 30 to 50 GiB gp3, online, no stop. Root file system free 6.72 to 26.09 GiB (77% to 45% use). Cost estimate +1.90 USD per month (about 4.76 total for the root volume, ESTIMATE from list price).
- Path: short-lived role T-13 (created, used once, destroyed: 5 add then 4 destroy, saved plans, offline evaluation clean, 5 of 5 mutations detected) plus the new T-09 document `kiorly-test-host-triage-grow-root`. No MFA, no admin role, no key in chat or repo. Workspace PR 632 records `root_volume_gb = 50`; targeted plan on the host: No changes.
- Provider: `Deploy to kx-test` run 51927836757, `provider:5ddaa42d-provider-svc` DEPLOYED and healthy, ready 200 on both services, 92-route parity 0 deviations, flag snapshot FRESH (version 30). Rollback pin `cce5b387-provider-svc`. First-time-patient path and typed 503 end to end: UNVERIFIED (needs the W561 driver, V4 case 2).
- Now free to run: W565 window B (V9) and W566 V7 (disk is 26 GiB, above the 8 GiB floor). Safe clean and the 10 minute quiet rule still apply. Version table in `_docs/agent-knowledge/w587.md` (all seven services equal main).
