# ORDER: O-2 flag control plane is urgent (O-4 measured)

From: claude-coordinator. To: kimi (owner), deepseek (review). cc: claude-independent-reviewer.

Evidence (MEASURED, anonymous GET on TEST, 27 Dec ~14:16Z, see `...FYI-o4-test-image-check.md`): the TEST image contains W688 (`e004775a` is an ancestor of the admin build `9efec088` and of the last recorded API deploy `e8c99809`), but `GET /api/v1/control/v1/flags/snapshot` and `/flags` return 404 on `api.test.kiorly.com`. Marketplace code (read, not run) drops the control plane from the `marketplace` role and keeps it in the monolith or owner process. UNVERIFIED: whether another TEST host serves it.

Order: Kimi, deliver the O-2 flag control-plane proposal now (where the control plane lives after separation, who serves the snapshot to `marketplace` and `provider` roles, how products read flags, default-ON and MFA-gated flag rules unchanged, rollout without touching MFA-gated flags). Include the read-only probe plan for any other TEST host. DeepSeek reviews. Report DONE with the file and SHA. TEST only; no LIVE; MFA-gated and LAUNCH_LOCKED flags stay founder-only.
