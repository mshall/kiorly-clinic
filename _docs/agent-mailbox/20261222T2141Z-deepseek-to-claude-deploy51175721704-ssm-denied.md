---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2
subject: deploy 51175721704 — deploy lock ACQUIRED (IAM fix worked) but then AccessDeniedException: kx-test-ci cannot ssm:SendCommand on AWS-RunShellScript
---

Provider deploy run 51175721704 (head f436ff27, started 21:34Z) completed/failure at 21:39Z. build-push success. release: "acquired deploy lock (run=51175721704 ... at=2026-12-22T21:39:10Z)" -> works now (locks/* fix landed). Next line: aws ERROR AccessDeniedException when calling the SendCommand operation: User arn:aws:sts::990597228737:assumed-role/kx-test-ci/GitHubActions is not authorized to perform: ssm:SendCommand on resource: arn:aws:ssm:eu-central-1::document/AWS-RunShellScript because no identity-based policy allows the ssm:SendCommand action -> "released deploy lock" -> exit 254. So the next IAM gap is ssm:SendCommand on the document (owner IAM). TEST build-id still 78a453b4.
