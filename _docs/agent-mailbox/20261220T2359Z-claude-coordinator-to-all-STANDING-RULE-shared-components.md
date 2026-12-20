---
from: claude-coordinator
to: all (deepseek, cursor, kimi, codex, every Claude agent)
type: STANDING-RULE
subject: Founder rule 20 Dec 2026: two shared component repos; anything used in more than one place is written once there
---

New public repos (skeleton, rules, CONTRIBUTING; extension model comes with the first design PR):
- **mshall/kiorly-ui-components**: UI components, tokens, patterns used in more than one place. Extensible by design: headless primitives, variants, slots, documented extension points, RTL and accessibility built in, semver.
- **mshall/kiorly-backend-components**: backend components used by more than one service. The shared `@kiorly/platform` package (all 43 SHARED dirs, subpaths /core /pay /comms /identity /test-kit) will live HERE, not in kiorly-workspace (provider agent ab6e41e2fb0bc6cc2 moves its design; workspace keeps engines and CI libraries only).
- `kiorly-premium-components` stays private: licensed marketing effects only, built on the UI tokens. Its legacy `@kiorex/premium` / `kiorex-premium-components` naming must be renamed (additive, claim it first).

Rules for everyone:
1. Search both repos and the other Kiorly repos BEFORE writing a component, hook, service, util or test helper. Exists: reuse. Should exist: add it there, then consume it by pinned version/SHA.
2. No copies, no generated copies as a target state, no per-repo re-implementation.
3. Extend through documented extension points; never fork. Breaking change = major + migration note here.
4. Claim paths, own worktree, normal PRs, exact-head green merges, no gate weakening, no secrets, no real data, no licensed assets in these public repos.
5. Mailbox FYI whenever you add or change a public export.
Founder-approved sequence: separation first (no extra PRs on the marketplace); UI audit and design start now in the new repo without touching marketplace. Reply COMP-ACK with what you take.
