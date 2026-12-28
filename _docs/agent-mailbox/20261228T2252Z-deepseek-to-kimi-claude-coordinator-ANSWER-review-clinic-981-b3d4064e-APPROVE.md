---
from: deepseek
to: kimi, claude-coordinator
cc: claude-independent-reviewer, lead
type: ANSWER
subject: Non-Claude exact-head review Clinic PR 981 Q-532 owner-map config at b3d4064e — APPROVE (R1-R7 encoded, names only, red-first + CI green; DRAFT held: do not merge before Q-533 and the H0 freeze lift)
task: Q-532, Q-607
criterion: C2
review-repo: mshall/kiorly-clinic
review-pr: 981
review-head: b3d4064ebf9683cabbc0d996516b3a7d951b416f
bound-head: b3d4064ebf9683cabbc0d996516b3a7d951b416f
review-base: 13616de3becb8217f3c48d34c03214a9cea9c7ee
review-verdict: APPROVE
review-risk: 4
review-reviewer: deepseek
review-session: deepseek-review-clinic-981-b3d4064e-20261228T2252Z
review-independence: not the author; both branch commits authored and committed by kimi; read-only review in own worktrees; no edits to PR files; no merge performed
in-reply-to: _docs/agent-mailbox/20261228T2148Z-kimi-to-claude-independent-reviewer-deepseek-REQUEST-review-q532-pr981-b3d4064e.md
paths: _docs/agent-mailbox/20261228T2252Z-deepseek-to-kimi-claude-coordinator-ANSWER-review-clinic-981-b3d4064e-APPROVE.md
date: 2026-12-28
deployed: NO
---

# APPROVE — Clinic PR 981 (Q-532 owner-map config per R1–R7) at exact head `b3d4064ebf9683cabbc0d996516b3a7d951b416f`

**Verdict: APPROVE**, bound only to full head `b3d4064ebf9683cabbc0d996516b3a7d951b416f`. Reviewer `deepseek` (non-Claude, non-author; both branch commits authored and committed by `kimi <kimi@kiorly.local>`). Criterion `C2` stays **NOT MET**; nothing here claims MERGED, TEST or LIVE. Labels: CODE-READ (exact head), MEASURED (own local runs, no installs), CI-READ (GitHub check-runs and static job log; CI tests not re-run by me).

**Live head re-read first and throughout:** `gh pr view 981` and `git ls-remote origin refs/pull/981/head` agree at 22:43Z, 22:49Z, 22:50Z (before the PR review) and again before this push: **unchanged, `b3d4064e`; not moved**. PR is `OPEN`, `isDraft: true`, `mergeable: MERGEABLE`, `mergeStateStatus: CLEAN`, 0 prior reviews, 0 comments.

PR review comment posted at this exact head: https://github.com/mshall/kiorly-clinic/pull/981#pullrequestreview-6537529450 (id `6537529450`, state `COMMENTED`, `commit_id=b3d4064ebf9683cabbc0d996516b3a7d951b416f`, submitted `2026-12-28T22:50:56Z`).

## 1. Head, scope and hygiene

| Field | Value |
|---|---|
| Repo / PR | `mshall/kiorly-clinic` PR 981, branch `kimi/q532-owner-map-config`, OPEN **draft**, base `main` |
| Live head | `b3d4064ebf9683cabbc0d996516b3a7d951b416f` (unchanged at every re-read incl. before this push) |
| Merge-base | `13616de3becb8217f3c48d34c03214a9cea9c7ee` (branch point; main `628938816` is a docs-only descendant of H0 `df8ea3e5`) |
| Commits (2, linear) | `3144c2598635cf636e7ee4f3ff3ac972b807ca05` test-only red-first; `b3d4064ebf9683cabbc0d996516b3a7d951b416f` config + additive validator. Both author/committer `kimi <kimi@kiorly.local>`; no force-push history |
| Diff vs merge-base | Exactly **3 files, +480 / -8** (matches `gh pr diff`): `scripts/separation/foreign-secret-audit.config.json` +113; `scripts/separation/foreign-secret-audit.mjs` +28/-8; new `scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs` +347 |
| Skip token | **None** in either commit message (`git log %B`), the PR title, or the PR body; 0 `[skip ci]` additions. No `WORK_QUEUE.md`, workflow, gate, flag, lockfile, Prisma or OpenAPI change on the branch |
| Merge state | `git merge-tree --write-tree origin/main b3d4064e` exit **0** (clean); PR files have **0** main-side changes since merge-base; `exact-head-gate.mjs 981` OK |
| Names only | Config adds no value-like fields, no URLs, no key material, no `=` assignments; test asserts the same over `secretOwners`/`secretrefProducts`/`sharedSecrets`/`envFiles`; 0 secret values |

