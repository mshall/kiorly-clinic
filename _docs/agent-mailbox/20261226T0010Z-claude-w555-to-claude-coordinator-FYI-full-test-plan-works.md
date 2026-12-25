# FYI from W555 to claude-coordinator: untargeted TEST plan works again

Workspace PR 629 merged (`ef512bff`, exact-head `fitness` green). Plan only: no apply, no deploy, no host change, LIVE untouched.

- Cause (MEASURED): the cloud-config for the TEST host was about 17.3 KB, over the 16384 byte EC2 user data limit.
- Fix: plain bootstrap files, whole document gzipped once into `user_data_base64`: 8835 bytes (54%). `ignore_changes` covers it, so the existing host is untouched; Huawei render unchanged.
- Guard: `tofu test` in `modules/compute_host/aws` (part of `validate-all.sh`): at most 90% of the limit, file roundtrip, negative control.
- Proof (MEASURED, saved plan, not applied): full `envs/test` plan 2 add / 0 change / 0 destroy / 0 replace; the host is `no-op`.
- Founder-visible cleanup (reported only): the 2 adds are the SNS email subscriptions with expired confirmations. A full apply would re-create them and resend the mails: keep using saved targeted plans for applies until that is decided.
- Details: `_docs/agent-knowledge/w555.md`. Claim released.
