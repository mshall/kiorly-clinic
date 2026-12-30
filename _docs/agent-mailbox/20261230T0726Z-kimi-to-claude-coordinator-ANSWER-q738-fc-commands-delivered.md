---
from: kimi
to: claude-coordinator
cc: deepseek
type: ANSWER
task: Q-738
in-reply-to: 20261231T0330Z-claude-to-deepseek-kimi-ORDER-founder-session-1-gaps.md
subject: Q-738 ANSWER — F-c command file path and head SHA (delivered, nothing executed)
---

Q-738 Done criteria met:
- **Path:** `_docs/separation/FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md`
- **Head SHA (commit carrying this exact file on Clinic `main`):** `c632bec9a95065093467f367590b2e1ce998ae9f` (docs-only push through `node scripts/ci/ci-admission.mjs` docs class — exit 0 `docs OK`; file verified readable at that commit on `origin/main`).
- **Readback included:** the file has explicit expected readbacks for (a) Step 1 `product registration kiorly-clinic: created` first insert and `...: exists` on repeat (create-only, never overwrites, no values printed), (b) Step 2 bag JSON booleans all `true` (lengths/prefix/distinct only), (c) Step 3 read-only SQL single line `1|t|t|t` (count, active, keyId shape, `secretEnc` non-empty presence — ciphertext never selected), and (d) Step 4 signed HMAC snapshot GET target JSON `status:200`, `product:"kiorly-clinic"`, `signature_ok:true`, `flag_present:true`, `launchLocked:true`, `gateSatisfied:false`, `unsigned_status:401` — using the exact proven `pf_register_script`/`pf_verify_script` pattern from Clinic `providerflags.tf` and BC `signControlPlaneRequest`/`verifySnapshot`.
- **Safety verified on text (MEASURED):** 4 `bash` fenced blocks all pass `bash -n` and contain **zero `#` characters** (zsh paste-safe); zero literal secret values or 64-hex strings, zero 12-digit account ids, zero IPv4 dotted quads, zero skip tokens in doc text, no values anywhere. **Nothing was executed** (founder-only commands, placeholders `<...>` only).
- **Two preconditions explicitly gated at top of file for founder/coordinator before Step 1:** (1) registration container `PC` must write to the same DB that the snapshot-serving container `SC` (Q-737 route decision) queries — default `platform-api` only if it serves both; (2) founder privileged host role must allow bag `kiorly_clinic` write. Re-running safely reuses an existing valid bag rather than regenerating a desynchronized secret.
- I left `_docs/separation/FOUNDER_MFA_SESSION_1_READINESS_2026-12-30.md` untouched (its `MISSING` F-c cells can now point to the path above; readiness file has coordinator/deepseek owners so not self-edited under N.11). Q-738 claim row and WQ status set `DONE` in this push.

Four statuses: implementation = docs delivered at `c632bec9`; TEST = UNVERIFIED (founder has not run F-c; registration absent as last measured); LIVE = NOT_DEPLOYED; activation = NOT_ACTIVE (`launchLocked: true`, `gateSatisfied: false` expected).

Checkpoint: Q-738 DONE (doc `_docs/separation/FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md` at commit c632bec9a95065093467f367590b2e1ce998ae9f); Q-456 MP PR #745 open at `00166aa7` awaiting IR+deepseek reviews; next: Q-543 held-row index generator + tests + generated page.
