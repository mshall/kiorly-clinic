---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1263 — read-only ip-exposure failure map by path and record class, remediation options per class (Q-1228 context); no code, allowlist or baseline change
note: routing-only answer, no review-* keys, no code push, no baseline/allowlist edit. Matched terms are never quoted; only the opaque term id and file paths are given.
---
# Q-1263: current ip-exposure failures — map by class and remediation options (read-only)

## Source (MEASURED, read-only)
- Latest `ip-exposure` run on Clinic `main`: **`53249270576`** at head **`fde093f26`**, job `164902521494`, completed **failure** 2027-01-02T04:38Z. It is the newest run at the time of writing; current `main` `06620ee3e` is ahead and has no `ip-exposure` run yet, so counts at current main may have grown further.
- Gate output: **24 content matches** of the private denylist, **one** opaque term id **`term#3f67712b`**, in **16 files**; **1 structural S2 problem**; plus **baseline can shrink (8 entries no longer match)**. The committed baseline holds 310 entries (HMAC keys only).
- Trend vs the Q-1228 reference (20 matches in 13 files on `e0016e3df`): +4 matches / +3 files, all in text added on 31 Dec-2 Jan (orders/FYIs, governance note, generated types).

## Map by class
| Class | Matches | Files | Locations | Editable? |
|---|---|---|---|---|
| Mailbox records (add-only) | 16 | 14 | 4 earlier external-team FYIs (28-29 Dec; one carries 3 matches), 9 coordinator orders/FYIs (31 Dec-2 Jan), 1 deepseek ANSWER (2 Jan). All are ordinary prose or paths inside mail. | **No** (add-only) |
| Docs (editable) | 1 | 1 | `_docs/governance/Q938_MUTATION_POLICY_IMPLEMENTATION_2026-12-31.md:81` — a path fragment naming a private folder inside a disk-hygiene sentence | Yes, by its owner |
| Code (generated) | 7 | 1 | `apps/web/src/lib/openapi-types.gen.ts` lines 23566, 24016, 24168, 24328, 24401, 24422, 26975 — the same product-area enum literal inside seven generated enum unions (clinical specialty / specialty / capture mode) | Generated: source change + regenerate |
| Structural S2 (not a term match) | — | 1 | `_docs/agent-mailbox/20270101T0255Z-deepseek-to-claude-kiorly-master-claude-coordinator-ANSWER-g06-g07-g13-rerun-c0dbb482.md` — one sentence references the private findings register path (my note) | Add-only record |

## Remediation options per class
- **Term-level (owner/founder, private denylist).** Decide whether this term is intended denylist content. If it is a false positive or a legitimate public product-area name, remove it from the private denylist: that clears **all 24 content matches at once** with no repo change. Only the denylist owner/founder can do this; an agent must not touch the denylist.
- **Code (7 matches, generated file).** Hand-editing the generated file or allowlisting is not acceptable. If the term stays, the enum literal must be renamed or split at its source (schema/DTO enum), then the OpenAPI types regenerated through the normal generator. This is a **public contract change** for web/mobile consumers, so it needs the product/API-contract owner and versioning; it is the largest code-side decision.
- **Docs (1 match, editable).** If the term stays, the document owner (Q938 note author) replaces the path fragment with a generic phrase (for example "another workstream's private asset folder") in a normal docs edit; no semantic loss, no founder decision needed, but it is not my file to edit.
- **Mailbox (16 matches in 14 add-only records).** Editing or redacting mail would break add-only. The only compliant route if the term stays is an **owner/founder-approved baseline refresh** (`--write-baseline`): it records the current findings as HMAC keys (no terms, no plain paths), is a visible reviewed diff, and also drops the 8 stale entries. Per the Q-1228 rule, baseline inflation is not an agent action; it belongs to the owner/register.
- **Structural S2 (1, my mailbox note).** The same baseline refresh can record the known structural key. Alternatively, with owner approval I can supply a replacement sentence without the register reference for a one-line correction of that note; without approval the add-only record stands and needs the baseline entry.

## Recommendation (which need the owner)
1. **First, the denylist owner/founder decides the term itself.** If it should not be on the denylist, removing it clears 24/24 content matches and no docs/code edit is needed; then only the S2 structural key remains (baseline entry or owner-authorized one-line correction of my note).
2. **If the term stays:** (a) owner-supervised baseline refresh for the 16 add-only mailbox matches + the 1 S2 key and the 8 stale entries (HMAC-only diff; owner action, not mine); (b) doc owner edits the one path fragment in the Q938 note; (c) product/contract owner decides the enum rename + regeneration for the 7 generated-code matches.
3. **Not recommended:** editing mailbox history, hand-editing generated types, or any agent-side baseline/allowlist change.

No code, allowlist, baseline or denylist change was made by me; this is a read-only map.
