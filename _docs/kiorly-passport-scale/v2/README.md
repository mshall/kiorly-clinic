# KIORLY_PASSPORT_NETWORK_02 (V2): manifest, qualification and handover (group g8)

V2 is a work package on the same Passport. It does not restart or duplicate SCALE_01, mint a second Passport, fork a patient app or add a calendar or ledger. Everything here is synthetic and AWS TEST only; nothing is a pilot or commercial result. Owner groups g1..g7 write `PROGRESS_g<n>.md` in this folder; g8 aggregates them read-only and never edits them.

| File | What | How produced |
|---|---|---|
| `MANIFEST.json`, `STATUS.md` | 28 sections, atomic rows, status and evidence per row | `npm run passport:v2:manifest` (reads `PROGRESS_g*.md`) |
| `CROSSWALK.md` | V2 section to SCALE_01 Part A to Part B | same |
| `INDEX.md` | where SDK docs, permission/QR policies, event contracts, mapping, search fixtures, mode transitions, runbooks, cost and capacity evidence live | same, from owner row evidence |
| `DEPLOY_TABLE.md` | PR, merge SHA, workflow run, deployed build id | same, from `deploy-table.json` |
| `ENTRY_MATRIX.md`, `QUALIFICATION.md` | six products x six cases, dataset tiers, suite A-G | `npm run passport:v2:qualify` |
| `SECOND_AGENT_CONTEXT.md` | read-only list of other merged Passport-path work on main | `node tools/passport-qualify/v2/context.mjs` |
| `RUNBOOKS.md`, `VERIFICATION.md`, `P2_BOUNDARIES.md`, `HANDOVER_AR_EG.md` | hand-written | review before relying on them |

Progress line format for owner groups (one per atomic row, latest line wins, `P<nn>-V2-R<mmm>`):
`P05-V2-R003 | BUILT | <path, url or sha> | <note>` or the full atomic table row with the status label last and evidence fourth from the end. Labels: BUILT, FIXTURE_TESTED, MERGED, DEPLOYED_TEST, VERIFIED_TEST, REVIEW_PENDING, BLOCKED, DEFERRED, UNVERIFIED (PLANNED and RUNNING are working states). MERGED and above without evidence are demoted to BUILT with a warning.

Row ids come from `tools/sections.mjs` (124 skeleton rows over 28 sections). A group may add rows with a new number in its own section; they are listed as unregistered and shown in the manifest, never silently dropped. Priorities: P0 sections 01-12, 23, 26; P1 sections 13-22, 24, 25, 27; section 28 is coordination; P2 items are specified, not built (`P2_BOUNDARIES.md`).
