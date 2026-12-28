# Security-scan triage — 2026-12-28 (Q-464, read-only)

Status: **READ-ONLY TRIAGE COMPLETE** — no alert dismissed, no rule / allowlist / baseline / threshold changed, no history rewrite, no visibility change, no secret value reproduced. Owner: deepseek (Q-464). Doc only; no code or configuration change.

Evidence labels: **MEASURED** (read from the run artifacts / GitHub API readback / local deterministic probe), **CODE-READ** (file at the stated commit), **INFERRED**, **UNVERIFIED**, **BLOCKED** (unchanged state).

Artifacts were read from the two scheduled runs named in the ORDER and its 28 Dec gitleaks amendment. The gitleaks SARIF was produced by `--redact`; every `region.snippet.text` is the literal `REDACTED` and messages carry only rule / path / line / commit. Source context was inspected at each finding's commit with values masked in the analysis tooling; this document lists only rule id, path, line, commit short sha and class, and package / GHSA ids for npm.

## 0. At a glance (VERDICT)

| Repo / run | semgrep (OSS rules) | npm audit | gitleaks (full history) | Real secret needing rotation |
|---|---|---|---|---:|
| Marketplace `52289891782` @ `9b1cafb5` | 7 findings: **1 REAL, 6 FALSE POSITIVE**, 0 UNKNOWN | 21 advisories: **18 moderate, 3 high, 0 critical** (all 3 high are real advisories) | 75 findings: **0 REAL, 0 UNKNOWN**, 75 FALSE POSITIVE (73 inventory/test-fixture + 2 published-dev-default, guarded) | **0** |
| Clinic `52289150356` @ `3c4b1377` | 8 findings: **0 REAL, 8 FALSE POSITIVE**, 0 UNKNOWN | 3 advisories: **1 low, 0 moderate, 2 high, 0 critical** (both high are real advisories) | 134 findings: **0 REAL, 0 UNKNOWN**, 134 FALSE POSITIVE (98 inventory/registry, 24 test fixture, 11 doc quote, 1 infra synthetic) | **0** |

