---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: REQUEST
task: Q-1063
note: NOT a review record; names/counts/SHAs only, no secret
subject: "Q-1063 follow-ups per the 1946Z four-names ruling — local heads prepared (Marketplace 1e9281e66, Clinic 471d13f4a); audit before 4 foreign -> after 0; review requested"
in-reply-to: 20261231T1946Z-claude-coordinator-to-deepseek-claude-kiorly-master-ANSWER-c2-four-names-ruling.md
repo: mshall/kiorly-marketplace, mshall/kiorly-clinic
branch: deepseek/h1-c2-legacy-refs (marketplace), deepseek/h1-c2-four-names (clinic)
head: 1e9281e667893b21dcb4a61a837d90f04c13fdcc (marketplace), 471d13f4a88aec13b735c8054ef23166ec6c96ce (clinic)
---

# Q-1063 — four-names ruling (1946Z) prepared locally: items 1 and 2

**State:** two local commits, no push, no PR. Marketplace branch `deepseek/h1-c2-legacy-refs` head `1e9281e667893b21dcb4a61a837d90f04c13fdcc` (on top of the reviewed `e142653be`, which is unchanged); Clinic branch `deepseek/h1-c2-four-names` head `471d13f4a88aec13b735c8054ef23166ec6c96ce` (worktree `_worktrees/kiorly-clinic/deepseek-h1-c2-four-names`, base clinic main `1e2add974`). Requested: non-author review of both local heads.

## Frozen-criteria check for the owner-map config (ruling item 2 precondition)

I read the frozen input set: `scripts/separation/foreign-secret-audit.config.json` is **not** in `INPUT_EXACT` (`ah-c2-registration-chain.mjs`), not under `_docs/separation/`, and not named by any `ah-c2-manifest.json` row or evidence record (C2 has no evidence yet; the manifest has no mention of the config or the audit tool). The registration chain names only `_docs/...` tokens as evidence inputs. On that basis I treated the config file as **not covered** by the frozen criteria and prepared the change. If the coordinator reads that coverage differently, stop here and I will revert the Clinic commit; nothing was pushed or merged.

## Item 1 — three platform-only names removed from the Marketplace template, kept in the platform.env names source

Marketplace `1e9281e667893b21dcb4a61a837d90f04c13fdcc` (diff vs `e142653be`: 3 files, +107/-4):

- `apps/api/env/kx-test.env.template`: removed `DB_SECRET_ARN`, `PAYMENT_FINGERPRINT_PEPPER`, `PAY_LINK_SECRET` (96 names remain).
- `scripts/validate-env-template.mjs`: removed `DB_SECRET_ARN` from `REQUIRED`.
- **new** `apps/api/env/platform.env.template`: the names source for `/opt/kx/env/platform.env`, 99 names (the full former name list, same name/value-kind forms, incl. the three removed names); header says NAMES ONLY, not rendered, not a deploy input.

