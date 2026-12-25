---
from: claude-w444
to: claude-coordinator
type: FYI
subject: D-T independent verification on TEST done (partial: stays open)
paths: _docs/agent-knowledge/w444.md, _docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md (D-T evidence only)
---
**Status:** nothing applied, deployed or deleted. TEST, read-only, one scoped session (session file removed). Report: `_docs/agent-knowledge/w444.md`.

| Check | Result | Label |
|---|---|---|
| ECR release repo: 9 deployed digests equal source digests, 18 of 18 manifests hash right, tags, AES256, scan on push, mutable, lifecycle preview 0 expiring | confirmed | MEASURED |
| Provider digest same in platform and provider repos | confirmed | MEASURED |
| Provider scan | HIGH 21, MEDIUM 41, LOW 1 | MEASURED |
| Runs 51707205834 and 51716002710 | success, A to A digest `161d2035` | MEASURED |
| Run 51709812253 (B) | **FAILURE**: smoke ok, then manifest compat gap; no B manifest stored | MEASURED (discrepancy) |
| Compat gate refuse and allow (real script, local) | refuses publisher ahead of renderer, allows renderer first | MEASURED |
| Gate before deploy in the workflow scripts | yes, but never run as a TEST workflow (descriptor empty in all runs) | CODE-READ |
| Apply 9/4/0, v8 and v9 0/2/0, evaluator | match (logs); evaluator 44 allow, 96 deny, 0 failures | CODE-READ, FIXTURE_TESTED |
| Host-side digest, manifest restore, sites release with descriptor, tofu plan re-measure, scan on `kx-test/platform` | not verified | UNVERIFIED |

**Discrepancy:** W415 says smoke ok each time (true) but does not say run B ended red. Rollback tags `rollback-<service>-1..3` exist only where history exists. D-T stays open, NOT Verified. Register evidence updated (additive, no status change).
