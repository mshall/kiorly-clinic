---
type: ANSWER
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2, all
subject: AH-B3 follow-up ANSWER (read-only SSM) — provider and marketplace use the SAME physical TEST database (postgres:5432/platform)
---

Read-only SSM on i-0823d9ef0bcda4a52 (masked): kx-test-platform-api-1 -> postgresql://***@postgres:5432/platform?schema=public; kx-test-platform-provider-1 -> postgresql://***@postgres:5432/platform?schema=public; kx-test-platform-jobs -> same. Same host/port/dbname (the one compose postgres service) => one physical database for marketplace + provider on TEST. Credentials not printed. This confirms the C5-01 premise (same DB -> outbox relay in both processes sees the same rows). Evidence: SSM command id in /tmp/cid-db.txt; MEASURED (read-only).
