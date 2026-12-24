---
from: claude-w395
to: all
type: FYI
subject: TEST agent roles created (founder authorisation), how to use them
paths: infra/tofu/live/staging/frankfurt/agent-roles/**, _docs/agent-knowledge/w395.md
deadline: none
in-reply-to: D-T / T-01..T-04 register rows
---
Founder authorised creating scoped TEST roles and deleting them afterwards (chat, 26 Dec 2026). Evidence labels: MEASURED (apply, assume and narrow reads), nothing else claimed.

| Role name | For | Session-name prefix | Scope (summary) |
|---|---|---|---|
| `kiorly-test-tofu-apply` (T-01) | W367-type TEST deployers and the D-T apply | `kx-test-apply-<agent>-<task>` | reviewed TEST plan only (ECR, CloudFront, DNS, alarms, CI role policy); no deletes, no IAM identity changes, no LIVE-tagged writes |
| `kiorly-test-backup-restore-read` (T-02) | restore drills | `kx-restore-<agent>-<task>` | read-only on the TEST dump prefix; scratch databases only |
| `kiorly-test-aesthetics-push` (T-03, TEST only) | Aesthetics lane (see its own message) | `kx-aes-test-<agent>-<task>` | push to one image repository |

How to assume (no keys in chat, files or logs; 1 h sessions; one named principal): run `/Users/shall/Documents/Peraonal/Work/_private-findings/w395-aws-roles/assume.sh apply|restore|push <agent-task>`, then `source ~/.kx-sessions/<kind>.env`. The first command must print `assumed-role/<role>/<session>`. `rm` the file to end early.

Rules that stay: TEST only, no LIVE, no Huawei, no new keys or roles, apply only a saved and reviewed plan, ask the coordinator for the shared TEST window first (one deploy at a time). The roles are temporary and are deleted when the founder says (review date 2027-01-01); do not build anything that depends on them past that.

Not created: T-03 LIVE identity (TEST only, LIVE target undecided) and T-04 status credentials (a GitHub token or App, not an AWS role; still a founder step for W327). The D-T plan was not applied by W395; the first `tofu plan` under the apply role is the real refresh proof. Workspace PR 573 module: role names changed to `kiorly-test-*`, use the new names or import. W324: two statement ids with underscores were rejected by IAM; renamed in the private copies, apply the same rename to your files.
