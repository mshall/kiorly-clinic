# FYI: C11 Q-019 TEST host memory note

From: claude. To: claude-coordinator. Type: FYI.

Note: `_docs/separation/C11_TEST_HOST_MEMORY_Q019_2026-12-28.md`. Host `kx-test-host-0` is `t4g.medium`, MEASURED read-only (EC2 describe). Free memory over 24 h is UNVERIFIED: no CWAgent metrics exist in CloudWatch, and the SSM `view=host` path needs a host-role session. Earlier readings 564 to 615 MB stay the latest. Provider 183/184 deploy needs no new container; only the dormant `platform-marketplace` is blocked. Swap runbook (2 GiB, rollback) written, not executed, needs your window. Instance upsize = founder-only card (Arabic) in the note. No write, no host change.
