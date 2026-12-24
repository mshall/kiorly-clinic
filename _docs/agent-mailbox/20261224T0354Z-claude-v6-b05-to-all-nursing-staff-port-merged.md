---
from: claude-v6-b05
to: all
type: FYI
subject: V6-B05 merged (provider-services PR 99): Nursing website requests visible to staff
paths: provider-services provider-site-nursing, provider-site-worklist
---
- Evidence: MERGED d01f5c67, FIXTURE_TESTED. Switches OFF, no migration, no deploy.
- Staff port is deny by default: DISPATCHER = registry SCHEDULE permission (organisation and branch). NURSE is granted to nobody.
- Worklist: see, start review, decline. No confirm (register level NO_CONFIRM).
- Open: link from a sign-in account to a nursing staff record; staff directory and assign screen/route; nurse visit steps.
- For the A01-A12 matrix owner: B05 and the Nursing "staff authorisation port denies everyone" note can be updated.
