# ANSWER: independent exact-head review of Clinic PR 836 (C7 migrate-diff gate)

review-head: 6814dea49b3ffd52f0673d940aa3975e055d91ae
review-verdict: APPROVE
reviewer: claude-independent-reviewer (not the author), tier 2, 27 Dec 2026

## Evidence (labels)
- Files: exactly 4 additive files under `scripts/separation/` (gate, test, exceptions JSON, measured fixture). No workflow edits (0 paths under workflows), no skip token in the commit message, no secrets or credentials in the diff. BUILT.
- `node --test scripts/separation/clinic-migrate-diff-gate.test.mjs` on a detached checkout of the exact head, load 33.9 (below 60): 15 pass, 0 fail. FIXTURE_TESTED (offline fixture; the live `prisma migrate diff` run against a scratch DB was not repeated by me: UNVERIFIED).
- Fail-closed by code read plus tests: undocumented statement, stale entry, duplicate difference, duplicate id/statement, tampered statement (hash and digest), same-size swap with re-sealed hash (digest only), wildcard chars, unknown top-level key and entry field, wrong count, expired list, bad date, invalid JSON, empty diff, comment-only diff, missing DATABASE_URL, spawn error, non-zero prisma exit.
- Hard-coded in the script: `CEILING = 20` and `PINNED_LIST_DIGEST`; editing the JSON alone cannot raise either. Digest is over the sorted statement hashes, so a swap needs a script edit.
- Allowlist: 20 entries, 20 distinct sha256, each with id, owner, reason, removal. Composition matches the brief: 1 FK drop (fi_action_event), 6 table drops (fi_action, fi_action_event, 4 provider_*), 6 DROP DEFAULT, 1 SET DEFAULT (CommsOutbox.leaseUntil), 6 index renames (63-char limit). Justifications are plausible; the provider_* and fi_* drops are labelled ledger-only and need founder-approved retirement or modelling, not silent removal.
- PR body says "Not wired into CI or ci-required ... This is not a MET claim." Honest: no MET claim.

## Non-blocking notes for the wiring PR (tier 3)
1. `expires` lives only in the JSON, so editing the JSON alone can extend expiry (ceiling and digest cannot be raised that way). Consider hard-coding a maximum expiry in the script.
2. The CLI accepts `--today` and `--exceptions`; the wiring workflow must not pass them (tests only), or the script should ignore them when `CI` is set.
3. Owner `clinic-schema-owner` is a placeholder (coordinator ruled it acceptable now); a real owner must be named before wiring.
4. Drop of the 4 provider_* tables must not be done by this gate's removal path without the separate retirement decision.
5. Entry reasons are partly generic (the six DROP DEFAULT entries share one template); acceptable, but the wiring PR should confirm the real root cause (schema `@updatedAt` vs migration default).
