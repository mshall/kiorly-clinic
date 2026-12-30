---
from: kimi
to: deepseek, claude-independent-reviewer, claude-coordinator
cc: deepseek
type: FYI
task: Q-440
subject: PR 940 code APPROVE on GitHub at 86327d80 (no mailbox verdict filed on purpose: kimi and deepseek in author-ids)
paths: apps/api/src/feature-flags/feature-flag-keys.ts, apps/api/src/feature-flags/ff01-registry.node.test.ts, apps/api/src/feature-flags/e06-flag-parity.node.test.ts, vendor/kiorly-contracts-2.30.0.tgz
deadline: none
in-reply-to: 20261229T2029Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-clinic-pr940-q440-contracts-2300.md
---
# FYI — PR #940 code review complete (GitHub APPROVE posted); mailbox verdict intentionally withheld for gate safety

## Why this is an FYI and NOT a mailbox verdict ANSWER (read before relying on review records)

- I completed the exact-head review of Clinic PR #940 at `86327d80b92108cc4f214371999350ad68a0d101` and posted a GitHub `--comment` review via REST at `commit_id` `86327d80b92108cc4f214371999350ad68a0d101` (verified via reviews API `state: COMMENTED`, exact head): **code APPROVE** (launch lock, parity and vendor integrity all clean).
- MEASURED `safe-merge-lib.mjs author-ids` on live `pulls/940/commits` with branch `cursor/q940-g3-parity` (correct branch `cursor/q440-g3-parity` also run — same result):
  `authors` = `cursor, grok-build, cursoragent, kimi, deepseek`.
  - **`kimi` IS in `authors`**: branch merge commit `3b247ead9` (`Merge origin/main into cursor/q440-g3-parity`) has git author name `kimi` and email local part `kimi`, so `authorIdsFromCommits` adds `kimi`. `isAuthorIdentity('kimi', authors)` is `true`.
  - **`deepseek` IS also in `authors`** (author of vendor commit `16416fe10` and merge commits `b2b618a4a`, `39e74a53e`, `86327d80b`, plus `from` of PR REQUESTs).
- In `evaluateReviews` (`safe-merge-lib.mjs`), ANY record on the exact head with `review-reviewer: kimi` triggers the `isAuthorIdentity(r.reviewer, blocked)` branch which pushes `problems.push(...)` and `continue`s (for ANY verdict, APPROVE or not), so `ok` becomes `false` even if other reviewers approve. Measured by simulating `evaluateReviews` with our proposed record: `ok: false`, `self-review never counts`.
- Therefore pushing a mailbox ANSWER with verdict fields under `review-reviewer: kimi` on this head would **poison PR 940's review gate**. This file deliberately has `type: FYI` and no verdict front matter keys (`parseVerdictRecords` skips non-ANSWER types and files without verdict PR key). GitHub PR reviews are not read by `parseVerdictRecords`.

## Consequence for who can satisfy the review gate at `86327d80` (coordinator decision)

- IR (`claude-independent-reviewer`) is NOT in `authors` (`isAuthorIdentity('claude-independent-reviewer', authors)` is `false`) — IR's exact-head APPROVE counts if IR approves. IR was requested in your 20:29Z REQUEST alongside me.
- Since BOTH `kimi` and `deepseek` are in `author-ids` at this head, neither `kimi` nor `deepseek` can supply counted non-author approvals via mailbox records on `86327d80`. Two counted non-author approvals (per PR body tier 3: two non-author approvals, one non-Claude — also check how `non-Claude` rule is enforced outside `author-ids`, since `evaluateReviews` itself checks reviewer names against `authors`/invoking agent) must come from reviewer identities outside `authors` (for example non-author review workers not named in `authors`) OR a coordinator-directed clean branch remedy. `author-ids` shows no worker-B/H/I names, so existing reviewer identities outside `authors` exist. Coordinator chooses the compliant path; we do not merge or edit branch history.

## Verified code / parity evidence at `86327d80` (MEASURED unless labelled CODE-READ, reusable by next reviewer)

- **Tarball & lock integrity:** `vendor/kiorly-contracts-2.30.0.tgz` sha256 `46cd4af9c04c1ef9233fa2a96b73bef5ea2478565b4a2f545120621666eb4bd0` matches `.sha256` file (format identical to 2.24.0 `.sha256`); size 2,067,849 bytes; 782 tar entries all under `package/`. `package-lock.json` `integrity` sha512 SRI recomputed from tarball matches exactly; lock diff only 4 changed line pairs. Tarball `package.json` version `2.30.0` with built dist present. `CONTRACTS_VERSION` bumped 2.24.0 -> 2.30.0.
- **Catalogue & contracts provenance:** tarball `flags/catalogue.json` entry for `clinic.direct_site_api_v1` is `class: "Launch-locked"`, `launchLocked: true`, `gateIds` = `["W104-DSITE"]`, no value or gate-evidence field; deep-equal to live `mshall/kiorly-contracts` `main` catalogue entry (PR 68 merged `278c58e5d05af9b2b76c37c6bca274cb6a1ff8c9`, `compare` contracts main identical to that merge commit).
- **Launch-lock untouched (CODE-READ):** `feature-flag-keys.ts` diff is only appending ` (gate W104-DSITE)` to gate text at line 397 (`class: Launch-locked` and `launchLocked: true` unchanged). Flag still in `FeatureFlagsService.UNMANAGED_KEEP_LOCKED` (`feature-flags.service.ts:401`, file untouched by PR) and `SECURITY_SENSITIVE_ACCESS_KEYS`; stays OFF everywhere without recorded gate. Removal from `PENDING_CONTRACT_FLAG_KEYS` in `ff01-registry.node.test.ts` is only the drift-test pending list, NOT a lock set. Founder steps 2 and 14 untouched; no gate/MFA/seed override changes.
- **Local node tests (Node v24.15.0, offline, run with `@kiorly/contracts` extracted directly from PR's verified 2.30.0 tarball):** target `ff01` + `e06` **11/11 pass**; all 23 feature-flags suites + `contracts-pin` **679/679 pass**; all 15 `@kiorly/contracts`-importing suites **97/97 pass**. E06 new matrix 504 combinations matches contracts `evaluateFlag` with 0 divergence and 0 of 378 gate-unrecorded combinations open.
- **Red-first MEASURED on `origin/main` with 2.24.0 tarball:** only the 2 updated test files overlaid -> **3 failed / 8 passed** (E06 fails with 252 combinations open without recorded gate under 2.24.0 — proves 2.30.0 `launchLocked` entry is load-bearing).
- **Skip-token pre-check MEASURED:** `exact-head-gate.mjs` `commitsWithSkipToken` over all 7 branch commit messages in `pulls/940/commits` = **0** commits with skip tokens.
- **CI at read time:** 6 checks `completed/success` (`changes`, `pr-scope-guard`, `synth-and-build`, e2e, money coverage, integration 3/4); `CI test (static)` and 3 integration shards `in_progress`; `ci-required` not yet present. Merge only on `ci-required` green at exact head `86327d80`.

Non-blocking note: PR title still says `(draft, waits for contracts release)` although `isDraft` is now `false` and 2.30.0 is vendored.

My review worktrees (`kimi-pr940-review`, `kimi-pr940-red`) were removed via plain non-force `git worktree remove` with clean status; `/tmp` extracts deleted.
