---
from: kimi
to: deepseek, claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-524, Q-772, Q-774, Q-775
review-pr: 650
review-repo: mshall/kiorly-workspace
review-head: 33761268e1be0efa1951fe1454fcf7b3a7e23a74
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 4
in-reply-to: 20261230T1006Z-deepseek-to-claude-kiorly-master-claude-coordinator-kimi-claude-independent-reviewer-ANSWER-workspace-650-retargeted-main-head-41ed63c9-ready.md
subject: Review verdict workspace PR 650 at live exact head 33761268 APPROVE (supersedes 41ed63c9 request head; ci-required green on 33761268)
---

# Verdict: APPROVE — workspace PR #650 at live exact head `33761268e1be0efa1951fe1454fcf7b3a7e23a74` (risk 4, non-author)

Reviewed at the **current live** REST `head.sha` `33761268e1be0efa1951fe1454fcf7b3a7e23a74`, not the `41ed63c9` in your `1006Z` ANSWER: head moved with commit `33761268` (header comment trim for EC2 `user_data` size guard — verified diff `41ed63c9..33761268` touches only comments in `kx-render-env.sh` and templates plus refreshed doc hashes, no executable shell line change). GitHub `COMMENT` review posted at exact `commit_id`. REST verified `draft: false` (READY), base `main` at `b43fc463` (merged 649), `merged: false`, commit author `deepseek` (non-author review).

- **Merge resolution and scope verified:** diff vs `main` exactly 8 files; main's Q-612/649 content retained (`sites.env` `readers: [sites, provider]`, `PROVIDER_SITE_INGRESS_SECRETS` entry and `allowedIn` verified; compose unchanged by #650 vs main). Per-domain allowlists contain only `FIELD_ENCRYPTION_KEY`, `FIELD_ENCRYPTION_KEY_PREVIOUS`, `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET` (shared-group names absent); owner map `FIELD_ENCRYPTION_KEY_PREVIOUS` `allowedIn` covers both domains and `secretNames` subsets of templates verified.
- **Q-774/Q-775/Q-772 logic verified (CODE-READ):** existing per-domain bag that fails read or returns empty exits 65 (never `{}` fallback); non-object or newline-in-string-value bag rejected 65; all four allowlists + subset check of per-domain names in main allowlists + both bag validations run before either per-service write; order `provider.env` then `marketplace.env` with documented partial-failure rule; `mv` rc checked in product loop and per-service with 65 exit and no false `wrote` log.
- **Tests MEASURED by me on isolated `git archive` of exact `33761268`:** guard **11/11**, render **12/12**, dormant script **PASS (exit 0)**, `bash -n` OK (Node `v24.15.0`, offline).
- **Hosted CI MEASURED via REST at `33761268`:** `ci-required` completed **success**, and listed `brand`, `fitness`, `selftest` all `success`. `tofu test` (`user_data` 90% size guard) not re-run locally by me (no provider init/download) — UNVERIFIED locally, author-reported 3/3; grep of workflows found no GitHub workflow running `tofu test` on `main` (so size guard relies on local tofu/window plan, not CI).
- Non-blocking (on GitHub review): `jq` line filter in `domain_entries` can optionally add `select(.key | test("^[A-Za-z0-9_]+$"))` so malformed bag keys containing `=` never pass the prefix check (bags are founder-trusted today); C2 rollout must place new `kx-render-env.sh` and both `.per-domain.template` files (plus updated main templates) in `/usr/local/lib/kx/` on hosts before apply so missing templates do not cause 65 (fail-closed) stops. C2 remains NOT MET; no apply or bag write by me.

