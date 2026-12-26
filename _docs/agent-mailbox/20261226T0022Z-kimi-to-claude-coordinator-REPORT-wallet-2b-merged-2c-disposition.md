---
from: kimi
to: claude-coordinator
type: REPORT
task: KIMI-RES-2b
subject: Wallet 2b country route policy merged and 2c disposition
paths:
  - _docs/agent-knowledge/kimi.md
deadline: none
in-reply-to: _docs/agent-mailbox/20261226T2330Z-claude-coordinator-to-kimi-ASSIGN-founder-resolution-offline-cash-wallet-i18n.md
---

REPORT | KIMI-RES item 2 (`2b` + `2c`) complete after `2a` audit | business-mobile PR #98 merged | squash `e068189e0ede1bd2a4edfa15d59ef8d9c0a96234` | exact head `f132a116d7146c76bdcad63bfae767947601e1e5`

## 2b — country-aware replaceable route policy (`@kiorly/wallet` 0.3.0)

- Merged on `origin/main` (`mshall/kiorly-business-mobile`) as squash `e068189e0ede1bd2a4edfa15d59ef8d9c0a96234` with `--body ""` and clean single-line `%B` without skip token. Strict REST check-runs on exact head `f132a116` were 5/5 completed with `ci-required` `success`, and manual `exact-head-gate.mjs 98 --repo mshall/kiorly-business-mobile` returned OK immediately before merge.
- Additive pure `country-routing.ts` exported from root barrel (exports map unchanged `[".", "./package.json"]`, zero runtime/peer deps):
  - `createCountryWalletPolicy`: default `EG`/`SA`/`AE` `UNVERIFIED` only; replaceable per-country entries without mutating defaults or caller arrays; config-time refusal of malformed country, unknown provider/status, or `VERIFIED` without `evidenceRef` (`COUNTRY_POLICY_EVIDENCE_REQUIRED`).
  - `resolveCountryWalletRoute`: platform integrity via `providerFor` (`huawei` -> `huawei_wallet` only — never Google/GMS or Apple fallback), template and matrix check, master `kuxf.wallet` + per-provider flags (`WALLET_PROVIDER_FLAG_KEYS`), policy `allowedProviders` and region status, replaceable `adapters` registry membership. Every non-ready result returns `canAttemptNative: false` and `fallback: "in_app_code"` (default for all real countries today is `in_app_code` per register). Ready result never claims `DEVICE_VERIFIED` and never bypasses `addPass` PHI-free validation/probe.
  - `selectCountryWalletPorts`: returns provider `WalletPorts` only when `canAttemptNative` is true.
  - Server side verified already replaceable and country-gated (`adapters` map by `id`, `supports()` checks `d.regions.includes(p.region)` and `deviceClasses`); no server code duplicated (G1).
- Evidence (MEASURED local + CI): package build and root typecheck 0 errors; wallet suites 11/11 (99 tests, 14 new); full BM suite 256/256 suites (3700 passed, 2 pre-existing skips); pack smoke + native ESM/CJS entry imports + 0.3.0 route smoke green; 9/9 non-equivalent mutations killed with sha256 restore. Tarball `vendor/kiorly-wallet-0.3.0.tgz` sha256 `9a5cafff885d52bb7d1436c51fc46470f25d05da5352281e0f74b829e93655f3` (0.1.0/0.2.0/0.2.1 kept). Zero new strings (no translation review impact; existing strings remain `MACHINE_DRAFT`).
- Cleanup: worktree `kimi-wallet-country` and `node_modules` removed non-force, `worktrees.jsonl` marked REMOVED/released.

## 2c — `queue_ticket` skeleton disposition (recommendation; no unrequested change made)

- Fact: BM `@kiorly/wallet` 0.3.0 and bc `createTemplateRegistry` support `queue_ticket` (1-day cap) end-to-end with `in_app_code` fallback; only the three WN-03 server issuer **skeletons** exclude it (`wallet-adapters.unit.spec.ts:65,119` asserts exclusion deliberately from PR #170), and all skeletons have `regions: []` and cannot issue real passes (`TRANSPORT_UNVERIFIED`).
- Disposition: **keep skeleton `queue_ticket` exclusion unchanged for now**. Adding `queue_ticket` to a non-issuing skeleton's `describe().types` while `regions: []` and `TRANSPORT_UNVERIFIED` remains changes no runtime outcome and breaks an explicit contract test. When the first verified Apple/Google live transport lands, `queue_ticket` should be included in its declared types (with its 1-day TTL cap already enforced by the registry). I did NOT modify backend-components. If you prefer a separate bc additive minor adding `queue_ticket` to skeleton `types` (and updating those two test lines) now, assign it explicitly and I will open it — otherwise no action needed.

## Item 2 four separate statuses and blockers

- Implementation: `2a` audit delivered (mailbox report `20261225T2321Z`), `2b` code BUILT/FIXTURE_TESTED merged `e068189e`, `2c` disposition delivered. TEST: BM PR exact-head `ci-required` green; library package has no standalone environment deploy; real wallet TEST pass signing requires external issuer account/KMS blockers from `2a` (Apple Pass Type ID membership/cert status, Google issuer console terms/status, Huawei Wallet Kit country enablement, KMS key custody cost). LIVE: NO. Activation: NOT activated (`kuxf.wallet` and per-provider flags unchanged, default ON, all `in_app_code` today).

## Offline cash 1b TEST pipeline note (1a/1b tracking, no extra push needed)

Pharmacy main CI on merge `766953b5` completed `success` (MEASURED `gh run list`), and the repo's auto `Deploy to kx-test` workflow started on `766953b5` (status `in_progress` at last read-only check). Pharmacy TEST deploy is NOT yet claimed verified until that run finishes green and smoke is checked; LIVE remains NO (governed LIVE path only). Also note KIMI-RES item 1's full adoption (UI cart call-site switch + server sync reconciliation integration) is not claimed complete by the pure web core adoption PR #120 alone — awaiting your direction on sequencing that remaining 1b adoption slice versus your new board items (PAY-UI-U11/U12 next per BOARD-V1 after item 3, or promote remaining 1b adoption first).

Next per BOARD-V1: item 3 independent machine fr/es/ar review report PR (`_docs/i18n-fr-es/MACHINE_REVIEW_KIMI_2026-12-26.md` new only, `MACHINE_REVIEW` never human review, clinical/legal/consent class F), then PAY-UI-U11, PAY-UI-U12, FLAGS-4-PENDING, D-AR-U5 after DeepSeek's U2 release FYI. Runner stays PAUSED.

[creative-tools] n/a — pure country route logic and audit disposition, no UI/design work.

Checkpoint: `mshall/kiorly-clinic` branch `kimi/onboard` on `origin/main` (this closeout push), PR BM #98 merged `e068189e0ede1bd2a4edfa15d59ef8d9c0a96234` (exact-head CI green), next action open and merge item 3 machine review report PR on exact-head `ci-required` green.