- **gitleaks full history: Marketplace 75 of 75 classified, Clinic 134 of 134 classified, 0 values printed, 0 REAL, 0 UNKNOWN.** The 14 first-pass UNKNOWNs are resolved: 2 Marketplace hits are the same published development default for `FIELD_ENCRYPTION_KEY` (not a live credential; guarded at production boot, 2 residual hardening gaps recorded in §2.4, no rotation); 12 Clinic hits are 11 review/design document quotes and 1 synthetic staging-rehearsal SQL line.
- **The one real code finding is Marketplace semgrep `gcm-no-tag-length` at `apps/api/src/passport-v2-g7/connectivity-core.ts:102`** (`openDraft`). It is a true positive: on Node v24.15.0 a GCM decipher created without `authTagLength` accepts 4/8/12-byte tags (MEASURED, synthetic probe), and `env.tag` is an arbitrary base64 string. Fix: pass `{ authTagLength: 16 }` (and optionally check decoded length 16); red-first test. Current reachability is low: `openDraft` is referenced only by its unit spec in this repo (CODE-READ `git grep` at `9b1cafb5`).
- **`security-scan` is NOT required by GitHub branch protection or rulesets in either repo** (both `required_status_checks` return HTTP 404 "Branch not protected"; `rulesets` and `rules/branches/main` return `[]`), and **is NOT a member of the `ci-required` aggregate `needs:` in either repo**. Marketplace `ci-required` job `161731098409` SUCCESS on `9b1cafb5` (ci run `52288010906`) while `security-scan` run `52289891782` at the same head FAILED (§4).
- **Verdict: `security-scan` red blocks nothing in C4, C5 or C8** (it also contributes 0 to C14's `required_checks_failing`, the only criterion that mentions required checks). C4/C5/C8 remain BLOCKED/NOT_RUN for their own documented reasons (candidate heads unfixed, TEST windows not run, reconciliation not run) — none of those reasons is `security-scan`.
- **Q-465 caveat (coordinator/founder decision needed):** fixing the one real semgrep finding and reaching high advisories = 0 will **not** make the scheduled workflow green by itself. Both scanners exit non-zero on any finding, so 6 Marketplace + 8 Clinic semgrep false positives and 209 gitleaks false positives still fail the jobs; gitleaks full-history hits in old commits can never be removed by a content fix (history rewrite forbidden). Q-465 forbids suppression / allowlist / threshold / baseline changes. A coordinator/founder ruling is required on false-positive handling (e.g. owner-reviewed baseline/fingerprint entries, docs/test cleanup, or declaring the workflow advisory) — Q-464 makes no such change. The npm audit job (level high) passes once the 3 high / 2 high reach 0; moderate/low do not fail it.

## 1. Runs and artifacts read (MEASURED)

| Repo | Workflow run | Event / head | Jobs (id: conclusion) | Artifacts read (id, bytes) |
|---|---|---|---|---|
| Marketplace | `52289891782`, run #5, `security-scan.yml` | schedule 2026-12-28T11:56:50Z, `main` @ `9b1cafb5767eb8974754856ba3e277c292e5925d` (`9b1cafb5`) | `semgrep (OSS rules)` `161710573079`: **failure**; `npm audit (high and above)` `161710573450`: **failure**; `gitleaks (full history)` `161710573502`: **failure** | `semgrep-sarif` `18047132562` (20,950 B); `npm-audit-sarif` `18048310961` (2,886 B); `gitleaks-sarif` `18048356776` (14,820 B) |
| Clinic | `52289150356`, run #4, `security-scan.yml` → reusable `kiorly-security-scan.yml@5824d6a87fd33249206c56d243728954add7db90` | schedule 2026-12-28T11:52:00Z, `main` @ `3c4b1377c99b9d680776629f56cd4ff7d4733f29` (`3c4b1377`) | `scan / semgrep (OSS rules)` `161708092352`: **failure**; `scan / gitleaks (full history)` `161708092482`: **failure**; `scan / npm audit (high and above)` `161708092576`: **failure** | `semgrep-sarif` `18048111355` (21,989 B); `gitleaks-sarif` `18047132131` (17,966 B); `npm-audit-sarif` `18045679323` (1,557 B; bundle also carries `npm-audit.json`) |

History confirming the workflow has been red (MEASURED, Actions API):

| Repo | Earlier security-scan runs (run id, event, date UTC, head short, conclusion) |
|---|---|
| Marketplace (5 runs, all failure) | `52289891782` schedule 2026-12-28 `9b1cafb5` failure · `50784997884` schedule 2026-12-21 `9417b708` failure · `49375958362` schedule 2026-12-14 `e4c48add` failure · `47835389393` schedule 2026-12-07 `6fe67dfd` failure · `47583674343` dispatch 2026-12-05 `dfdd09ec` failure |
| Clinic (4 runs, all failure) | `52289150356` schedule 2026-12-28 `3c4b1377` failure · `50784508109` schedule 2026-12-21 `35c6de95` failure · `49375216127` schedule 2026-12-14 `267afff4` failure · `47834860869` schedule 2026-12-07 `b936e9cd` failure |

Both workflows trigger only on `schedule` and `workflow_dispatch` (CODE-READ `.github/workflows/security-scan.yml` at both heads). They never report on pull requests and are not called by `ci.yml` / `ci-test.yml`.

## 2. Marketplace — run 52289891782 @ 9b1cafb5

### 2.1 Semgrep OSS — 7 of 7 classified (MEASURED artifact + CODE-READ source)

| # | Rule id | Path:line | Class | Reason |
|---:|---|---|---|---|
| 1 | `generic.secrets.security.detected-aws-access-key-id-value.detected-aws-access-key-id-value` | `apps/api/src/channel-config/channel-config.unit.spec.ts:34` | FALSE POSITIVE | Unit-test vector list for the secret-shape detector / redaction assertions: dummy AWS-shaped key id and other test samples, not a credential. |
| 2 | `problem-based-packs.insecure-transport.js-node.bypass-tls-verification.bypass-tls-verification` | `apps/api/src/channel-config/provider-contract.messaging.unit.spec.ts:211` | FALSE POSITIVE | Test-only local SMTP mock: `rejectUnauthorized: false` is set inside the test's injected `send` against `selfSignedLocalhost()` (SMTP_HOST `127.0.0.1`); not production transport code. |
| 3 | `generic.secrets.security.detected-google-oauth-access-token.detected-google-oauth-access-token` | `apps/api/src/common/providers/vendors/vendors.unit.spec.ts:167` | FALSE POSITIVE | Mocked token-exchange response in a unit test (`fake({ json: { access_token: ... } })`); dummy short token fixture, no real OAuth token. |
| 4 | `generic.secrets.security.detected-google-oauth-access-token.detected-google-oauth-access-token` | `apps/api/src/common/providers/vendors/vendors.unit.spec.ts:177` | FALSE POSITIVE | Expected `Authorization` header value in the same unit test, derived from the mocked token exchange; test-only. |
| 5 | `javascript.express.security.cors-misconfiguration.cors-misconfiguration` | `apps/api/src/leads/leads-cors.ts:19` | FALSE POSITIVE | Origin is reflected only after the allowlist check at line 18 (`leadsPublicOrigins(env).includes(origin)` — env registry origins plus the platform allowlist). No credentials are allowed; the public leads endpoint takes none. Operator-configured values, not unvalidated user input. |
| 6 | `javascript.node-crypto.security.gcm-no-tag-length.gcm-no-tag-length` | `apps/api/src/passport-v2-g7/connectivity-core.ts:102` | **REAL** (true positive; low current reachability) | `openDraft` calls `createDecipheriv('aes-256-gcm', key, iv)` with no `authTagLength` and `setAuthTag(Buffer.from(env.tag, 'base64'))` where `env.tag` is attacker-controlled text. Node v24.15.0 MEASURED: without the option it accepts 4/8/12-byte tags (DEP0182 warning); with `{ authTagLength: 16 }` a 4/8/12/15-byte tag is rejected with `ERR_CRYPTO_INVALID_AUTH_TAG`. `sealDraft` produces a 16-byte tag. **Fix: pass `{ authTagLength: 16 }` (optionally validate decoded tag length === 16) and add a red-first test with a truncated tag.** |
| 7 | `typescript.react.security.react-insecure-request.react-insecure-request` | `tools/help/capture-screenshots.mjs:47` | FALSE POSITIVE | Help-screen capture tooling waits on the local Vite dev server at `http://127.0.0.1:5191` (loopback); tool-only, no production traffic. |

Marketplace semgrep totals: **7 findings — 1 REAL, 6 FALSE POSITIVE, 0 UNKNOWN**.

### 2.2 npm audit — 21 of 21 counted (MEASURED artifact `npm-audit.json` + `npm-audit.sarif`)

Metadata: `{"info":0,"low":0,"moderate":18,"high":3,"critical":0,"total":21}`; dependencies 1,209 (prod 436, dev 773, optional 96). Job name is `npm audit (high and above)`; `npm audit --audit-level=high` fails on high/critical.

**High advisories — 3 of 3 (all real advisories; fixed version per advisory database, OSV readback MEASURED):**

| Package (installed) | Severity / advisory | Vulnerable range | Fixed version | Pulled by / remediation path in this repo |
|---|---|---|---|---|
| `mysql2` 3.24.4 | **HIGH** `GHSA-f763-mv98-7rv9` (CVE-2026-139877, SQL injection under `NO_BACKSLASH_ESCAPES`; CVSS 3.1 AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N) | `<= 3.24.6` | **3.25.0** | `prisma@7.10.1` declares exact dependency `mysql2: 3.24.4`; `prisma` is pulled by devDependency `@prisma/prisma7: 7.10.1` in `apps/api/package.json`. npm audit: **no fix available**. Latest `@prisma/prisma7` is still 7.10.1 → prisma 7.10.1 → mysql2 3.24.4. Prisma **8.0.1** (latest) depends on `mysql2 3.26.1` (≥ 3.25.0). First stable fixed path: move the dev tooling to Prisma 8.0.1 / drop the `@prisma/prisma7` pin, regenerate the lockfile with the repo script (a Prisma major upgrade; owner to verify schema/adapter). The npm registry also lists `prisma@7.11.0-dev.19` with mysql2 3.25.0 — prerelease, not recommended. |
| `prisma` 7.10.1 | **HIGH** via `mysql2` (same `GHSA-f763-mv98-7rv9`) | `6.20.0-dev.1 – 7.11.0-dev.18` or `>= 8.1.0-dev.1` | **8.0.1** | npm audit flags `prisma` only through its vulnerable `mysql2` dependency and reports **no fix available** here because the `@prisma/prisma7` pin holds it at 7.10.1. Upgrade to `prisma@8.0.1` (depends `mysql2 3.26.1`) together with the row above. |
| `@prisma/prisma7` 7.10.1 | **HIGH** via `prisma` (its dependency range `*` is flagged) | `*` (via `prisma` 7.10.1) | **no fixed release of `@prisma/prisma7`** (latest 7.10.1); fixed by **Prisma 8.0.1** replacement | Dev-only CLI pin in `apps/api/package.json` (`"@prisma/prisma7": "7.10.1"`). Remove/replace the pin with the Prisma 8.0.1 package layout (major), regenerate `package-lock.json` with the repo script; verify API scripts still run. |

**Moderate advisories — 18 of 18 counted (all real advisories but test-toolchain only and transitive; no production runtime exposure found):**

All 18 are the jest test-toolchain chain (`apps/api` devDependency `jest ^30.5.2`, installed 30.5.2) plus transitive `glob` / `minimatch`:

- 16 packages flagged only as "vulnerable dependency" through their transitive `glob` / `minimatch`: `@jest/core`, `@jest/expect`, `@jest/globals`, `@jest/reporters`, `@jest/transform`, `babel-jest`, `babel-plugin-istanbul`, `jest`, `jest-circus`, `jest-cli`, `jest-config`, `jest-resolve-dependencies`, `jest-runner`, `jest-runtime`, `jest-snapshot`, `test-exclude`.
- `glob` (installed root `13.0.7`, nested `test-exclude/node_modules/glob` `10.5.0`): `GHSA-3g3m-2fjr-6pw4` (moderate, AbortSignal bypass; `>=9.0.0 <13.0.7`, fixed **13.0.7** in the 13 line / 14.0.2 in 14 line) and `GHSA-qxr8-q827-836c` (moderate, braceExpandMax; `>=13.0.5 <=14.0.5`, fixed **14.0.6**). Root 13.0.7 still hits the second; nested 10.5.0 hits the first.
- `minimatch` (nested `10.2.6` under `glob` and `test-exclude`; root `11.0.10` is fixed): `GHSA-g3hv-75wg-m249` (moderate, DoS; `>=7.0.0 <11.0.1`, fixed **11.0.1**) and `GHSA-c859-jr93-m5j4` (moderate, escape mismatch; `>=7.4.0 <=11.0.7`, fixed **11.0.8**).

> Fix direction (Q-465, not applied here): add/raise root `overrides` for `glob` to `>=14.0.6` and `minimatch` to `>=11.0.10` (mirrors Clinic's overrides), then regenerate `package-lock.json` with the repo script — never hand-edit the lockfile. npm audit's suggested "fix" for most of the 18 is `jest@30.4.2` (a **downgrade**, semver-major); the override route is additive and leaves jest 30.5.2 in place. Moderates are allowed to remain by Q-465's done criterion only when each remaining one is listed with its reason (reason: dev/test-only toolchain, no production path, transitive).

### 2.3 Semgrep + npm totals

| Scanner | Findings | REAL | FALSE POSITIVE | UNKNOWN |
|---|---:|---:|---:|---:|
| semgrep OSS | 7 | 1 | 6 | 0 |
| npm audit high+ | 3 high (of 21 total) | 3 advisories | 0 | 0 |

### 2.4 gitleaks (full history) — 75 of 75 classified (MEASURED artifact + CODE-READ context; 0 values printed)

Artifact facts: 75 results = 74 `generic-api-key` + 1 `stripe-access-token`; SARIF snippets all `REDACTED`. Class codes: **FP-INV** = FALSE POSITIVE, inventory/registry text; **FP-TEST** = FALSE POSITIVE, test fixture / unit-test vector; **FP-DEV** = FALSE POSITIVE as a live credential, published development default guarded at production boot (residual gap below).

Class totals: **FP-INV 22 · FP-TEST 51 · FP-DEV 2 · REAL 0 · UNKNOWN 0 = 75**.

| Class | Findings | What the flagged line is | Reason |
|---|---:|---|---|
| FP-INV | 22 | `Docs/recovery/naming-inventory.json` `"token": "<label>"` entries (lines 2585×2, 2875, 2967, 4742, 6819, 7149×2, 8248, 10709, 15910, 15930, 17438, 18821, 18841, 18852, 18872, 19138, 19158, 20641, 20672, 20958; commits `18f1f156`, `5ce9b6c4`, `66487577`, `dd73d7d8`, `f8d5368e`) | Recovery naming-inventory labels: 22 hits are 4 distinct descriptive token-name strings (lowercase words with `-`/`_`/`.` separators, 15–20 chars, e.g. a kebab-case name; inventory text, not credentials). |
| FP-TEST | 51 | 15 test / fixture files (unit, integration, two-service, mobile/web `__tests__`) | Synthetic test vectors and fixtures: dummy Stripe-live-shaped sample in redaction assertions, mock SMS-provider env with example URLs and dummy keys, unit-test keyring secrets, dummy bank IPN secret, `'x'.repeat(40)` placeholder, test idempotency keys, flag-key / SQL LIKE literals, mocked passport token response bodies, a log-line string in an assertion. All are test-only data; none is a live credential. |
| FP-DEV | 2 | `apps/api/.env.example:41` (commit `2444fe5a`) and `apps/api/src/common/security.ts:96` (commit `2444fe5a`) | The **published local-dev default for `FIELD_ENCRYPTION_KEY`** (`KIORLY_DEV_SECRET_DEFAULTS`), one constant written in two places. Not a live credential: `.env.example` says "NEVER reuse in production"; `assertProductionSecrets` refuses to boot when `NODE_ENV=production` and the value is missing/blank/equals the dev default/equals the retired value/matches placeholder patterns. `security.ts` later moved into the pinned `@kiorly/platform` package (commit `3e97f09f`, PR #457); at Marketplace `origin/main` read time (`b2eafeb4`, pin `@kiorly/platform` 0.61.0 = backend-components `1d9c2d53`) the guard is present in `src/common/security.ts` (lines 86–88, 168–170) and `apps/api/.env.example:41` still carries the dev default. **No rotation needed** on this evidence; residual gaps below are a hardening follow-up, not a leak. |

**Residual gaps for the FP-DEV default (private note: `/Users/shall/Documents/Peraonal/Work/_private-findings/security/marketplace-default-key-check-2026-12-28.md`, mode 600; no values here):**

1. **Guard is keyed to `NODE_ENV=production` only** and is skipped when `ALLOW_INSECURE_DEFAULT_SECRETS=true`. `KX_ENV` is used for the Rx-secret predicate but not for this key: a TEST/LIVE process with `NODE_ENV != production` would silently take the fallback in `@kiorly/platform` `config.ts` (`env('FIELD_ENCRYPTION_KEY', <default>)`). **CODE-READ** at backend-components `1d9c2d53`; the exact runtime path was not executed.
2. **Legacy staging stack override**: `infra/tofu/live/staging/frankfurt/kiorly-platform/terraform.tfvars` sets `NODE_ENV=production` together with `ALLOW_INSECURE_DEFAULT_SECRETS=true` and a comment that secrets are not wired yet. Whether that legacy stack is still applied, and whether it injects a real field key, is an **owner check (UNVERIFIED)** — not performed here (no AWS call). Dev/staging data only; if it held real non-synthetic data under the default, that becomes a founder/owner rotation + re-encrypt action.
3. kx-test is separate and guarded: `apps/api/env/kx-test.env.template` sets `NODE_ENV=production` and `FIELD_ENCRYPTION_KEY=secretref:...`; `scripts/validate-env-template.mjs` rejects non-production `NODE_ENV` and any `ALLOW_INSECURE_DEFAULT_SECRETS` (**CODE-READ**).
4. Recommendation (new follow-up row, P2, not Q-465's real-hit fix): make the guard fail closed on `KX_ENV` in test/staging/pilot/prod/unrecognised (reuse the Rx-secret predicate) and drop `ALLOW_INSECURE_DEFAULT_SECRETS` for `FIELD_ENCRYPTION_KEY`. No value change / rotation.

Per-finding list: **Appendix A (75 rows)**; per-path class table: **§A.0**.

## 3. Clinic — run 52289150356 @ 3c4b1377

### 3.1 Semgrep OSS — 8 of 8 classified (MEASURED artifact + CODE-READ source)

| # | Rule id | Path:line | Class | Reason |
|---:|---|---|---|---|
| 1 | `generic.secrets.security.detected-pgp-private-key-block.detected-pgp-private-key-block` | `_docs/agent-mailbox/20261227T1729Z-deepseek-to-claude-ANSWER-review-clinic-pr829-cp22-8c84e054.md:102` | FALSE POSITIVE | Review doc quoting the PGP armor header phrase as a pattern description; no key material. |
| 2 | `generic.secrets.security.detected-pgp-private-key-block.detected-pgp-private-key-block` | `_docs/agent-mailbox/20261227T1729Z-deepseek-to-claude-ANSWER-review-clinic-pr829-cp22-8c84e054.md:106` | FALSE POSITIVE | Same review doc enumerating synthetic scanner-test samples / spec wording; only the armor header string/pattern text, no key material. |
| 3 | `generic.secrets.security.detected-pgp-private-key-block.detected-pgp-private-key-block` | `_docs/agent-mailbox/20261227T1745Z-deepseek-to-claude-ANSWER-rereview-clinic-pr829-cp22-734fbe4a-APPROVE.md:66` | FALSE POSITIVE | Re-review doc listing synthetic rejected samples; armor header string only. |
| 4 | `generic.secrets.security.detected-bcrypt-hash.detected-bcrypt-hash` | `apps/api/src/auth/auth.service.ts:42` | FALSE POSITIVE | `DUMMY_PASSWORD_HASH`: comment says bcrypt cost-10 hash of a random string, only ever compared against, never matches. Used at line 202 on the unknown-email path to equalise login timing (pentest 2026-11). Not a usable credential. |
| 5 | `typescript.react.security.react-insecure-request.react-insecure-request` | `apps/api/src/billing-platform/ws5-kiorly-pay.joint.test.ts:119` | FALSE POSITIVE | Test posts to loopback `http://127.0.0.1:3069/` to assert an unsigned callback is refused (401); test-only, loopback only. |
| 6 | `javascript.node-crypto.security.gcm-no-tag-length.gcm-no-tag-length` | `apps/api/src/clinician-verification/field-crypto.node.test.ts:25` | FALSE POSITIVE | Test explicitly emulates legacy no-`authTagLength` decrypt to prove the wire format is unchanged; production `field-crypto.ts:49` uses `{ authTagLength: 16 }`. Test-only. |
| 7 | `javascript.node-crypto.security.gcm-no-tag-length.gcm-no-tag-length` | `apps/api/src/passport-consent/export.core.ts:58` | FALSE POSITIVE | `decryptBundle` layout fixes the auth tag to bytes 32–48 (exactly 16 bytes, `blob.length < 48` rejected first), so the tag cannot be truncated; the rule's missing-option case is structurally harmless. Optional clarity hardening: pass `{ authTagLength: 16 }`. |
| 8 | `generic.secrets.security.detected-pgp-private-key-block.detected-pgp-private-key-block` | `scripts/separation/ah-c2-evidence-record.test.mjs:65` | FALSE POSITIVE | Negative-test fixture; the PGP armor header string built into the test's `NEG` table, no key material. |

Clinic semgrep totals: **8 findings — 0 REAL, 8 FALSE POSITIVE, 0 UNKNOWN**.

### 3.2 npm audit — 3 of 3 counted (MEASURED artifact)

Metadata: `{"info":0,"low":1,"moderate":0,"high":2,"critical":0,"total":3}`; dependencies 1,291. `npm audit --audit-level=high` fails because of the 2 high advisories; the low appears in the SARIF only because the report generator serialises every vulnerability (level `note` in SARIF).

| Package (installed) | Severity / advisory | Vulnerable range | Fixed version | Pulled by / remediation path |
|---|---|---|---|---|
| `mysql2` 3.24.4 | **HIGH** `GHSA-f763-mv98-7rv9` (same as Marketplace) | `<= 3.24.6` | **3.25.0** | `prisma@7.10.1` exact dependency `mysql2 3.24.4`; `apps/api` devDependency `prisma: ^7.10.1`. npm audit fixAvailable: `prisma 8.0.1` (isSemVerMajor true); Prisma 8.0.1 depends on mysql2 3.26.1. |
| `prisma` 7.10.1 | **HIGH** via `mysql2` (`GHSA-f763-mv98-7rv9`) | `6.20.0-dev.1 – 7.11.0-dev.18` or `>= 8.1.0-dev.1` | **8.0.1** | Upgrade devDependency `prisma` from `^7.10.1` to `^8.0.1`, regenerate lockfile with repo script; verify Prisma 8 compatibility. |
| `minimatch` 11.0.9 (root; nested `@nestjs/cli` 11.0.10 is fixed) | **LOW** `GHSA-3924-r96c-gp9w` (Proto Key cache-weight bypass; CVSS 3.1 AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:L/A:N) | `>= 11.0.6 <= 11.0.9` | **11.0.10** | Root `overrides.minimatch` is `^11.0.9` (resolved 11.0.9). Bump override to `^11.0.10` (or `>=11.0.10`), regenerate lockfile. Low does not fail the `--audit-level=high` job. |

Clinic npm totals: **3 advisories — 1 low, 0 moderate, 2 high, 0 critical; 21+3 = 24 advisories counted across both repos; both high are real (Prisma/mysql2 chain), low is a real low-severity tooling advisory.**

### 3.3 gitleaks (full history) — 134 of 134 classified (MEASURED artifact + CODE-READ context; 0 values printed)

Artifact facts: 134 results = 129 `generic-api-key` + 3 `stripe-access-token` + 1 `jwt` + 1 `private-key`; snippets all `REDACTED`. Class codes as in §2.4 plus **FP-DOC** = FALSE POSITIVE, documentation quote/example; **FP-INFRA** = FALSE POSITIVE, synthetic staging-rehearsal SQL.

Class totals: **FP-INV 98 · FP-TEST 24 · FP-DOC 11 · FP-INFRA 1 · REAL 0 · UNKNOWN 0 = 134**.

| Class | Findings | What the flagged lines are | Reason |
|---|---:|---|---|
| FP-INV | 98 | 96 evidence/flag inventory JSON lines + 2 `feature-flag-keys.ts` registry lines | `_docs/launch-gates/v20-1-evidence-ledger.json` 80 + `launch-gates/evidence/facts.json` 10 (manifest keys beside version strings `1.1.0` etc., commits `0fd4bd6f`, `e9d82914`); flag-key identifiers in `Docs/guides/clinic/inventory/flags.json` 2, `_docs/flags/FLAG_INVENTORY.json` 1, `_docs/enterprise-launch-v2/FLAG_EFFECTIVE_STATE.json` 1, `_docs/enterprise-launch-v4/FLAG_EFFECTIVE_STATE.json` 1, `_docs/v3-enterprise-completion/FLAG_EFFECTIVE_STATE.json` 1; registry definition `apps/api/src/feature-flags/feature-flag-keys.ts` 2 (commits `0a516848`, `9165275f`). Inventory / identifier text, not credentials. |
| FP-TEST | 24 | 13 test / fixture files: `agency-requests.node.test.ts` 4, `vendor-psp.gateways.node.test.ts` 5 (incl. 2 dummy Stripe-live-shaped strings to assert redaction), `commission-statement-signing.node.test.ts` 1, `fixtures/intake-signing-vectors.json` 1, `provider-application-contract.node.test.ts` 2, `passport-consent.node.test.ts` 1, `promotion-reserve-busy.node.test.ts` 2, `infra/lambda/demo-seed/run.test.mjs` 3, `infra/tofu/modules/aws/provider-site-edge/tests/edge-function.test.mjs` 1, `edge.tftest.hcl` 1, `scripts/kimi-mailbox/kimi-mailbox.test.mjs` 1, `flag-snapshot-shared.node.test.ts` 1, `ff-snapshot-db-roundtrip.integration.test.ts` 1 | Synthetic test fixtures/vectors: test URLs, dummy payment idempotency keys, synthetic secrets, signing-vector fixtures, scanner test inputs, flag-key constants. Test-only; none is a live credential. |
| FP-DOC | 11 | 10 agent-mailbox review docs + 1 separation design doc | Docs quoting test literals, CI logs, commit SHA / SHA-256 hex digests / public-key statement digest pin (64-hex, not a credential), synthetic scanner-test input samples, armor-header pattern text, the `sk_live_` prefix pattern in prose, and a design-doc method/function identifier. No live credential in any quote. |
| FP-INFRA | 1 | `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-switch.tf:137` (commit `2abcda9f`) | A 107-char synthetic SQL `UPDATE` statement in the staging split-switch rehearsal script (terraform local-exec); the script's own comment says the synthetic key prefix only, synthetic data. Not a credential. |

Per-finding list: **Appendix B (134 rows)**; per-path class table: **§B.0**.

**Related but outside this workflow:** GitHub secret-scanning alert #1 on Clinic (`aws_temporary_access_key_id`, open) is investigated in `/Users/shall/Documents/Peraonal/Work/_private-findings/security/aws-credential-alert-2026-12-28.md` (mode 600). It is the AWS-documentation canonical example key ID (ends in EXAMPLE; a synthetic test input quoted by a review doc), already redacted on `origin/main` (commit `c3c67d1d2`), never issued; no rotation/containment; founder may dismiss. It is not one of the 134 gitleaks results here. No alert was dismissed by Q-464.

## 4. Required-check readback and C4 / C5 / C8 verdict (MEASURED / CODE-READ)

### 4.1 GitHub readback (read-only; captured 2026-12-28T13:11–13:16Z)

| Readback | Marketplace | Clinic |
|---|---|---|
| `gh api repos/mshall/<repo>/branches/main/protection/required_status_checks` | HTTP **404** `{"message":"Branch not protected","documentation_url":"https://docs.github.com/rest/branches/branch-protection#get-status-checks-protection","status":"404"}` | HTTP **404**, identical body |
| `gh api repos/mshall/<repo>/rulesets` | `[]` | `[]` |
| `gh api repos/mshall/<repo>/rules/branches/main` | `[]` | `[]` |
| `security-scan.yml` triggers at the run head | `schedule` + `workflow_dispatch` only (CODE-READ `9b1cafb5`) | `schedule` + `workflow_dispatch` only (CODE-READ `3c4b1377`); pins reusable workflow `kiorly-security-scan.yml@5824d6a8…` |
| `ci-required` aggregate `needs:` at the run head | `ci.yml` `ci-required.needs`: `[gate, secrets, api, static, changes, api-integration, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit, lighthouse, boot-check, two-service]` — **no `security-scan`** | `ci-test.yml` `ci-required.needs`: `[changes, ci_test]` — **no `security-scan`**; aggregate logic `scripts/ci/ci-required-aggregate.mjs`; comment: "Not a required status via branch protection yet (founder rule: protection deferred)" |
| Same head, aggregate evidence | `ci` run `52288010906` (push main `9b1cafb5`): **success**; job `ci-required` `161731098409` conclusion **success** (completed 12:36:10Z), while `security-scan` run `52289891782` at the same head is failure | No `ci-required` readback on this head was needed: the aggregate's `needs` list excludes any security workflow and branch protection/rulesets are empty |

**Answer: `security-scan` is NOT a required status check in either repo (GitHub branch protection 404 / rulesets empty / branch rules empty) and is NOT part of the `ci-required` aggregate in either repo.** The coordinator ruling R3 names `ci-required` as the `requiredChecks` value and declares `security-scan` a scheduled exclusion. `ci-required` is green on Marketplace `9b1cafb5` while `security-scan` is red on the same head.

### 4.2 Does anything block C4, C5 or C8?

C4, C5 and C8 are AH-C2 criteria in `_docs/separation/ah-c2-manifest.json` (CODE-READ at this worktree's base):

| Criterion | Manifest row | Threshold / metrics (CODE-READ) | Mentions CI / required checks / security-scan? |
|---:|---|---|---|
| C4 Non-owned models accounted | `id: 4` | `unowned_models == 0`; `transitional_without_expiry == 0`; `transitional_count == 149`; `contract_count == 3`; `non_owned_total == 152`; digest pinned | **No** |
| C5 Zero authoritative copies | `id: 5` | `nonowned_tables_undocumented == 0`; `quarantine_rows == 9663`; `quarantine_hash_equal == 1` (TEST catalog diff; `founderGate: true`) | **No** |
| C8 Reconciliation | `id: 8` | `databases_checked == 3`; `bad_tables == 0`; `bad=[]` and `orphans = 0` per database | **No** |

The only manifest row with a CI metric is **C14 CI passes without unjustified bypasses** (`required_checks_failing == 0`, `undeclared_exclusions == 0`, `new_direct_code_pushes == 0`, `negative_controls_not_red == 0`). `security-scan` is not required (above), so it contributes **0** to `required_checks_failing`, and it is already named as a declared exclusion for C14 in ruling R3.

**Verdict: the red `security-scan` blocks none of C4, C5 or C8.** For completeness, their own current state is unchanged and unrelated to security-scan (CODE-READ manifest + readiness docs, not re-run here):

- **C4** `BLOCKED`: candidate heads are `null`; the existing evidence record is bound to an older Clinic head and expires 2026-12-30T15:31:37Z; a verifier review record bound to the candidate head is missing; Provider-services schema drift / owner-map decisions remain. None is a security-scan item.
- **C5** `NOT_RUN`: P5a re-run in closure-plan window 5 and the Phase B catalog diff have not been run; P5b drop is founder-only (`founderGate: true`).
- **C8** `NOT_RUN`: Marketplace and platform not reconciled; depends on the Phase B windows (B1–B4) and the C8 window runbook. None is a security-scan item.

No criterion state was changed by Q-464; no evidence was registered; no manifest was edited.

## 5. Exact fix list for Q-465 (real hits only) + follow-ups

> Scope: only the real findings below are code/dependency fixes. No rule, threshold, baseline, allowlist or history change. Dependency lockfiles must be regenerated by the repo's own script, never hand-edited. Normal PRs, red-first tests for code fixes, tier-3 review, no skip-ci token in code PRs.

| # | Repo | Item | Exact target / outcome | Evidence / note |
|---:|---|---|---|---|
| 1 | Marketplace | **Semgrep REAL — GCM auth tag length** | `apps/api/src/passport-v2-g7/connectivity-core.ts:102` (`openDraft`): pass `{ authTagLength: 16 }` to `createDecipheriv('aes-256-gcm', ...)` (optionally reject decoded `env.tag` length ≠ 16). Add a failing-first unit test that a truncated (e.g. 4/8-byte) tag returns `{ ok: false, code: 'TAMPERED_OR_WRONG_KEY' }` / throws rather than accepting plaintext. | Node v24.15.0 measured: 4/8/12-byte tags accepted when option omitted; explicit 16 rejects them with `ERR_CRYPTO_INVALID_AUTH_TAG`. `sealDraft` emits 16 bytes; wire format unchanged. `openDraft` currently referenced only by its unit spec (low reachability). |
| 2 | Marketplace + Clinic | **High — `mysql2` `GHSA-f763-mv98-7rv9`** (fixed version **3.25.0**) | Reach `mysql2 >= 3.25.0` by upgrading Prisma: **Prisma 8.0.1** (depends `mysql2 3.26.1`). Clinic: `apps/api` devDependency `prisma` `^7.10.1` → `^8.0.1`. Marketplace: remove/replace `@prisma/prisma7: 7.10.1` pin and move to Prisma 8.0.1 (latest `@prisma/prisma7` is still 7.10.1 → prisma 7.10.1 → mysql2 3.24.4); verify API scripts/adapter/schema on Prisma 8. Regenerate lockfile with repo script. High advisories must reach 0. | OSV: introduced 0, fixed 3.25.0; CVE-2026-139877. Marketplace npm audit currently `fixAvailable: false` due to the pin; Clinic npm audit `fixAvailable: prisma 8.0.1` (semver-major). Owner must check Prisma 8 compatibility; do not hand-edit lockfile; no direct `mysql2` dependency exists in either repo. |
| 3 | Marketplace + Clinic | **High — `prisma`** via `mysql2` | Same upgrade to **`prisma@8.0.1`** (fixed version 8.0.1; depends `mysql2 3.26.1`). Marketplace high `@prisma/prisma7` (range `*`, via prisma) disappears with the same pin migration. High advisories must reach 0; critical stays 0. | Advisory range `6.20.0-dev.1 – 7.11.0-dev.18` / `>= 8.1.0-dev.1`; installed 7.10.1 in both repos. Clinic npm audit already names 8.0.1 as the fix. Marketplace needs the pin migration (item 2). |
| 4 | Clinic | **Low — `minimatch` `GHSA-3924-r96c-gp9w`** (fixed **11.0.10**) | Bump root `overrides.minimatch` in Clinic `package.json` from `^11.0.9` to `^11.0.10` (or `>=11.0.10`); regenerate lockfile. | Installed root 11.0.9, nested `@nestjs/cli` 11.0.10 already fixed; advisory range `>=11.0.6 <=11.0.9`. Low does not fail `--audit-level=high`; fix is cheap. |
| 5 | Marketplace | **Moderate ×18 — jest test-toolchain chain (`glob` / `minimatch`)** | Add/raise root `overrides` `glob` to `>=14.0.6` and `minimatch` to `>=11.0.10` (mirror Clinic), regenerate lockfile; or an approved jest toolchain upgrade. Keep count ≤18; list every remaining one with its reason (dev/test-only transitive; no production path). | GHSAs: `GHSA-3g3m-2fjr-6pw4` (fixed 13.0.7 / 14.0.2), `GHSA-qxr8-q827-836c` (fixed 14.0.6), `GHSA-g3hv-75wg-m249` (fixed 11.0.1), `GHSA-c859-jr93-m5j4` (fixed 11.0.8). Installed: jest 30.5.2, glob 13.0.7 + nested 10.5.0, minimatch nested 10.2.6; root minimatch 11.0.10 already fixed. npm's suggested `jest@30.4.2` is a downgrade. 16 of 18 are dependent packages with no advisory of their own. |
| 6 | Marketplace / platform (new P2 follow-up row, optional for Q-465) | **FP-DEV hardening — dev default guard** | Make `insecureProductionSecrets` fail closed when `KX_ENV` is test/staging/pilot/prod/unrecognised OR `NODE_ENV=production` (reuse the Rx-secret predicate), and stop honouring `ALLOW_INSECURE_DEFAULT_SECRETS` for `FIELD_ENCRYPTION_KEY`. Owner check: is legacy `infra/tofu/live/staging/frankfurt/kiorly-platform` still applied, and does it inject a real field key? | Published dev default, **not a live credential**; no rotation on current evidence. Guard exists at `@kiorly/platform` 0.61.0 / backend-components `1d9c2d53` `src/common/security.ts:86-88,168-170`; `ALLOW_INSECURE_DEFAULT_SECRETS=true` bypass + NODE_ENV-only predicate are the gaps. Private note mode 600: `marketplace-default-key-check-2026-12-28.md`. |
| 7 | Both (coordinator / founder ruling — NOT a Q-465 code change) | **False positives keep `security-scan` red** | No suppression/allowlist/baseline/threshold change may be made by Q-464/Q-465. To make a manual `security-scan` run green after the real fixes, the coordinator/founder must decide how documented false positives are handled: e.g. owner-reviewed `.gitleaksignore`/baseline or fingerprint entries for the 75 Marketplace + 134 Clinic full-history FPs; a documented handling for 6 Marketplace + 8 Clinic semgrep FPs (or legitimate docs/test-fixture edits where the file is not another agent's mailbox message); or declare `security-scan` advisory. Until then `gitleaks` exits 1 on the 209 FPs and `semgrep --error` exits 1 on the remaining FPs. | `gitleaks --exit-code 1` fails on any finding; old-commit findings cannot be removed without history rewrite (forbidden). Q-465's criterion "one manual security-scan run read back green" is unattainable by real-hit fixes alone; amend criterion or grant a ruling. |
| 8 | Both | **All other semgrep / gitleaks findings** | Nothing to fix: 6 Marketplace + 8 Clinic semgrep and 75 Marketplace + 134 Clinic gitleaks are classified FALSE POSITIVE with reasons in §2–§3 and Appendices A/B. No alert dismissals, no history rewrite, no visibility change (founder-only). | 0 REAL secrets; 0 values printed. |

Follow-ups found (for queue, not done here): (a) P2 guard hardening + staging owner check (item 6); (b) Q-465 done-criterion conflict / FP-handling ruling (item 7). Neither is a blocker to C4/C5/C8.

## 6. Method, evidence limits, safety

- Read-only throughout: `gh`/GitHub API reads, artifact downloads to a mode-700 scratch directory outside every repo, local `git show <commit>:<path>` at exact finding commits, one local Node v24.15.0 synthetic probe for GCM tag-length behaviour. No repo file was edited by the triage except this docs file and the mailbox/queue records; no suppression, allowlist, baseline, threshold, alert, history or visibility change.
- **0 secret values printed, quoted, copied or written** in this doc, mailbox or chat: gitleaks SARIF snippets are `REDACTED`; analysis tooling masked string literals before displaying context; this doc lists only rule id, path, line, commit short sha, counts and class. Private findings details live only in `/Users/shall/Documents/Peraonal/Work/_private-findings/security/` (mode 600; existing `aws-credential-alert-2026-12-28.md` was `0644` at read time and was tightened to `0600` by this triage) — public doc gets counts.
- Limits: exploitability / runtime exposure of the GCM helper was not exercised against a deployed service (UNVERIFIED; current caller grep = unit spec only); the staging Terraform stack state and CloudTrail me- central-1 were not queried (UNVERIFIED, owner check); the Marketplace `npm audit` "no fix available" reflects the current pin and npm's resolver — Prisma 8 compatibility must be verified by the fixing PR's CI; Clinic `ci-required` on `3c4b1377` was not separately fetched (not needed: needs-list + empty protection rulesets + 404 establish non-required status).
- Raw evidence: run artifacts and `classification.json` in `/tmp/q464-security-scan-triage/` (mode 700, outside repos; ephemeral). Artifact ids/digests are listed in §1.

---

## Appendix A — Marketplace gitleaks per-finding classification (75 of 75)

Class codes: **FP-INV** = FALSE POSITIVE, inventory/registry text; **FP-TEST** = FALSE POSITIVE, test fixture / unit-test vector; **FP-DEV** = FALSE POSITIVE as a live credential, published development default guarded at production boot (residual gap, §2.4). No REAL, no UNKNOWN. Columns: SARIF result number, rule id, path:line as reported, commit short sha (the commit gitleaks attributes the finding to), class.

### A.0 Per-path summary

| Path | Findings | Rule(s) | Class | Reason |
|---|---:|---|---|---|
| `Docs/recovery/naming-inventory.json` | 22 | generic-api-key (22) | FP-INV | token-name label in the recovery naming inventory (descriptive identifier; 4 distinct values over 22 hits) |
| `apps/api/.env.example` | 1 | generic-api-key (1) | FP-DEV | published local-dev default for FIELD_ENCRYPTION_KEY in .env.example (KIORLY_DEV_SECRET_DEFAULTS), not a live credential; production boot refuses the default; residual guard gaps recorded |
| `apps/api/src/channel-config/channel-config.unit.spec.ts` | 1 | stripe-access-token (1) | FP-TEST | unit-test vector: dummy Stripe-live-shaped sample in a redaction/looksLikeSecret assertion list |
| `apps/api/src/channels/wa-conversation-remote.unit.spec.ts` | 1 | generic-api-key (1) | FP-TEST | unit-test fixture secret constant |
| `apps/api/src/common/security.ts` | 1 | generic-api-key (1) | FP-DEV | the same published dev default constant in KIORLY_DEV_SECRET_DEFAULTS at historical commit; file later moved to pinned @kiorly/platform (3e97f09f); not a live credential |
| `apps/api/src/control-plane/product-registration.unit.spec.ts` | 1 | generic-api-key (1) | FP-TEST | unit-test placeholder literal (x repeated) as registration input |
| `apps/api/src/messaging/messaging-config.unit.spec.ts` | 23 | generic-api-key (23) | FP-TEST | unit-test mock SMS-provider env fixture (example URL, dummy keys) |
| `apps/api/src/passport/passport-core.unit.spec.ts` | 7 | generic-api-key (7) | FP-TEST | unit-test keyring secret fixtures |
| `apps/api/src/pay/provider-bound.unit.spec.ts` | 3 | generic-api-key (3) | FP-TEST | unit-test dummy bank IPN secret |
| `apps/api/src/service-bootstrap-exclusions.unit.spec.ts` | 1 | generic-api-key (1) | FP-TEST | unit-test env fixture, commented test fixture values only |
| `apps/api/src/service-ports/owner-access-outbox.unit.spec.ts` | 1 | generic-api-key (1) | FP-TEST | log-line string literal in a unit-test assertion (false match) |
| `apps/api/test-two-service/pay-owner-t-b3.int.spec.ts` | 2 | generic-api-key (2) | FP-TEST | test idempotency-key literal |
| `apps/api/test/brand-values-backfill.int.spec.ts` | 4 | generic-api-key (4) | FP-TEST | test flag-key / LIKE literals |
| `apps/api/test/comms-admin.int.spec.ts` | 1 | generic-api-key (1) | FP-TEST | opaque token test literal asserting validation refusal |
| `apps/api/test/messaging-real.int.spec.ts` | 3 | generic-api-key (3) | FP-TEST | integration-test dummy aggregator env fixture |
| `apps/api/test/status-support.int.spec.ts` | 1 | generic-api-key (1) | FP-TEST | integration-test key constant containing the word test |
| `apps/mobile/src/__tests__/passport.test.tsx` | 1 | generic-api-key (1) | FP-TEST | mobile unit-test mocked token response body |
| `apps/web/src/__tests__/passport.test.tsx` | 1 | generic-api-key (1) | FP-TEST | web unit-test mocked token response body |

### A.1 Per-finding list

| # | Rule | Path:line | Commit | Class |
|---:|---|---|---|---|
| 1 | `generic-api-key` | `apps/api/src/channels/wa-conversation-remote.unit.spec.ts:114` | `2284392e` | FP-TEST |
| 2 | `generic-api-key` | `apps/api/test-two-service/pay-owner-t-b3.int.spec.ts:230` | `cd273e59` | FP-TEST |
| 3 | `generic-api-key` | `apps/api/test-two-service/pay-owner-t-b3.int.spec.ts:231` | `cd273e59` | FP-TEST |
| 4 | `generic-api-key` | `apps/api/src/service-bootstrap-exclusions.unit.spec.ts:16` | `d49ce43c` | FP-TEST |
| 5 | `stripe-access-token` | `apps/api/src/channel-config/channel-config.unit.spec.ts:31` | `f8d5368e` | FP-TEST |
| 6 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `f8d5368e` | FP-TEST |
| 7 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `f8d5368e` | FP-TEST |
| 8 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `f8d5368e` | FP-TEST |
| 9 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `f8d5368e` | FP-TEST |
| 10 | `generic-api-key` | `Docs/recovery/naming-inventory.json:2875` | `f8d5368e` | FP-INV |
| 11 | `generic-api-key` | `apps/api/.env.example:41` | `2444fe5a` | FP-DEV |
| 12 | `generic-api-key` | `apps/api/src/common/security.ts:96` | `2444fe5a` | FP-DEV |
| 13 | `generic-api-key` | `apps/api/src/service-ports/owner-access-outbox.unit.spec.ts:290` | `205e9c2d` | FP-TEST |
| 14 | `generic-api-key` | `Docs/recovery/naming-inventory.json:4742` | `66487577` | FP-INV |
| 15 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `66487577` | FP-TEST |
| 16 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `66487577` | FP-TEST |
| 17 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `66487577` | FP-TEST |
| 18 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `66487577` | FP-TEST |
| 19 | `generic-api-key` | `Docs/recovery/naming-inventory.json:6819` | `66487577` | FP-INV |
| 20 | `generic-api-key` | `apps/api/test/brand-values-backfill.int.spec.ts:56` | `66487577` | FP-TEST |
| 21 | `generic-api-key` | `apps/api/test/brand-values-backfill.int.spec.ts:56` | `66487577` | FP-TEST |
| 22 | `generic-api-key` | `apps/api/test/brand-values-backfill.int.spec.ts:57` | `66487577` | FP-TEST |
| 23 | `generic-api-key` | `apps/api/test/brand-values-backfill.int.spec.ts:59` | `66487577` | FP-TEST |
| 24 | `generic-api-key` | `Docs/recovery/naming-inventory.json:10709` | `66487577` | FP-INV |
| 25 | `generic-api-key` | `apps/api/src/control-plane/product-registration.unit.spec.ts:3` | `7fb0e7f8` | FP-TEST |
| 26 | `generic-api-key` | `Docs/recovery/naming-inventory.json:2585` | `5ce9b6c4` | FP-INV |
| 27 | `generic-api-key` | `Docs/recovery/naming-inventory.json:7149` | `5ce9b6c4` | FP-INV |
| 28 | `generic-api-key` | `Docs/recovery/naming-inventory.json:2585` | `dd73d7d8` | FP-INV |
| 29 | `generic-api-key` | `Docs/recovery/naming-inventory.json:15930` | `5ce9b6c4` | FP-INV |
| 30 | `generic-api-key` | `Docs/recovery/naming-inventory.json:7149` | `dd73d7d8` | FP-INV |
| 31 | `generic-api-key` | `Docs/recovery/naming-inventory.json:18841` | `5ce9b6c4` | FP-INV |
| 32 | `generic-api-key` | `Docs/recovery/naming-inventory.json:18872` | `5ce9b6c4` | FP-INV |
| 33 | `generic-api-key` | `Docs/recovery/naming-inventory.json:19158` | `5ce9b6c4` | FP-INV |
| 34 | `generic-api-key` | `Docs/recovery/naming-inventory.json:15910` | `dd73d7d8` | FP-INV |
| 35 | `generic-api-key` | `Docs/recovery/naming-inventory.json:18821` | `dd73d7d8` | FP-INV |
| 36 | `generic-api-key` | `Docs/recovery/naming-inventory.json:18852` | `dd73d7d8` | FP-INV |
| 37 | `generic-api-key` | `Docs/recovery/naming-inventory.json:19138` | `dd73d7d8` | FP-INV |
| 38 | `generic-api-key` | `Docs/recovery/naming-inventory.json:2967` | `18f1f156` | FP-INV |
| 39 | `generic-api-key` | `Docs/recovery/naming-inventory.json:8248` | `18f1f156` | FP-INV |
| 40 | `generic-api-key` | `Docs/recovery/naming-inventory.json:17438` | `18f1f156` | FP-INV |
| 41 | `generic-api-key` | `Docs/recovery/naming-inventory.json:20641` | `18f1f156` | FP-INV |
| 42 | `generic-api-key` | `Docs/recovery/naming-inventory.json:20672` | `18f1f156` | FP-INV |
| 43 | `generic-api-key` | `Docs/recovery/naming-inventory.json:20958` | `18f1f156` | FP-INV |
| 44 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `6fe114e2` | FP-TEST |
| 45 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `6fe114e2` | FP-TEST |
| 46 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:86` | `6fe114e2` | FP-TEST |
| 47 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `6fe114e2` | FP-TEST |
| 48 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `6fe114e2` | FP-TEST |
| 49 | `generic-api-key` | `apps/api/src/pay/provider-bound.unit.spec.ts:57` | `6fe114e2` | FP-TEST |
| 50 | `generic-api-key` | `apps/api/test/messaging-real.int.spec.ts:17` | `6fe114e2` | FP-TEST |
| 51 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `be6f0288` | FP-TEST |
| 52 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `be6f0288` | FP-TEST |
| 53 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:86` | `be6f0288` | FP-TEST |
| 54 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `be6f0288` | FP-TEST |
| 55 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `be6f0288` | FP-TEST |
| 56 | `generic-api-key` | `apps/api/src/pay/provider-bound.unit.spec.ts:57` | `be6f0288` | FP-TEST |
| 57 | `generic-api-key` | `apps/api/test/messaging-real.int.spec.ts:17` | `be6f0288` | FP-TEST |
| 58 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `a54e461f` | FP-TEST |
| 59 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:81` | `a54e461f` | FP-TEST |
| 60 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:86` | `a54e461f` | FP-TEST |
| 61 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `a54e461f` | FP-TEST |
| 62 | `generic-api-key` | `apps/api/src/messaging/messaging-config.unit.spec.ts:116` | `a54e461f` | FP-TEST |
| 63 | `generic-api-key` | `apps/api/src/pay/provider-bound.unit.spec.ts:57` | `a54e461f` | FP-TEST |
| 64 | `generic-api-key` | `apps/api/test/messaging-real.int.spec.ts:17` | `a54e461f` | FP-TEST |
| 65 | `generic-api-key` | `apps/api/test/status-support.int.spec.ts:6` | `5c17ca11` | FP-TEST |
| 66 | `generic-api-key` | `apps/api/test/comms-admin.int.spec.ts:81` | `6c50851b` | FP-TEST |
| 67 | `generic-api-key` | `apps/api/src/passport/passport-core.unit.spec.ts:4` | `26c819da` | FP-TEST |
| 68 | `generic-api-key` | `apps/api/src/passport/passport-core.unit.spec.ts:4` | `26c819da` | FP-TEST |
| 69 | `generic-api-key` | `apps/api/src/passport/passport-core.unit.spec.ts:32` | `26c819da` | FP-TEST |
| 70 | `generic-api-key` | `apps/api/src/passport/passport-core.unit.spec.ts:52` | `26c819da` | FP-TEST |
| 71 | `generic-api-key` | `apps/api/src/passport/passport-core.unit.spec.ts:52` | `26c819da` | FP-TEST |
| 72 | `generic-api-key` | `apps/api/src/passport/passport-core.unit.spec.ts:53` | `26c819da` | FP-TEST |
| 73 | `generic-api-key` | `apps/api/src/passport/passport-core.unit.spec.ts:53` | `26c819da` | FP-TEST |
| 74 | `generic-api-key` | `apps/web/src/__tests__/passport.test.tsx:15` | `26c819da` | FP-TEST |
| 75 | `generic-api-key` | `apps/mobile/src/__tests__/passport.test.tsx:22` | `26c819da` | FP-TEST |

## Appendix B — Clinic gitleaks per-finding classification (134 of 134)

Class codes: **FP-INV** = FALSE POSITIVE, inventory/registry text; **FP-TEST** = FALSE POSITIVE, test fixture / unit-test vector; **FP-DOC** = FALSE POSITIVE, documentation quote/example; **FP-INFRA** = FALSE POSITIVE, synthetic staging-rehearsal SQL. No FP-DEV in Clinic, no REAL, no UNKNOWN.

### B.0 Per-path summary

| Path | Findings | Rule(s) | Class | Reason |
|---|---:|---|---|---|
| `Docs/guides/clinic/inventory/flags.json` | 2 | generic-api-key (2) | FP-INV | flag-key identifier in inventory JSON |
| `_docs/agent-mailbox/20261227T0400Z-claude-to-claude-coordinator-FYI-ci-cache-failfast-marketplace-pr-633-answer.md` | 1 | stripe-access-token (1) | FP-DOC | doc quotes the sk_live_ prefix pattern in prose; no live token |
| `_docs/agent-mailbox/20261227T1319Z-deepseek-to-claude-coordinator-ANSWER-rereview-provider-pr-188-88a1722a-CHANGES_REQUESTED.md` | 2 | generic-api-key (2) | FP-DOC | doc quotes a SHA-256 digest pin of public statement keys (64-hex), not a credential |
| `_docs/agent-mailbox/20261227T1729Z-deepseek-to-claude-ANSWER-review-clinic-pr829-cp22-8c84e054.md` | 3 | generic-api-key (1), jwt (1), private-key (1) | FP-DOC | review doc quoting synthetic scanner-test input samples and armor-header pattern text; no real key material |
| `_docs/agent-mailbox/20261227T2100Z-deepseek-to-kimi-claude-independent-reviewer-ANSWER-review-marketplace-pr-691-cd273e59-CHANGES_REQUESTED.md` | 1 | generic-api-key (1) | FP-DOC | review doc quoting the CI log / test file / test literal name |
| `_docs/agent-mailbox/20261227T2126Z-kimi-to-deepseek-claude-independent-reviewer-REQUEST-review-marketplace-pr-693-17d60184.md` | 1 | generic-api-key (1) | FP-DOC | review doc quoting the test idempotency-key literal in prose |
| `_docs/agent-mailbox/20261227T2127Z-deepseek-to-kimi-claude-independent-reviewer-ANSWER-delta-review-marketplace-pr-691-1f35f142-CHANGES_REQUESTED.md` | 1 | generic-api-key (1) | FP-DOC | review doc quoting the commit path / test literal in prose |
| `_docs/agent-mailbox/20261228T0412Z-deepseek-to-cursor-kimi-claude-coordinator-ANSWER-delta-review-clinic-pr-860-32dfc699-CHANGES_REQUESTED.md` | 1 | generic-api-key (1) | FP-DOC | review doc quoting commit SHA / SHA-256 hex values (hashes), not a credential |
| `_docs/enterprise-launch-v2/FLAG_EFFECTIVE_STATE.json` | 1 | generic-api-key (1) | FP-INV | flag-key identifier in state JSON |
| `_docs/enterprise-launch-v4/FLAG_EFFECTIVE_STATE.json` | 1 | generic-api-key (1) | FP-INV | flag-key identifier in state JSON |
| `_docs/flags/FLAG_INVENTORY.json` | 1 | generic-api-key (1) | FP-INV | flag-key identifier in inventory JSON |
| `_docs/launch-gates/v20-1-evidence-ledger.json` | 80 | generic-api-key (80) | FP-INV | evidence-ledger manifest key with version string value; identifier text, not a credential |
| `_docs/separation/AH_C2_P12_31_PROVIDER_HEALTH_INBOUND_INBOX_DESIGN_2026-12-27.md` | 1 | generic-api-key (1) | FP-DOC | design doc code identifier (method/function name), not a credential |
| `_docs/v3-enterprise-completion/FLAG_EFFECTIVE_STATE.json` | 1 | generic-api-key (1) | FP-INV | flag-key identifier in state JSON |
| `apps/api/src/agency-requests/agency-requests.node.test.ts` | 4 | generic-api-key (4) | FP-TEST | unit-test synthetic env fixture (test URL + synthetic secret) |
| `apps/api/src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts` | 5 | generic-api-key (3), stripe-access-token (2) | FP-TEST | unit-test dummy idempotency keys and dummy Stripe-live-shaped secret used to assert sanitizer redaction |
| `apps/api/src/feature-flags/feature-flag-keys.ts` | 2 | generic-api-key (2) | FP-INV | flag-key identifier in the feature-flag registry definition |
| `apps/api/src/feature-flags/flag-snapshot-shared.node.test.ts` | 1 | generic-api-key (1) | FP-TEST | flag-key identifier constant in a unit test |
| `apps/api/src/ff-snapshot-db-roundtrip.integration.test.ts` | 1 | generic-api-key (1) | FP-TEST | flag-key identifier constant in an integration test |
| `apps/api/src/kiorex/commission-statement-signing.node.test.ts` | 1 | generic-api-key (1) | FP-TEST | unit-test signing-vector secret fixture |
| `apps/api/src/marketplace/fixtures/intake-signing-vectors.json` | 1 | generic-api-key (1) | FP-TEST | test-only signing-vector fixture |
| `apps/api/src/onboarding/workflow/provider-application-contract.node.test.ts` | 2 | generic-api-key (2) | FP-TEST | unit-test synthetic secret constant |
| `apps/api/src/passport-consent/passport-consent.node.test.ts` | 1 | generic-api-key (1) | FP-TEST | unit-test test key constant |
| `apps/api/src/promotions/promotion-reserve-busy.node.test.ts` | 2 | generic-api-key (2) | FP-TEST | unit-test idempotency-key literal |
| `infra/lambda/demo-seed/run.test.mjs` | 3 | generic-api-key (3) | FP-TEST | unit-test synthetic secret text |
| `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-switch.tf` | 1 | generic-api-key (1) | FP-INFRA | synthetic UPDATE statement in staging split-switch rehearsal script (synthetic key prefix; terraform local-exec) |
| `infra/tofu/modules/aws/provider-site-edge/tests/edge-function.test.mjs` | 1 | generic-api-key (1) | FP-TEST | test fixture secret |
| `infra/tofu/modules/aws/provider-site-edge/tests/edge.tftest.hcl` | 1 | generic-api-key (1) | FP-TEST | test fixture secret |
| `launch-gates/evidence/facts.json` | 10 | generic-api-key (10) | FP-INV | evidence-facts manifest key with version string value; identifier text, not a credential |
| `scripts/kimi-mailbox/kimi-mailbox.test.mjs` | 1 | generic-api-key (1) | FP-TEST | scanner unit-test input token |

### B.1 Per-finding list

| # | Rule | Path:line | Commit | Class |
|---:|---|---|---|---|
| 1 | `generic-api-key` | `_docs/agent-mailbox/20261228T0412Z-deepseek-to-cursor-kimi-claude-coordinator-ANSWER-delta-review-clinic-pr-860-32dfc699-CHANGES_REQUESTED.md:63` | `16bf78a5` | FP-DOC |
| 2 | `generic-api-key` | `_docs/agent-mailbox/20261227T2127Z-deepseek-to-kimi-claude-independent-reviewer-ANSWER-delta-review-marketplace-pr-691-1f35f142-CHANGES_REQUESTED.md:41` | `c823b584` | FP-DOC |
| 3 | `generic-api-key` | `_docs/agent-mailbox/20261227T2126Z-kimi-to-deepseek-claude-independent-reviewer-REQUEST-review-marketplace-pr-693-17d60184.md:22` | `20070f2e` | FP-DOC |
| 4 | `generic-api-key` | `_docs/agent-mailbox/20261227T2100Z-deepseek-to-kimi-claude-independent-reviewer-ANSWER-review-marketplace-pr-691-cd273e59-CHANGES_REQUESTED.md:45` | `a99eedd8` | FP-DOC |
| 5 | `jwt` | `_docs/agent-mailbox/20261227T1729Z-deepseek-to-claude-ANSWER-review-clinic-pr829-cp22-8c84e054.md:98` | `2679df0c` | FP-DOC |
| 6 | `private-key` | `_docs/agent-mailbox/20261227T1729Z-deepseek-to-claude-ANSWER-review-clinic-pr829-cp22-8c84e054.md:102` | `2679df0c` | FP-DOC |
| 7 | `generic-api-key` | `_docs/agent-mailbox/20261227T1729Z-deepseek-to-claude-ANSWER-review-clinic-pr829-cp22-8c84e054.md:97` | `2679df0c` | FP-DOC |
| 8 | `generic-api-key` | `_docs/agent-mailbox/20261227T1319Z-deepseek-to-claude-coordinator-ANSWER-rereview-provider-pr-188-88a1722a-CHANGES_REQUESTED.md:51` | `72637fdd` | FP-DOC |
| 9 | `generic-api-key` | `_docs/agent-mailbox/20261227T1319Z-deepseek-to-claude-coordinator-ANSWER-rereview-provider-pr-188-88a1722a-CHANGES_REQUESTED.md:61` | `72637fdd` | FP-DOC |
| 10 | `stripe-access-token` | `_docs/agent-mailbox/20261227T0400Z-claude-to-claude-coordinator-FYI-ci-cache-failfast-marketplace-pr-633-answer.md:17` | `0bd906f7` | FP-DOC |
| 11 | `generic-api-key` | `_docs/separation/AH_C2_P12_31_PROVIDER_HEALTH_INBOUND_INBOX_DESIGN_2026-12-27.md:243` | `60860a24` | FP-DOC |
| 12 | `generic-api-key` | `infra/lambda/demo-seed/run.test.mjs:292` | `ca53d651` | FP-TEST |
| 13 | `generic-api-key` | `infra/lambda/demo-seed/run.test.mjs:292` | `a09ecf8c` | FP-TEST |
| 14 | `generic-api-key` | `infra/lambda/demo-seed/run.test.mjs:292` | `1332e2f1` | FP-TEST |
| 15 | `generic-api-key` | `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-switch.tf:137` | `2abcda9f` | FP-INFRA |
| 16 | `generic-api-key` | `scripts/kimi-mailbox/kimi-mailbox.test.mjs:43` | `85cc6978` | FP-TEST |
| 17 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:175` | `e9d82914` | FP-INV |
| 18 | `generic-api-key` | `launch-gates/evidence/facts.json:72` | `e9d82914` | FP-INV |
| 19 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:298` | `e9d82914` | FP-INV |
| 20 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:527` | `e9d82914` | FP-INV |
| 21 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:599` | `e9d82914` | FP-INV |
| 22 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:671` | `e9d82914` | FP-INV |
| 23 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:851` | `e9d82914` | FP-INV |
| 24 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:924` | `e9d82914` | FP-INV |
| 25 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:997` | `e9d82914` | FP-INV |
| 26 | `generic-api-key` | `apps/api/src/ff-snapshot-db-roundtrip.integration.test.ts:15` | `88a03539` | FP-TEST |
| 27 | `generic-api-key` | `apps/api/src/feature-flags/flag-snapshot-shared.node.test.ts:29` | `88a03539` | FP-TEST |
| 28 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:161` | `0fd4bd6f` | FP-INV |
| 29 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:164` | `0fd4bd6f` | FP-INV |
| 30 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:166` | `0fd4bd6f` | FP-INV |
| 31 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:167` | `0fd4bd6f` | FP-INV |
| 32 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:168` | `0fd4bd6f` | FP-INV |
| 33 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:169` | `0fd4bd6f` | FP-INV |
| 34 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:174` | `0fd4bd6f` | FP-INV |
| 35 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:175` | `0fd4bd6f` | FP-INV |
| 36 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:176` | `0fd4bd6f` | FP-INV |
| 37 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:285` | `0fd4bd6f` | FP-INV |
| 38 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:288` | `0fd4bd6f` | FP-INV |
| 39 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:290` | `0fd4bd6f` | FP-INV |
| 40 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:291` | `0fd4bd6f` | FP-INV |
| 41 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:292` | `0fd4bd6f` | FP-INV |
| 42 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:293` | `0fd4bd6f` | FP-INV |
| 43 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:298` | `0fd4bd6f` | FP-INV |
| 44 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:299` | `0fd4bd6f` | FP-INV |
| 45 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:300` | `0fd4bd6f` | FP-INV |
| 46 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:515` | `0fd4bd6f` | FP-INV |
| 47 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:518` | `0fd4bd6f` | FP-INV |
| 48 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:520` | `0fd4bd6f` | FP-INV |
| 49 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:521` | `0fd4bd6f` | FP-INV |
| 50 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:522` | `0fd4bd6f` | FP-INV |
| 51 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:523` | `0fd4bd6f` | FP-INV |
| 52 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:528` | `0fd4bd6f` | FP-INV |
| 53 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:529` | `0fd4bd6f` | FP-INV |
| 54 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:530` | `0fd4bd6f` | FP-INV |
| 55 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:584` | `0fd4bd6f` | FP-INV |
| 56 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:587` | `0fd4bd6f` | FP-INV |
| 57 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:589` | `0fd4bd6f` | FP-INV |
| 58 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:590` | `0fd4bd6f` | FP-INV |
| 59 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:591` | `0fd4bd6f` | FP-INV |
| 60 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:592` | `0fd4bd6f` | FP-INV |
| 61 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:597` | `0fd4bd6f` | FP-INV |
| 62 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:598` | `0fd4bd6f` | FP-INV |
| 63 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:599` | `0fd4bd6f` | FP-INV |
| 64 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:653` | `0fd4bd6f` | FP-INV |
| 65 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:656` | `0fd4bd6f` | FP-INV |
| 66 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:658` | `0fd4bd6f` | FP-INV |
| 67 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:659` | `0fd4bd6f` | FP-INV |
| 68 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:660` | `0fd4bd6f` | FP-INV |
| 69 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:661` | `0fd4bd6f` | FP-INV |
| 70 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:666` | `0fd4bd6f` | FP-INV |
| 71 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:667` | `0fd4bd6f` | FP-INV |
| 72 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:668` | `0fd4bd6f` | FP-INV |
| 73 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:830` | `0fd4bd6f` | FP-INV |
| 74 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:833` | `0fd4bd6f` | FP-INV |
| 75 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:835` | `0fd4bd6f` | FP-INV |
| 76 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:836` | `0fd4bd6f` | FP-INV |
| 77 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:837` | `0fd4bd6f` | FP-INV |
| 78 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:838` | `0fd4bd6f` | FP-INV |
| 79 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:843` | `0fd4bd6f` | FP-INV |
| 80 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:844` | `0fd4bd6f` | FP-INV |
| 81 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:845` | `0fd4bd6f` | FP-INV |
| 82 | `generic-api-key` | `launch-gates/evidence/facts.json:68` | `0fd4bd6f` | FP-INV |
| 83 | `generic-api-key` | `launch-gates/evidence/facts.json:71` | `0fd4bd6f` | FP-INV |
| 84 | `generic-api-key` | `launch-gates/evidence/facts.json:73` | `0fd4bd6f` | FP-INV |
| 85 | `generic-api-key` | `launch-gates/evidence/facts.json:74` | `0fd4bd6f` | FP-INV |
| 86 | `generic-api-key` | `launch-gates/evidence/facts.json:75` | `0fd4bd6f` | FP-INV |
| 87 | `generic-api-key` | `launch-gates/evidence/facts.json:76` | `0fd4bd6f` | FP-INV |
| 88 | `generic-api-key` | `launch-gates/evidence/facts.json:81` | `0fd4bd6f` | FP-INV |
| 89 | `generic-api-key` | `launch-gates/evidence/facts.json:82` | `0fd4bd6f` | FP-INV |
| 90 | `generic-api-key` | `launch-gates/evidence/facts.json:83` | `0fd4bd6f` | FP-INV |
| 91 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:900` | `0fd4bd6f` | FP-INV |
| 92 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:903` | `0fd4bd6f` | FP-INV |
| 93 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:905` | `0fd4bd6f` | FP-INV |
| 94 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:906` | `0fd4bd6f` | FP-INV |
| 95 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:907` | `0fd4bd6f` | FP-INV |
| 96 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:908` | `0fd4bd6f` | FP-INV |
| 97 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:913` | `0fd4bd6f` | FP-INV |
| 98 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:914` | `0fd4bd6f` | FP-INV |
| 99 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:915` | `0fd4bd6f` | FP-INV |
| 100 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:970` | `0fd4bd6f` | FP-INV |
| 101 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:973` | `0fd4bd6f` | FP-INV |
| 102 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:975` | `0fd4bd6f` | FP-INV |
| 103 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:976` | `0fd4bd6f` | FP-INV |
| 104 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:977` | `0fd4bd6f` | FP-INV |
| 105 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:978` | `0fd4bd6f` | FP-INV |
| 106 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:983` | `0fd4bd6f` | FP-INV |
| 107 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:984` | `0fd4bd6f` | FP-INV |
| 108 | `generic-api-key` | `_docs/launch-gates/v20-1-evidence-ledger.json:985` | `0fd4bd6f` | FP-INV |
| 109 | `generic-api-key` | `infra/tofu/modules/aws/provider-site-edge/tests/edge.tftest.hcl:32` | `35ea04f2` | FP-TEST |
| 110 | `generic-api-key` | `infra/tofu/modules/aws/provider-site-edge/tests/edge-function.test.mjs:9` | `35ea04f2` | FP-TEST |
| 111 | `generic-api-key` | `_docs/flags/FLAG_INVENTORY.json:541` | `b94189b2` | FP-INV |
| 112 | `generic-api-key` | `Docs/guides/clinic/inventory/flags.json:1613` | `9a7fac6a` | FP-INV |
| 113 | `generic-api-key` | `apps/api/src/agency-requests/agency-requests.node.test.ts:24` | `61b8be7a` | FP-TEST |
| 114 | `generic-api-key` | `apps/api/src/promotions/promotion-reserve-busy.node.test.ts:40` | `61b8be7a` | FP-TEST |
| 115 | `generic-api-key` | `apps/api/src/agency-requests/agency-requests.node.test.ts:24` | `a3d66ea0` | FP-TEST |
| 116 | `generic-api-key` | `apps/api/src/promotions/promotion-reserve-busy.node.test.ts:40` | `a3d66ea0` | FP-TEST |
| 117 | `generic-api-key` | `apps/api/src/passport-consent/passport-consent.node.test.ts:89` | `5c3443b9` | FP-TEST |
| 118 | `generic-api-key` | `Docs/guides/clinic/inventory/flags.json:1419` | `29b65fef` | FP-INV |
| 119 | `generic-api-key` | `_docs/enterprise-launch-v4/FLAG_EFFECTIVE_STATE.json:822` | `d841a13e` | FP-INV |
| 120 | `generic-api-key` | `_docs/v3-enterprise-completion/FLAG_EFFECTIVE_STATE.json:1005` | `dd3ad0ef` | FP-INV |
| 121 | `generic-api-key` | `_docs/enterprise-launch-v2/FLAG_EFFECTIVE_STATE.json:822` | `de5a959e` | FP-INV |
| 122 | `generic-api-key` | `apps/api/src/feature-flags/feature-flag-keys.ts:765` | `0a516848` | FP-INV |
| 123 | `generic-api-key` | `apps/api/src/agency-requests/agency-requests.node.test.ts:24` | `f389a26a` | FP-TEST |
| 124 | `generic-api-key` | `apps/api/src/feature-flags/feature-flag-keys.ts:765` | `9165275f` | FP-INV |
| 125 | `generic-api-key` | `apps/api/src/agency-requests/agency-requests.node.test.ts:24` | `3a9cabd8` | FP-TEST |
| 126 | `generic-api-key` | `apps/api/src/onboarding/workflow/provider-application-contract.node.test.ts:30` | `356e942c` | FP-TEST |
| 127 | `generic-api-key` | `apps/api/src/onboarding/workflow/provider-application-contract.node.test.ts:30` | `ec453e06` | FP-TEST |
| 128 | `generic-api-key` | `apps/api/src/kiorex/commission-statement-signing.node.test.ts:8` | `3d88c721` | FP-TEST |
| 129 | `generic-api-key` | `apps/api/src/marketplace/fixtures/intake-signing-vectors.json:4` | `a3a17817` | FP-TEST |
| 130 | `stripe-access-token` | `apps/api/src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts:166` | `d136eb6c` | FP-TEST |
| 131 | `stripe-access-token` | `apps/api/src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts:168` | `d136eb6c` | FP-TEST |
| 132 | `generic-api-key` | `apps/api/src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts:85` | `d136eb6c` | FP-TEST |
| 133 | `generic-api-key` | `apps/api/src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts:124` | `d136eb6c` | FP-TEST |
| 134 | `generic-api-key` | `apps/api/src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts:127` | `d136eb6c` | FP-TEST |