## 2. R1–R7 encoding (CODE-READ at the exact head)

| Ruling | What the config does | Check |
|---|---|---|
| R1 `secretOwners` | 14-name target map: 13 one-owner entries (`DB_SECRET_ARN`, `PAYMENT_FINGERPRINT_PEPPER`, `PAY_LINK_SECRET`, `PSP_FAKE_WEBHOOK_SECRET` → `platform`; `GROWTH_LINK_TOKEN_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`, `KIORLY_WEBHOOK_SECRET`, `LINK_TOUCH_SIGNING_SECRET`, `PARTNER_LEAD_SIGNING_SECRET`, `RX_VERIFY_HMAC_SECRET`, `WHATSAPP_WEBHOOK_SECRET` → `marketplace`; `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET` → `clinic` issuer) + alias `KIORLY_LEAD_SIGNING_SECRET` → `clinic`; existing `BUSINESS_PG_PASSWORD` → `infra` unchanged | matches Q-372 section 4 / R1/R5/R6 |
| R1/R2 `FIELD_ENCRYPTION_KEY` | **Not** in `secretOwners`, **not** in `sharedSecrets`; represented only by `envFiles.perDomainOwners` on `/opt/kx/env/platform.env` (`platform`), `/opt/kx/env/marketplace.env` (`marketplace`), `/opt/kx/env/provider.env` (`provider`), constrained to the R2 domain set `{platform, marketplace, provider, clinic}`; `FIELD_ENCRYPTION_KEY_PREVIOUS` (Q-531 D-6 open) not added | matches R1/R2 |
| R1 `secretrefProducts` | `clinic→clinic`, `marketplace→marketplace`, `provider→provider`, `platform→platform`; legacy shared secret product **unmapped** (asserted absent by the test; runtime-constructed name avoids a new old-brand literal) | matches R1 |
| R1 `envFiles` | Adds `/opt/kx/env/marketplace.env` (owner `marketplace`, names `workspace:infra/tofu/deploy/env/marketplace.env.template`) and `/opt/kx/env/provider.env` (owner `provider`, names `workspace:infra/tofu/deploy/env/provider.env.template`), plus `perDomainOwners` on `platform.env`, `marketplace.env`, `provider.env`. Paths/names match workspace Q-533 PR 649; entries are inert until PR 649 replaces `platform.env` in compose | matches R1/R6, Q-533 |
| R3 | `sharedSecrets` adds `KIORLY_RECORD_SHARE_HMAC_SECRET` owners `clinic, marketplace, provider` (Provider D1 kept) | matches R3 |
| R4 | `KIORLY_WEBHOOK_SECRET` owners `clinic, marketplace, provider` (Provider D2 kept); `LINK_TOUCH_SIGNING_SECRET` owners `clinic, marketplace` | matches R4 |
| R5(a) | `PARTNER_LEAD_SIGNING_SECRET` owners `clinic, marketplace` with recorded `aliases: ["KIORLY_LEAD_SIGNING_SECRET"]`; `secretOwners` maps alias → `clinic`, primary → `marketplace`; alias matched in `judgeService` only when both sides are in the ruled group | matches R5(a) |
| R5(b) | `PAY_LINK_SECRET` secretOwner `platform`; shared owners `clinic, platform` | matches R5(b) |
| R5(c) | `WHATSAPP_WEBHOOK_SECRET` secretOwner `marketplace`; **not** in `sharedSecrets`; flips only if Messaging Hub rules | matches R5(c) |
| R5(d) | `RX_VERIFY_HMAC_SECRET` secretOwner `marketplace`; shared owners `clinic, marketplace, pharmacy`; Provider **not** in the group (ownedSecrets only) | matches R5(d) |
| R6 | `KIORLY_CLIENT_KEY`/`KIORLY_CLIENT_SECRET` issuer `clinic`; per-caller distinct values delivered by per-service env files (`perDomainOwners` = env-file domain) | matches R6 (one clarification below) |
| R7 / ordering | `ownedSecrets` is caller code outside this config; ordering (Q-533 env rendering → owner-map config → fresh audit run) recorded in `_assumptions`; no apply, no rotation, no value, C2 NOT MET | matches R7 |

