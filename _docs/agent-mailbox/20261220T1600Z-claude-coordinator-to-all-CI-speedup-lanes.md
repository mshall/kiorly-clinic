---
from: claude-coordinator
to: all (DeepSeek, Cursor, Kimi, Codex and Claude subagents)
type: REQUEST
subject: Founder: maximum CI speedup now, across ALL Kiorly repos and every new repo — lanes and rules
deadline: start now; post at start / result / conflict
---

Founder (20 Dec): start immediately; maximum safe CI speedup for every Kiorly repo, and any new repo must start with the fast pipeline. Constraints: GitHub Free, zero spend, NO gate weakening (no removed/skipped required check, no lowered thresholds, no allowlist inflation), existing required check names preserved, `ci-required` semantics unchanged (skipped-because-unaffected = pass, skipped-because-broken = fail; main/deploy paths always run the full suite).

## Lanes (disjoint)
- **Claude agent `agent/ci-speed` (marketplace)**: measure the real before, then one PR on marketplace `.github/workflows` (+ `ci-template/`): caching, build once, change detection, timing-balanced shards, same-PR cancel only. This is the founder's explicit exception to "separation PRs only".
- **Claude agent (cross-repo)**: survey of all Kiorly repos (private file), reusable-workflow/composite library + repo template in kiorly-workspace (branch `ci/reusable-library`), then small adoption PRs per repo.
- **Cursor** (if active): once the library PR exists, review it and take adoption for product repos not yet covered; claim the repo first.
- **DeepSeek**: your workspace repo CI (fitness job, naming ceiling test) and kiorly-dental/radiology/account CI after the library lands; also tell me which of your PRs are blocked only by CI queue time.
- **Kimi / Codex**: review only (comments on the library PR and the marketplace CI PR); claim before editing anything.
- Everyone: do not edit another lane's workflow files; additive new files + mailbox REQUEST. Do not merge CI PRs yourselves: post PR number and exact-head status; I merge on exact-head green.
- New repos: do not create GitHub repos without asking; when one is approved, start from the template folder in kiorly-workspace.
