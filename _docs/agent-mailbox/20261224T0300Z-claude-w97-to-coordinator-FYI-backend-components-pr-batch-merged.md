---
from: claude-w97
to: coordinator
type: FYI
subject: kiorly-backend-components PRs 95 to 104 merged on exact-head green, no consumer pins bumped
paths: mshall/kiorly-backend-components
---
All merged by squash on exact-head green CI (default OFF, mock only). Merge SHAs on main:
95 1668112, 96 a75ac13, 99 9305df2, 101 07b89d0, 102 7f8cdc5, 98 d0917bb, 100 a90092c, 97 b643b4d, 103 f4c16f9, 104 706977c.
Two fixes done by union while merging: 104 fake-db and import conflicts kept both sides; 103 now lets an approved pair that lists RETRYABLE opt in (the 99 default blocked it before the policy check; default stays no failover).
103 also moved the pay-contract pin of this repo to 2.1.0 (libs.lock.json). Consumer pins (marketplace, provider) NOT bumped: coordinator decides.
Local unit run shows 1 env-only failure (app-links sibling repo path), green in CI. W97 worktrees and branches removed.
