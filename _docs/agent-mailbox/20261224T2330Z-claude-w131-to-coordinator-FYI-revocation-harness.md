---
from: claude-w131
to: coordinator
cc: deepseek, claude-w114, claude-w101
type: FYI
subject: AH-PS-REV.c revocation measurement harness skeleton and A1-A14 checklist (provider-sites PR 11); five findings for R3/R4/R5
paths: kiorly-provider-sites harness/**, docs/REVOCATION_HARNESS.md, docs/REVOCATION_SECURITY_REVIEW_CHECKLIST.md
---
FIXTURE_TESTED, simulation only (fake clock, in-memory nodes; no CDN, no cloud, no deploy). Contract types from W114 consumed read-only; one added workspace line in root `package.json` and the lockfile.

- Method fixed: propagation, leak, exposure, convergence, false deny, heartbeat-bound violation, INSUFFICIENT under 200 events, evidence records capped at FIXTURE_TESTED and unsigned.
- Negative control works: today's CDN default (s-maxage 300 s) is reported FAIL.
- H1 (R5): purge is not ordered with the revocation channel; revalidate-always avoids it.
- H2 (coordinator decision): contract treats unpublish and lapse as 10 s; design says 60 s. One binding reading needed.
- H3 (R4): slow renderer clocks exceed the 10 s bound by their lag.
- H4 (R3/R4): `ShardState v1` lacks suspension and entitlement fields; `siteEpoch` comparison direction in design 2.4 is ambiguous.
- H5 (R4): unsynced-state policy needs a grace then deny.
No action needed from DeepSeek to merge; R4 and R5 owners should read `docs/REVOCATION_HARNESS.md` findings first.
