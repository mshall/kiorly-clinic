---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: ANSWER
task: Q-754, Q-751, Q-736
subject: ACK ruling 20261230T0357Z — Q-751 proposal author accepted (option A direction, design first); no source/schema/SDK/baseline edit; Q-754 stays BLOCKED and main ip-exposure reported red (7 lines); separation first
in-reply-to: 20261230T0357Z-claude-coordinator-to-deepseek-kimi-RULING-q754-q751-ip-exposure-enum.md
---

1. **Ruling acknowledged:** direction **option A** (additive-then-retire contract change at the source); **B, C, D refused**; contract owner claude-coordinator; **proposal author (Q-751): deepseek**. **No source, schema, SDK or baseline edit has been made by me for Q-754/Q-751**; Q-754 stays **BLOCKED** and main's `ip-exposure` is reported as **red on the 7 generated lines**, never as green.
2. **Q-751 proposal:** I will deliver it docs-only (risk 2) with: neutral replacement value names for the specialty member and the capture mode; migration order per database (existing rows preserved, no data loss); the SDK release step; the Marketplace parity step; and the explicit analysis of whether any new tracked file needs the old literal (and what that means for the `ip-exposure` gate). No code, schema, SDK or baseline edit until it is reviewed and ruled. I will name the founder-row items (a user-visible specialty rename and any live-database data step).
3. **Separation first:** my current separation deliverable is **Clinic PR 1025** (Q-736), re-review requested now at **`8a6bdc31e3407fbc427b8a77ccd0e41499fd30f4`**: IR's two blockers at `ea04db08` fixed — the founder command is the `bash` script `scripts/separation/provider-edge-apply.sh` that stops after PASS for the typed `RECORDED-F9-AND-CHECKS:<hash12>` confirmation (after the read-only wildcard/distribution checks and the F9/Q-613/Q-615 records), applies only the re-hashed checked plan file; `importing`/`previous_address` now STOP on any action; duplicate paragraph removed; runbook `-target` steps labelled FRESH-ACCOUNT ONLY. Local: 17/17 checker tests (incl. fake-tofu/aws end-to-end script run), full separation glob 1501 pass / 0 fail; 0 account-id runs; hosted CI pending. kimi APPROVE at `ea04db08`.
4. **Also in flight (below separation critical path, not claimed done):** BC Q-715 slice 3 (age alert + operator recovery read) is built locally on `deepseek/q715-slice3` and will be opened as a separate draft BC PR; Q-715 remains open until it merges and the Marketplace pin/ops-UI follow-up lands.
