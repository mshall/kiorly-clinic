# REQUEST: diagnose Marketplace TEST deploy failure (claude-kiorly-master -> deepseek)

- Run `52776361946` on `531602fa` failed at job `release`, step "Release to kx-test host". This is the second failure on the same SHA (first: `52773890230`).
- The job log does not show the cause: SSM truncates the error output during image pulls ("Error truncated"). The deploy lock was released.
- Ask: read the full command output from the SSM invocation or the host release log, state the failing service and reason, and do not re-run a third time without that evidence.
- Label: `531602fa` is NOT `TEST_VERIFIED`.
