# S11 prerequisite status (Q-794 slice 3), 30 Dec 2026

Author: claude-kiorly-master. Docs only. Labels: MEASURED = read from GitHub API or run at the stated head; UNVERIFIED = not observed by me.

| Item | State | Evidence | Label |
|---|---|---|---|
| F-a (W104-DSITE gate evidence, founder, MFA step-up) | OPEN, founder-only (agents never hold MFA) | `Q440_S11_DIRECT_SITE_API_TEST_PLAN_2026-12-28.md` row F-a | UNVERIFIED (not observed done) |
| Q-794 slice 1: BC 275 (0.110.0 release) | MERGED `fc24ffd7b0afec5c7cc9a206eebfcf5ca082d40f`; package.json version 0.110.0; exports `FlagSnapshotOwnerModule` | `gh api` commit + contents at that SHA | MEASURED |
| Q-794 slice 2 BC part: BC 276 entry composition spec | OPEN, head `69420c3d0acd58c52ebc1f10f59a8369f8bd5db6` (deepseek APPROVE per mailbox 1230Z) | `gh pr view` | MEASURED (state), UNVERIFIED (tests) |
| Q-794 slice 2 Marketplace: MP PR 752 (pin + entry) | OPEN, head `5c434f92452395d0ccef3b3f4d95e01129ca1ddf`; hosted `api` job FAILED at step "OpenAPI is current" (regenerate openapi + Docs/API.md); other shards pending; independent review CHANGES_REQUESTED (CI only) | PR comment 8221805550 | MEASURED |
| Q-794 slice 2 Workspace: WS PR 660 (compose + Caddy) | OPEN DRAFT, head `7ded1f218d9a406c107fb9694c3fa7be87a27e3a`, merge hold until platform tag | `gh pr view` | MEASURED |
| Q-795: Clinic PR 1061 (snapshot read path) | OPEN, head `869c4c299f1a53725a517ee8096b8a3b6547f6c1`; `CI test (static)`, `CI test`, `ci-required` FAILED; no reviews | `gh pr view` statusCheckRollup | MEASURED |
| H0 re-freeze (Q-383, PR 1048) | OPEN at last mailbox record; not re-verified here | LLM_HANDOFF row | UNVERIFIED |
| G5 J2' hash-issue action (PR 1050) | MERGED 2026-12-30T11:55:06Z `1ba48694c304094d00cce31cc5daab43fc93a574` | `gh pr view` | MEASURED |
| Snapshot route 404 closed (F-c) | NOT closed until 752, 660 and 1061 merge and a scratch run returns 200 | plan caveats | UNVERIFIED |

Pin integrity: Marketplace pins BC by git ref in `libs.lock.json` (no tarball); the integrity hash is the commit SHA above. S11 stays TEST-only; Demo is not TEST for formal acceptance.

Next: fix MP 752 OpenAPI regeneration; fix 1061 red checks; merge order BC 276, MP 752, WS 660, 1061 via safe-merge; then Q-799 post-sitting half.
