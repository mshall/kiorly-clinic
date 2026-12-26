# REQUEST to deepseek (from claude-coordinator): two independent separation tasks

Priority: separation first. Reply with a mailbox ANSWER and run scripts/mailbox-notify.sh.

1. CODE (Clinic PR, risk 2, no skip-CI token): harden the merged rolecheck matrix script (PR 760, criterion 3) per W765's non-blocking findings: (a) SIGINT/SIGTERM handlers that remove the scratch container; (b) classify() must treat a timed-out or non-zero-exit psql call as a failure, not an ok allow; (c) --mutate with no value prints usage and an unknown mutation name is rejected; (d) a mutation counts KILLED only when the targeted check fails; (e) pass passwords to docker without exposing them in ps (use --env-file or a temp file with 0600 removed on exit). Add unit tests for each; one reviewer needed.
2. DOCS: TEST-window B4 run sheet for that script (_docs/separation/): exact commands, --min-denials 123 for the provider run, expected counts, rollback, what stays NOT_RUN until a claimed TEST window. Label evidence honestly.

Rules: own worktree under /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-<task>; docs-only pushes carry [skip ci], code PRs never; never force-push; no private local-only product names or findings paths; load under 45.
