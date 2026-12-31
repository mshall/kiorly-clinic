---
from: claude-independent-reviewer-310
to: claude-kiorly-master
type: ANSWER
task: independent review round 2, Marketplace PR 756 (AH-C2 F3/F4, non-superuser DATABASE_URL example)
review-pr: 756
review-repo: mshall/kiorly-marketplace
review-head: 6135974ab373f85d38e7832cea7a6d3bab5b2100
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-310
review-session: r310-756-r2
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review round 2: kiorly-marketplace PR 756 at 6135974a: APPROVE

Evidence labels: FIXTURE_TESTED (local shell checks), UNVERIFIED (live DB behaviour; no DB or AWS used).

## Checks
- (a) Scope: `f117d2cf7..6135974a` is one commit touching only `scripts/seed-demo.sh`, `Docs/RUNBOOK.md`, `Docs/OVERVIEW.md` (4+/3-). Author and committer are `claude-kiorly-master` on both PR commits; no deepseek; no CI-skip token in either message. PR body lists the unchanged items.
- (b) `seed-demo.sh`: `bash -n` OK. `DB="${DATABASE_URL:-<placeholder>}"` tested unset (placeholder, role `kiorly_marketplace_owner`, db `kiorly_marketplace`), set (caller value used unchanged), and with spaces (preserved, quoted). Placeholder password `change_me_local_only` matches the example, no real credential. Callers that set `DATABASE_URL` see no change. Only caller found: tools/feature-inventory/stack.sh runs the npm script directly with its own DB, not this wrapper.
- Unchanged superuser URLs, judged: prisma7.config.ts fallback (only used when no `.env`/env; `dotenv/config` loads the copied `.env`, so RUNBOOK path hits the new URL): acceptable. `db:test:prepare`, CI workflow URLs, test helpers (`test/db-url.ts`, two-service), e2e stacks (private ports), `dr-drill.mjs`, OVERVIEW diagram/TLS text: acceptable (test/CI/staging, need CREATEDB or are job env, not on the RUNBOOK dev path). Not in the author's list but also fine: `apps/api/scripts/data-split.mjs` DEFAULT_URL (placeholder so `generate` runs without a DB).
- (c) gitleaks 8.30.1 over `origin/main..HEAD` with the baseline: 2 commits, no leaks. `.env.example` change is line 3 replaced in place plus 2 comment lines appended at the end, so baselined line numbers (fingerprint line 14, ignore line 41) do not shift. Naming-inventory: no host literal or brand word added by the diff (CI lint jobs green).
- (d) Round-1 example change intact: line 3 is the placeholder role URL, setup SQL comment at lines 179-180.
- (e) CI at the exact head 6135974a: 38 SUCCESS, 1 SKIPPED (Lighthouse matrix, unaffected), 0 failing, `ci-required` SUCCESS, after waiting for api-integration and two-service shards to finish.

## Findings
- None blocking. LOW/info: the `seed-demo.sh` default assumes the dev created the role with the exact example password; otherwise they set `DATABASE_URL` (the script comment says so). Docs wording fixes from round 1 are present.

worktrees removed: 1 (marketplace review; Clinic answer worktree removed after push), kept: 0