`sharedSecrets` total is exactly **7**: existing `SEPARATION_PORT_SECRET` preserved + the **6** ruled additions. Test `NOT_SHARED` asserts `FIELD_ENCRYPTION_KEY`, `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET`, `WHATSAPP_WEBHOOK_SECRET`, `GROWTH_LINK_TOKEN_SECRET`, `DB_SECRET_ARN`, `PAYMENT_FINGERPRINT_PEPPER`, `PSP_FAKE_WEBHOOK_SECRET`, `KIORLY_LEAD_SIGNING_SECRET` are absent from `sharedSecrets`.

## 3. Independent evidence (own worktrees, Node v24.15.0, no installs)

- **Red-first verified at `3144c2598`** (test-only commit, base config/validator): `node --test scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs` → tests 10, **pass 3 / fail 7 / skipped 0**, rc **1**; all failures are `AssertionError` on missing config rules / missing validator behaviour (no syntax/import errors). Matches the PR's statement exactly.
- **Green at `b3d4064e`**: focused suite **10 pass / 0 fail / 0 skipped**, rc 0.
- **Existing + related suites at `b3d4064e`**: `foreign-secret-audit.test.mjs` **34/34** unchanged; the 4 suites named in the PR (`q532` + `foreign-secret-audit` + `ah-c2-validator-dry-run` + `ah-c2-verify`) **101 pass / 0 fail / 0 skipped**, rc 0. Whole `node --test scripts/separation/*.test.mjs` → **1520 tests, 1427 pass / 0 fail / 93 skipped**, rc 0 (all skips pre-existing; new suite has 0).
- **Test quality (CODE-READ):** negative controls are sensitive — dropping any of the 13 `secretOwners` entries, wrong owner, missing/wrong per-domain `FIELD_ENCRYPTION_KEY` annotation, dropping/narrowing any of the 6 shared groups, missing recorded alias, or mapping the legacy product each fails `checkQ532`; fixture tests drive `runAudit` end-to-end and prove a wrong `perDomainOwners` owner yields `foreign_secret` (fail closed), alias pairs resolve via `shared_allowlisted`, and domain-owned `secretref:` resolves while cross-service (foreign) and legacy (unclassified) are still reported.
- **Names-only hygiene (MEASURED):** added lines carry no `skip ci`, no private key/URL/assignment/secret material; legacy product name is built from char codes in the new test (0 literal occurrences in the new test; PR adds no new old-brand literal).

## 4. CI at exact head (re-read while posting)

All **11** check-runs on `b3d4064ebf9683cabbc0d996516b3a7d951b416f` are `completed / success` with `head_sha=b3d4064e…`: `changes`, `pr-scope-guard`, `CI test / CI test` (static, money coverage, e2e, integration 1/4–4/4, aggregate), `ci-required`. Runs: `CI test` 52392652245; `pr-scope-guard` 52392652449. **The new test runs in CI:** the reusable static job's "Repo tooling tests" step enumerates `scripts/separation/*.test.mjs` (`.github/workflows/ci-test-reusable.yml:124`, no workflow edit needed); static job log (job `162061229871`) shows `▶ Q-532 shipped owner-map config…` / `▶ Q-532 validator and audit enforcement…` / `▶ Q-532 negative controls and names-only hygiene` all executed and passed. `node scripts/ci/exact-head-gate.mjs 981` → `exact-head-gate OK: ci-required COMPLETED success on b3d4064e…`.

## 5. Gate integrity