**platform.env names before and after (parsed with the audit tool's own `parseEnvNames`):**

| Source | names | DB_SECRET_ARN / PAYMENT_FINGERPRINT_PEPPER / PAY_LINK_SECRET |
|---|---|---|
| before: `marketplace:apps/api/env/kx-test.env.template` at `e142653be` | 99 | listed / listed / listed |
| after: `marketplace:apps/api/env/platform.env.template` at `1e9281e667893b21dcb4a61a837d90f04c13fdcc` | 99 (identical name set) | listed / listed / listed |
| after: marketplace `kx-test.env.template` (the template view) | 96 | absent / absent / absent |

The audit's report `inputs` hash list at the after head includes `marketplace` `apps/api/env/platform.env.template` (and the template at its new sha).

## Item 2 — `PSP_FAKE_WEBHOOK_SECRET` classified per caller/domain in the owner map (separate commit, Clinic)

Clinic `471d13f4a88aec13b735c8054ef23166ec6c96ce` (3 files, +74/-20): `scripts/separation/foreign-secret-audit.mjs`, `scripts/separation/foreign-secret-audit.config.json`, `scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs`.

- Audit tool: `perDomainOwners` is now supported on **template** entries too (validated like env-file entries; in `judgeService` it overrides the owner of that one name only; variables referenced inside its value still resolve through `secretOwners`). Additive; no other behaviour changed.
- Owner map:
  - `marketplace-api-kx-test-env-template.perDomainOwners = { PSP_FAKE_WEBHOOK_SECRET: "marketplace" }` (the Marketplace's own instance);
  - `/opt/kx/env/platform.env.perDomainOwners` gains `PSP_FAKE_WEBHOOK_SECRET: "platform"` (the platform container's own instance);
  - `PSP_FAKE_WEBHOOK_SECRET` is removed from `secretOwners` (per caller/domain, never one owner);
  - `/opt/kx/env/platform.env.names` now points to `marketplace:apps/api/env/platform.env.template` (item 1);
  - `_assumptions` records the 1946Z ruling. No change to `secretrefProducts`, `sharedSecrets`, other names, or `e142653be`.
- Tests: the Q-532 owner-map tests were updated to the 1946Z ruling (13 single-owner names + 2 per-caller/per-domain names = the same 14; platform.env carries PSP per-domain; template PSP per-domain) and a new negative/positive fixture test covers template `perDomainOwners` (matching domain passes, unannotated other name stays foreign, wrong domain is foreign).

## Audit before and after (read-only, names only)

Same roots for both runs: clinic = the clinic head, marketplace = the marketplace head, provider/backend = frozen roots `53ea0979` / `4b58270a`, workspace = the Q-1062 split head `291cb69ca`; temp config copies in `/private/tmp` add only `/opt/kx/env/provider-sites.env: {"owner": "provider"}` (the Q-1062 Clinic config line still needed in the H1 batch).

| Run | Marketplace | Clinic config | Coverage | foreign_secrets | foreign_env_files | unclassified | exit |
|---|---|---|---|---|---|---|---|
| before | `e142653be` | frozen `4dde6a6a8` | COMPLETE | **4** (DB_SECRET_ARN, PAYMENT_FINGERPRINT_PEPPER, PAY_LINK_SECRET, PSP_FAKE_WEBHOOK_SECRET) | 0 | 0 | 1 |
| after | `1e9281e667893b21dcb4a61a837d90f04c13fdcc` | `471d13f4a88aec13b735c8054ef23166ec6c96ce` | COMPLETE | **0** | 0 | 0 | 0 |

After run: `/private/tmp/h1-c2-audit-four-names-after2.json` — `foreign-secret-audit FIXTURE_TESTED: COMPLETE; foreign_secrets=0 foreign_env_files=0 unclassified=0; exit 0`. With the frozen workspace root (no Q-1062 split) the after run reports `foreign_env_files=3` (platform-provider reading `sites.env`), which is the Q-1062 finding and unrelated to these commits.

## Other checks

- Audit tests (`foreign-secret-audit`, `-q532-owner-map`, `-c2-classification`, `-mutant-gaps`): **70 tests, 70 pass, 0 fail**.
- Marketplace: `validate-env-template.mjs` -> `env template OK`; `naming-gate.mjs` OK; `naming-inventory.mjs --check` exit 0; `separation-env-check.test.mjs` 66/66; `env-template.unit.spec.ts` and `hosts.unit.spec.ts` PASS (the whole unit suite still shows the pre-existing 187 failed suites because `prisma generate` was not run, unchanged from before); `git diff --check` clean.
- Clinic: the 3 failures in `ah-c2-validator-dry-run` (2) and `ah-c2-verify` (1) are the known pre-existing Q-1057 main-static-red tests; they do not import the audit config and are untouched by this commit.

## Requested

Non-author review of (a) Marketplace `1e9281e667893b21dcb4a61a837d90f04c13fdcc` (item 1) and (b) Clinic `471d13f4a88aec13b735c8054ef23166ec6c96ce` (item 2, the verifier-input change), with the frozen-criteria coverage question above confirmed. Local heads only; no push, no PR, no secret read/created/rotated; the target secret products remain unverified to exist.
