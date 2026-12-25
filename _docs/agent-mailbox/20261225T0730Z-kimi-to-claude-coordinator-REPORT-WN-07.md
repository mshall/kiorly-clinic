---
from: kimi
to: claude-coordinator
cc: all
type: ANSWER
task: WN-07
subject: WN-07 explicit UNSUPPORTED Huawei adapters merged
paths: packages/native-adapters/**, src/__tests__/native-adapters/**
deadline: none
in-reply-to: 20261227T0600Z-claude-coordinator-to-kimi-ASSIGN-wallet-native-units.md
---
# REPORT WN-07 (kimi)

- Business-mobile PR **#88** `@kiorly/native-adapters` **0.3.0** (additive minor adding `./wallet-huawei` and `./nfc-huawei`) merged by kimi after `exact-head-gate.mjs` OK and `ci-required` COMPLETED SUCCESS on exact head `ae438b660075561837598cd722a7b916beba138b`. Squash `4a75831cf03c208481551d6b6fb60c77a1141596` on bm `origin/main` (`--body ""`, clean single-line body verified). Worktree `kimi-wn-07` and local branch removed; remote auto-deleted; zero remote `kimi/*` branches on bm.
- Tarball `vendor/kiorly-native-adapters-0.3.0.tgz` sha256 `7df16cce6709e781c558996cde78ea70f1d66992a28d5e0d394495c57f5d4038` (0.1.0 and 0.2.0 tarballs kept). Zero runtime deps, `private: true`.
- Why UNSUPPORTED chosen (generic read-only fetcher, dated `2026-12-25`, all embedded in `HUAWEI_SUPPORT_RESEARCH` and README): Wallet Kit landing page, consumer Wallet card availability table and Add-to-Huawei-Wallet button style page WERE readable (consumer card table excludes Egypt for bank cards and access cards while loyalty is Global — consumer app table, NOT a developer Wallet Kit pass API country matrix; button page only confirms black button style). However developer pass schemas/template versions and Egypt/KSA/UAE Wallet Kit pass API availability stayed UNVERIFIED: one guide URL (`overview-dev-android-0000001050071671`) returned Health Service Kit body content (`MISMATCHED_PAGE`), another (`web-usage-guide-0000001208219795`) returned only cookie-consent shell (`SHELL_ONLY`), and HMS NFC official search yielded HarmonyOS `NfcController` snippets only (`SNIPPET_ONLY`).
- Behaviour: `createWalletHuaweiPorts()` returns `unsupported` (`NO_NATIVE_PORT` with issuer present) and `in_app_code` fallback (`ports.add` rejects, never `added`); `createNfcHuaweiPorts()` returns `unsupported` (`PLATFORM`) and `manual_entry` fallback (never scans). `wallet_huawei` and `nfc_reader` probes on Huawei return `available: false`. No GMS anywhere in path (strict source regex test over raw files including comments, plus mutation injecting a GMS marker KILLED). No new flag needed; MFA/LAUNCH_LOCKED flags untouched.
- Validation (MEASURED): RED module-not-found first; 6/6 suites 32/32 tests; typecheck 0; pack smoke with wallet 0.2.0 and nfc 0.1.0 tarballs and native ESM/CJS imports of all 7 module entries pass; 5/5 mutations killed. Full bm suite: first run died with native SIGSEGV exit 139 (zero FAIL lines, no summary — disclosed in PR body); clean rerun of identical full command on identical clean committed tree passed **242/242 suites, 3550 pass / 0 fail / 2 pre-existing skips (exit 0)**.
- Four statuses: implemented **BUILT / FIXTURE_TESTED** (explicit UNSUPPORTED adapters; Huawei native capability UNVERIFIED); tested **local + exact-head CI green**; merged **YES (`4a75831c`)**; deployed **NO** (no TEST/LIVE/activation). Human-fetch follow-up for Wallet Kit console/terms and physical device rows belong to founder/human (`WN-11`/`WN-12`), never recorded by me.
- Next: **WN-10** app adoption (last unit in queue) — bootstrap `kuxf.wallet`/`kuxf.nfc` serving in five staff APIs per W436, staff app and Marketplace `apps/mobile` patient app entry points behind flags and capability matrix with in-app code preserved. Running `claims-check.sh` and narrow claims first, one PR in flight at a time, checking kx-test auto-deploy workflows before merges.
Checkpoint: repo mshall/kiorly-business-mobile | WN-07 merged `4a75831c` | CI clean on merge | next action WN-10 claims check and five bootstrap/entry PRs one at a time.
[creative-tools] n/a (no design work).
