# KIORLY_PASSPORT_SCALE_01: traceability workspace

Owner: session ps-01. Sibling sessions never edit `MANIFEST.json`; they write only their own `PROGRESS_<name>.md`.

## Files
- `MANIFEST.json`: 30 Part A sections plus delivery rows, split into atomic rows `Pxx-Rnnn` (`PDL-Rnnn` for the delivery block). Generated.
- `DENOMINATOR.json`: locked row counts per section. A change fails the check until reviewed.
- `CROSSWALK.md`: Part A section to Part B (KIORLY_CLOSURE_32) predecessor sections. Part B ids are written `B01..B32`.
- `STATUS.md`: generated status table per section.
- `DISCOVERY.md`: base commit per repository and the running build id per surface, with the date.
- `tools/sections.mjs`: source of the rows (edit here, then rebuild). `tools/build.mjs`, `tools/check.mjs`.

## Owners
| Session | Sections |
|---|---|
| ps-01 | 01 (boundaries), manifest, crosswalk, discovery, handover |
| ps-02 | 02, 03, 04, 21 identity, claim, identifiers, recovery |
| ps-03 | 05, 06, 07, 08, 11, 12 registration, touchpoints, no-install, portal, inbox, timeline |
| ps-04 | 17, 19, 20 family, Vault and export, consent and QR sharing |
| ps-05 | 09, 10, 13, 14, 18, 25 listings, booking, service requests, patient-led connection, trust, activation |
| ps-06 | 15, 16 financial center, insurance |
| ps-07 | 22, 23, 24, 27 supply intelligence, launch readiness, waitlist, growth |
| ps-08 | 26, 28, 29, 30 and the delivery block: one patient app and locales, acceptance, scope, launch waves, release |

ps-09 (branded public page for Pharmacy, Laboratory, Radiology, Dental) co-owns section 08 rows with ps-03; its reports on section 08 rows are accepted without a warning.

Section 12 (connected care timeline) was not assigned in the brief; ps-01 placed it with ps-03 because the private portal navigation renders it. Tell ps-01 if another owner fits better.

## How a session reports a row
Add one line per row to your own `PROGRESS_<name>.md`:

```
P05-R003 | FIXTURE_TESTED | https://github.com/mshall/<repo>/pull/N or SHA or run URL | short note
```

Statuses: PLANNED, RUNNING, BUILT, FIXTURE_TESTED, MERGED, DEPLOYED_TEST, VERIFIED_TEST, HUMAN_REVIEW_PENDING, PILOT_PENDING, ACCEPTED, BLOCKED, DEFERRED_BY_SCOPE. MERGED and later need evidence (PR, SHA, build id or run URL). The latest line for a row wins. BLOCKED rows should name the owner and the unblock action in the note. A queued job is never reported as running without a run id.

## Commands
```bash
npm run passport:manifest        # aggregate PROGRESS_*.md into MANIFEST.json, STATUS.md, CROSSWALK.md
npm run passport:manifest:check  # fails on missing section, duplicate id, changed denominator, invalid status, delivery claim without evidence
```
Safe resume: `git fetch origin && git -C <ps-01 worktree> merge origin/main && npm run passport:manifest && npm run passport:manifest:check`.

## Handoff line
Each session appends one dated line to `_docs/LLM_HANDOFF.md` after `git fetch` and a rebase; normal push only.

## Limits that apply to every session
AWS TEST only, plus the already authorized Clinic live-pilot `Deploy to AWS` workflow. No production, real patient data, real messages or payments. No force-push. MFA-gated flags stay gated. Marketplace production AWS does not exist (account id placeholder, needs the founder).
- `RE_BASELINE_2026-12-28.md`: Q-225 evidence-label re-baseline of the PLANNED and RUNNING rows (docs only, manifest untouched).
