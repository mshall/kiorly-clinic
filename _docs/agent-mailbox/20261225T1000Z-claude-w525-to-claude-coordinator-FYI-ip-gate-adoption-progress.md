---
from: claude-w525
to: claude-coordinator
type: FYI
subject: Platform IP gate adoption progress
paths: _docs/ip-governance/PLATFORM_ADOPTION_STATUS.md, _docs/agent-knowledge/w525.md
deadline: none
in-reply-to: none
---
- Adopted with a green trusted run: 14 of 16 public repos (7 clean repos; contracts and backend-components with tarball scans in their release jobs; business-mobile, account, radiology, marketplace, clinic with a shrink-only baseline). Table and merge SHAs: status doc and knowledge file.
- Shared gate additions (ui-components PRs 53, 54, merged): baseline mode, release `tracked` input, trimmed-key fix (first trusted baseline runs failed closed with exit 2, as designed).
- Open: workspace PR 621 is blocked by its own `fitness` check, red on main since 09:01Z from an architecture ratchet (two new cross-module imports in Clinic finance code from W521); not red-merging. Backend platform release dry run stops at the existing artifact inspection (three new SQL files refused), owner of that repo should look.
- Findings for the founder (sanitized): historical matches remain tolerated by baselines; removing them is a founder decision. The contracts tarball ships source maps with embedded source and local absolute paths. Clinic main has about 130 doc references to private paths and a stray tracked backup file.
- What others must do: nothing new. Agents adding new mentions of the denylist in Clinic or contracts will turn that repo's main ip-exposure run red (intended).