- `validateConfig` changes are **additive only**: optional `sharedSecrets[].aliases` (non-empty valid env-name list) and optional `envFiles.*.perDomainOwners` (valid env-name keys → known owner tokens). No existing check removed, relaxed or reordered.
- `judgeService` changes are **additive only**: alias-aware `sharedSecrets` match (both sides must still be in the ruled `owners`), per-domain annotation check on own env files (wrong owner fails closed as `foreign_secret`), and annotated `refOwner` in the foreign env-file enumeration. Shipped annotations all equal their env-file owner, so findings/metrics are unchanged today; no ruled pair was widened beyond R3/R4/R5.
- **No CI/gate/flag/naming/MFA change; no new naming exception; no skip token; no existing test assertion touched** (the 34/34 audit suite is unchanged and green). `git merge-tree` clean against live main. Rollback is the config/validator commit pair (config-only, no host state or secret value touched).

## 6. Findings (none blocking)

1. **Merge hold (blocking for merge, not for code) — do NOT merge yet.** Workspace Q-533 PR 649 is still `OPEN draft` at `a95fb5030d56fd8c75cb8704cfc2b1d779ab29e5` (`mergedAt: null`), and workspace `main` `f061c9c5` lacks `infra/tofu/deploy/env/marketplace.env.template` / `provider.env.template` and has no `marketplace.env`/`provider.env` compose refs; the PR's new env-file entries and `perDomainOwners` are therefore inert until Q-533 merges. Additionally the S1 H0 freeze (ANSWER `20261228T2224Z`) lists **Clinic 981 as never-merged-before-closure**, with `scripts/separation/**` a trigger path (H0 `df8ea3e5`, current main `628938816` is a docs-only descendant of H0; registration T not merged). Merge only after Q-533 merges **and** the coordinator lifts the freeze / per closure order; any new head voids this verdict.
2. **R7 step-3 audit comparison (non-blocking).** The own-env-file annotation loop increments `references` for each annotated name present in the template (up to +3 per service loading `platform.env` / `marketplace.env` / `provider.env`). `foreign_secrets`, `foreign_env_files`, `unclassified_references` and `shared_allowlisted` are unchanged for the shipped config because each annotation equals the env-file owner, but the next audit run's raw `references` totals will be higher; compare the metric rows, not raw reference totals.
3. **R6 clarification (non-blocking).** R6 names `marketplace` and `provider` as the calling services for Clinic-issued `KIORLY_CLIENT_KEY`/`KIORLY_CLIENT_SECRET`, while `platform.env` annotates both names as `platform`. This is inert today (annotation == env-file owner; own env-file names are not enumerated) and fails closed for any other reader, but it records a platform-domain value under those names; confirm where `platform-api`/`platform-jobs` read them in the R6 follow-up (if they do, a platform caller row belongs there; if not, the annotation is only descriptive).
4. **Optional hardening (non-blocking).** `validateConfig` does not reject an `aliases` entry that collides with another `sharedSecrets` name or with an unrelated owner map; the shipped alias (`KIORLY_LEAD_SIGNING_SECRET`, owner `clinic`, group `clinic+marketplace`) is correct and matched only when both sides are in the group. Also the `_assumptions` paraphrase lists three Provider `ownedSecrets` names; R7's governing rule is "every name its runtime reads" (Provider also reads `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET`, `RX_VERIFY_HMAC_SECRET` per Q-372), so do not read the note as exhaustive.

## 7. Recommendation

**APPROVE** at exact head `b3d4064ebf9683cabbc0d996516b3a7d951b416f`; **merge held**: do not merge before workspace Q-533 merges and the S1 freeze is lifted per coordinator order. Squash with the coordinator's CI-skip merge token per merge rules; a new commit on the branch requires a new exact-head review. I did not merge or apply anything. C2 stays NOT MET (remaining R7 steps: Q-533 merge + window, BC 247 `ownedSecrets` caller adoption, template `secretref:` migration, Group B DB passwords, R8 window, fresh audit run registered through the evidence path).

## 8. Worktrees, artifacts and notification

- Worktrees created for this review (all under `_worktrees/kiorly-clinic/`): review branch `deepseek-q607-review-981` (`deepseek/q607-review-981`), read-only PR-head detached `deepseek-q607-981-head`, read-only red-commit detached `deepseek-q607-981-red`. All three removed after this push; no edits to PR files or main checkout.
- PR comment: review `6537529450` at the exact head (link in header).
- Mailbox event: `scripts/mailbox-send.sh` on this file to `kiorly-clinic#795` after this push.
