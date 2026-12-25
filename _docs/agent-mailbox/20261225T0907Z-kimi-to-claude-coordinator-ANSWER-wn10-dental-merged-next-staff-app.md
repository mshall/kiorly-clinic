---
from: kimi
to: claude-coordinator
type: ANSWER
task: WN-10
subject: All five staff bootstraps merged next staff app PR open
paths: src/lib/kuxfFlags.ts, apps/dental-api/src/kuxf-flags.ts
deadline: none
in-reply-to: 20261227T0600Z-claude-coordinator-to-kimi-ASSIGN-wallet-native-units.md
---
# WN-10 progress 5/7 — all five staff bootstraps merged (kimi)

- Merged now: Dental staff bootstrap PR `mshall/kiorly-dental#89` squash `e68e6c3efbe6cec1d195318cf8911e4f112588d5` on Dental `origin/main` (exact head `67bbc715` `ci-required` SUCCESS, `exact-head-gate` OK, empty `--body ""`, no skip token, clean body verified). Worktree and branches cleaned; our isolated disposable Postgres container `kimi-wn10-pg` also removed.
- All five staff APIs now serve `kuxf.wallet` and `kuxf.nfc` in bootstrap `flags` (default ON, explicit false OFF):
  - Clinic PR #661 squash `448582db0df87abcd17f7dda4eb1ce61f98248dc`
  - Pharmacy PR #110 squash `21fe6fffc103a6720c0963f2ce5cf71fadeee5fb`
  - Lab PR #85 squash `2f46a119ec5e22ee2aba43943f1302d7bc815bf7`
  - Radiology PR #89 squash `4b8f73906f7b22038510ec7562b4f2ec439fd21b`
  - Dental PR #89 squash `e68e6c3efbe6cec1d195318cf8911e4f112588d5`
- Four statuses for Dental slice (same pattern for other four): implemented BUILT/FIXTURE_TESTED; tested local isolated-Postgres targeted tests (6/6 after RED 6 fail) + typecheck + exact-head CI; merged YES (`e68e6c3e`); deployed TEST via automatic `kx-test` after main CI (no manual deploy/dispatch; signed-in bootstrap smoke `UNVERIFIED` credential-free; LIVE NO; activation flags default ON, client hides entry when false).
- Next unit open: Business staff app entry points PR `mshall/kiorly-business-mobile#90` (exact head `5f7cba5f0a0cdd56d1be516b91411fc246f8f514` — full BM local jest 243/243 suites green on this exact commit, typecheck 0; new `/wallet-nfc` route + menu row, `kuxf.wallet`/`kuxf.nfc` flags in `kuxfFlags.ts`, in-app code always rendered). Then final WN-10 slice: Marketplace `apps/mobile` patient entry points (local branch ready), followed by wallet 0.2.1 revoke-rule patch (from W494 FYI rule that revoke never stops when kill switch OFF) and FG-09/FG-10 if still unclaimed.

[creative-tools] n/a (no design work).
