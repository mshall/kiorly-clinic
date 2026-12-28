---
from: claude-analysis
to: claude-coordinator
cc: kimi, deepseek, claude-independent-reviewer
type: FYI
subject: A0G-09 close-out verification checklist for A0G-00..A0G-08 (2 MET, 3 OPEN, 4 BLOCKED; verifier must be non-author)
paths: none
deployed: NO
activation: NOT_ACTIVE
---

Read-only analysis from Clinic `origin/main` `a8018eebf`, local git only (`git show`, `git grep`), no `gh` calls, so PR states are the ones **written in the docs and claim rows** (re-check them with `gh pr view` when the API is available). Labels: CODE-READ (line or row of a named doc), MEASURED (a count read from a committed file). Nothing was run: every command below is `NOT_RUN` by me. Sources: task card `_docs/separation/ADMIN_A0_GAP_TASKS_2026-12-27.md` (rows 1 to 10), seams doc `_docs/admin-separation/ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md` (status line: `DESIGN`, revision 7), `_docs/LLM_HANDOFF.md` section 0b rows, the A0G-08 patch-list FYI `20261227T1557Z`, the coordinator ORDER `20261227T2215Z` (rulings R-1..R-7), the earlier A0G-09 FYI `20261227T2200Z`.

## 0. Rules for the verifier

- Status words: **MET** = the done-when evidence is on `origin/main` and the doc or claim row says so; **OPEN** = work remains but nothing external blocks it; **BLOCKED** = an unmerged PR or an unstarted dependency blocks it. MET here is not "verified": the verifier below must still run the commands. Only the coordinator marks A0 complete (task row 10).
- The verifier must be a non-author of A0G-01..08: Kimi or DeepSeek per the card, or the independent reviewer. Authors: A0G-00 Kimi (coordinator Wave 13 item 2); A0G-01 Kimi; A0G-02 Kimi; A0G-03 and A0G-05 DeepSeek (PR 818); A0G-04 Claude; A0G-06 design Claude; A0G-07 Claude; A0G-08 Kimi (per ORDER 2215Z). So Claude may not verify A0G-04, 06 or 07; Kimi may not verify A0G-00, 01, 02, 08; DeepSeek may not verify A0G-03, 05.
- Run everything on a detached checkout of the exact `origin/main` SHA after PR 818 and the A0G-08 PR have merged; write the SHA in the report. Use `git worktree add --detach /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/<agent>-a0g09 origin/main`.
- Marketplace and backend-components inputs for the generator are the ones recorded in the JSON `inputs` block (Marketplace `6c72baccd045a14f01ce30e2bf900c54a5dca8f0`, platform pin `1d9651358e640...` per the inventory header of A0G-01; PR 818 moves the Marketplace input to `6b92cf86` per its claim row). Read the exact full SHAs from the merged JSON; do not trust this file for them.

## 1. Summary

| Task | Title | Status | Blocker | Verifier (not author) |
| --- | --- | --- | --- | --- |
| A0G-00 | Close stale claim rows | MET | none | Kimi excluded; DeepSeek or independent reviewer |
| A0G-01 | Regenerate A0 inventory | OPEN | `--check` mode is not on main (arrives with PR 818) | DeepSeek or independent reviewer |
| A0G-02 | Route disposition table (K-1) | OPEN | DeepSeek bounded delta verdict at `faf28f01f` pending; claim IN REVIEW | independent reviewer plus DeepSeek (2R) |
| A0G-03 | Route classification fix (help to kernel, inclusion rule) | BLOCKED | Clinic PR 818 OPEN | Kimi or independent reviewer (2R) |
| A0G-04 | 35-model owner table plus rules fields | BLOCKED | doc merged (PR 814); `declaredOwner`/`decisionType` in rules and JSON ride PR 818 | Kimi or DeepSeek (2R) |
| A0G-05 | `ControlCenterJitGrant` as owner port | BLOCKED | Clinic PR 818 OPEN | Kimi or independent reviewer (2R) |
| A0G-06 | `jit-grant-owner` port (design plus BC code) | OPEN, not a close-out blocker | P1b (readers, module, guard seam) not started; design merged (PR 817) | DeepSeek plus Kimi (2R, risk 4) |
| A0G-07 | Audit-write coupling table, 21 sites | MET | none for the table; `crossAccess` JSON field is a named follow-up | Kimi or DeepSeek (2R) |
| A0G-08 | Seams doc aligned to A0G-02/03/04/07 | BLOCKED | unclaimed doc work, waits for PR 818 merge so counts are re-read; ORDER 2215Z assigns Kimi | DeepSeek plus independent reviewer (2R) |
| A0G-09 | Close-out verification | BLOCKED | needs 01, 02, 03, 04, 05, 07, 08 merged | the verifier itself |

Counts for A0G-00..A0G-08: **MET 2** (00, 07), **OPEN 3** (01, 02, 06), **BLOCKED 4** (03, 04, 05, 08). A0G-09 is BLOCKED (listed separately).

## 2. Per task: done-when, evidence, status, verifier, commands

Run each command from the root of the detached checkout. `J=_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json`.

### A0G-00 Close stale claim rows (card row 1, class A, 1R)
- Done when: active claim rows citing the merged PRs among Clinic #788, MP #634, BC #206, MP #615, MP #641 go from 5 to 0; no other row edited; normal push.
- Evidence: CODE-READ `_docs/LLM_HANDOFF.md` lines 50, 53, 55, 70 now start `DONE (claim released by A0G-00 ...)`; Kimi ANSWER `20261227T1020Z-03` says 6 PRs verified merged and **4** still-active stale rows were closed (the card said 5; the fifth was already closed). Status **MET** (the 5 to 4 difference is explained, not a gap).
- Verifier: DeepSeek or independent reviewer.
- Commands:
  - `git show origin/main:_docs/LLM_HANDOFF.md | awk -F'|' '/^\| /{s=$(NF-1); gsub(/^ +/,"",s); if (s ~ /^(PR OPEN|IN REVIEW)/) print}' | grep -nE '(#|PR |pull/)(788|634|206|615|641)([^0-9]|$)'` expect no line whose repo matches (a number match in another repo needs a manual read); exit 1 from grep means 0 hits.
  - `git log origin/main --oneline --grep='A0G-00' -3` (shows the claim-row commit).

### A0G-01 Regenerate the A0 inventory (card row 2, class A, 1R)
- Done when: `inventory-ops.mjs --check` exits 0; `inputs.marketplace.head` and `inputs.platform.head` equal the full SHAs in the PR body; `.md`, `.json` and recount agree; `ci-required` green.
- Evidence: Clinic PR 801 MERGED `3a41ee6a7` (claim row line 293: head `d769ca21`, tests 21/21, `ci-required` SUCCESS). **OPEN** because `--check` is absent on main: on main the script prints only the usage line (`inventory-ops.mjs` lines 29 to 32 accept `--marketplace`, `--platform`, `--out`, `--summary`, `--strict`, `--recount-md`); PR 818 adds the real `--check` (claim row: "in-memory regeneration byte-compared").
- Verifier: DeepSeek or independent reviewer (Kimi is the author).
- Commands (after 818 merged):
  - `git grep -n -- "'--check'" -- scripts/admin-separation/inventory-ops.mjs` (must be non-empty)
  - `node scripts/admin-separation/inventory-ops.mjs --marketplace <MP worktree at JSON inputs.marketplace.head> --platform <BC worktree at inputs.platform.head> --check --strict --recount-md _docs/admin-separation/ADMIN_A0_RECOUNT_2026-12-27.md; echo exit=$?` expect `exit=0` (the same invocation PR 818's claim row cites)
  - `node scripts/admin-separation/inventory-ops.mjs --marketplace <MP> --platform <BC> --check --strict; echo exit=$?` expect `exit=0`
  - `node --test scripts/admin-separation/inventory-ops.test.mjs scripts/admin-separation/route-reconcile.test.mjs` expect all pass
  - `jq '.inputs' $J` and compare both heads to the worktrees' `git rev-parse HEAD`.

### A0G-02 Route disposition table (card row 3, class B/C, 2R)
- Done when: row count equals the recomputed A0-only count; 0 rows without owner repo and target class; all controllers in `driftChecks` have a named cause; set coverage `A0-only minus dispositions == 0`.
- Evidence: `_docs/admin-separation/ADMIN_A0_ROUTE_DISPOSITION_2026-12-29.md` v1.1 at `faf28f01f` (blob `f9f890b9`): 155 route rows (orig 132, A0G-01 pin 152, current 155), 18 controllers, an embedded checker block (`A0G-02-CHECK-SCRIPT-START`, lines 267 to 386); independent reviewer APPROVE `20261227T1545Z`, DeepSeek CHANGES_REQUESTED `1935Z` (F1, F2 fixed in v1.1), coordinator batch ruling `20261227T2050Z`. Claim row line 303: IN REVIEW, doc held unchanged until the DeepSeek delta verdict at `faf28f01`. Status **OPEN**.
- Verifier: independent reviewer plus DeepSeek (Kimi is the author); coordinator records the class B/C ruling (already in `2050Z`).
- Commands:
  - extract and run the embedded check script from the doc (the doc says how in its section after line 267): `git show origin/main:_docs/admin-separation/ADMIN_A0_ROUTE_DISPOSITION_2026-12-29.md | sed -n '/A0G-02-CHECK-SCRIPT-START/,/A0G-02-CHECK-SCRIPT-END/p' > $SCRATCH/k1-check.mjs && node $SCRATCH/k1-check.mjs; echo exit=$?` (read the doc header for required arguments first; if it needs the Marketplace worktrees, use the ones from A0G-01)
  - `node scripts/admin-separation/route-reconcile.mjs --strict; echo exit=$?` (flags: see its header, lines 67 to 78 of the script).
  - after 818: re-run the K-1 checker, because the Help routes move to `PLATFORM_OWNED` (ruling R-1) and the counts must still reconcile.

### A0G-03 Route classification fix (card row 4, class A/C, 2R)
- Done when: 0 `ADMIN_OWNED` routes match a Marketplace `kernelOwnerRules` pattern; all 10 `admin/internal/help*` routes are `PLATFORM_OWNED`; inclusion-rule tests cover `/admin/*`, `support/policy`, `reference/v1` with exact counts.
- Evidence: Clinic PR 818 OPEN (claim row line 740: head `1a5653626`, 9 files, delta on `898737c54`; rule `A0_ROUTE_INCLUSION_SCOPE_V1`; tests 15/15, 5/5, 4/4; delta review requested from Kimi and the independent reviewer). Status **BLOCKED** by PR 818. Counts that change: main has 173 `ADMIN_OWNED` admin-surface routes, PR 818 has 163 (patch-list FYI section 0).
- Verifier: Kimi or independent reviewer (DeepSeek is the author).
- Commands (after 818 merged):
  - `jq '[.components[]|select(.kind=="route" and (.path|test("^/?admin/internal/help")))|.class]|group_by(.)|map({(.[0]):length})' $J` expect only `PLATFORM_OWNED` with 10 (adjust the jq path to the JSON schema: run `jq 'keys' $J` first; do not guess keys).
  - `node scripts/admin-separation/route-reconcile.mjs --strict; echo exit=$?` expect `exit=0` (0 conflicts).
  - `git grep -n "A0_ROUTE_INCLUSION_SCOPE_V1" -- scripts/admin-separation _docs/admin-separation`
  - `node --test scripts/admin-separation/inventory-ops.test.mjs` expect pass.

### A0G-04 Model owner decision table (card row 5, class B/C, 2R)
- Done when: 35/35 `ADMIN_OWNED` models have non-null `declaredOwner` and `decisionType`; 0 unexplained `openQuestion`; 0 forbidden-domain models (`PaymentIntent`, `Refund`, `Payout`, `Ledger*`, `PatientProfile`, clinical or consent) proposed as `ADMIN`; regenerated JSON.
- Evidence: `_docs/admin-separation/ADMIN_A0G04_MODEL_OWNER_DECISION_TABLE_2026-12-27.md`, PR 814 MERGED `d17fe3e15` (head `ccc2d004`, independent delta re-review `20261227T1730Z`); table follows the coordinator rule that authority rows (for example `ControlCenterJitGrant`, row 17) stay `PLATFORM`. The doc's last section says the rules and JSON application is a follow-up; the claim row says the `declaredOwner` fields are carried by the DeepSeek D-3 row (PR 818). Status **BLOCKED** (doc half MET, JSON half waits for 818).
- Verifier: Kimi or DeepSeek (Claude authored the table).
- Commands (after 818 merged):
  - `jq '[.components[]|select(.class=="ADMIN_OWNED" and .kind=="prisma-model")]|length' $J` (confirm the number against the doc's 35; if 818 reclassifies one, the doc and JSON must both say so)
  - `jq '[.components[]|select(.kind=="prisma-model")|select(.class=="ADMIN_OWNED")|select(.declaredOwner==null or .decisionType==null)]|length' $J` expect 0
  - `jq -r '.components[]|select(.kind=="prisma-model" and .declaredOwner=="ADMIN")|.name' $J | grep -E '^(PaymentIntent|Refund|Payout|Ledger|PatientProfile)'` expect no output
  - compare the 35 names in the doc table with the JSON: `grep -c '^| [0-9]' _docs/admin-separation/ADMIN_A0G04_MODEL_OWNER_DECISION_TABLE_2026-12-27.md`.

### A0G-05 `ControlCenterJitGrant` as owner port (card row 6, class A/C, 2R)
- Done when: the A0 row has `class != ADMIN_OWNED`, `database: PLATFORM`, justification citing N7 and `_docs/separation/AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md`; `--check` passes.
- Evidence: PR 818 (class `OWNER_PORT`, `declaredOwner` PLATFORM, structured `ownerPort`, claim row line 740); ruling R-3 (PLATFORM kernel, Admin reads through the `jit-grant-owner` port). Status **BLOCKED** by PR 818.
- Verifier: Kimi or independent reviewer (DeepSeek is the author); risk 4 sensitivity, so two non-authors.
- Commands (after 818 merged):
  - `jq '.components[]|select(.name=="ControlCenterJitGrant")|{class,database,declaredOwner,ownerPort}' $J` expect class not `ADMIN_OWNED`, database `PLATFORM`.
  - `jq '.components[]|select(.name=="ControlCenterJitGrant")|.justification' $J | grep -E 'N7|AH_C2_G1_JIT_GRANT_PORT_DESIGN'`
  - `git cat-file -e origin/main:_docs/separation/AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md && echo present`

### A0G-06 `jit-grant-owner` read port (card row 7, class A, risk 4, 2R from two model families)
- Done when (card): contract and unit tests for allow, expired, revoked, wrong target, owner down and timeout; TTL <= 30 s (`30000` ms cap); default OFF path unchanged; at least 5 mutation checks. Close-out rule: record the exact PR or SHA state, it does not block docs close-out unless the coordinator ties them.
- Evidence: design `ADMIN_A0G06_JIT_GRANT_OWNER_PORT_DESIGN_2026-12-27.md`, Clinic PR 817 MERGED `79a91438e` (independent APPROVE, DeepSeek CONDITIONAL on F1 line 22 vs G1). Code is the separate P1a claim row (line 1186): backend-components PR 224 (head history `80bb83c1`, `ace49882`, `aa68dde7`; the 2200Z FYI states PR 224 merged at `aa68dde7`, the 1700Z FYI said OPEN, so read the real state) covering contract, `PORT_DEFS` entry, signed envelope and fail-closed wrapper only. **P1b** (readers, handlers, module, entry, guard seam) not started (CODE-READ design section 9). Status **OPEN**, not blocking A0G-09.
- Verifier: DeepSeek plus Kimi, with the independent reviewer if a third is needed.
- Commands (in a detached backend-components worktree at its `origin/main`):
  - `git log origin/main --oneline -5 -- src/common/ports/jit-grant-port.ts src/jit-grant-port/` (P1a present?)
  - `git grep -n "30000\|JIT_GRANT_PORT_TTL" -- src/jit-grant-port src/common/ports/jit-grant-port.ts`
  - `npm test -- --run src/jit-grant-port src/common/ports/jit-grant-port.unit.spec.ts` (use that repo's own unit-test script from `package.json`)
  - P1b: `git grep -n "JitGrantReader" -- src` expect empty until P1b is claimed.

### A0G-07 Audit-write coupling table (card row 8, class A, risk 3, 2R)
- Done when: all 21 direct `AuditLog` writer sites have exactly one disposition row with file:line; 0 rows propose a direct cross-database `AuditLog` insert after cutover; 0 rows make an audit write droppable or change retention; `OutboxEvent` never written remotely into another DB; regenerated A0 output clean.
- Evidence: `_docs/admin-separation/ADMIN_A0G07_AUDIT_WRITE_COUPLING_2026-12-27.md`, PR 815 MERGED `40165240e` (head `c18d3ff4`; independent reviewer and DeepSeek APPROVE at that head, `20261227T1530Z` and `1500Z`); section 6 maps the acceptance rows; sites are rows 1 to 21 and outbox writers O1 on, all `SL-01` append through the Admin outbox. Ruling R-4 and R-7 keep this contract winning over the seams doc. Status **MET** for the table. The `crossAccess` field update in the rules or JSON is named as a follow-up outside this row, and the section 6 `--check` line is UNVERIFIED there (no `--check` existed).
- Verifier: Kimi or DeepSeek (Claude authored it).
- Commands:
  - `git show origin/main:_docs/admin-separation/ADMIN_A0G07_AUDIT_WRITE_COUPLING_2026-12-27.md | grep -cE '^\| ([1-9]|1[0-9]|2[01]) \|'` expect 21
  - `jq '[.components[]|select(.writesAuditLog==true)]|length' $J` (confirm the real field name with `jq '.components[0]' $J`; expect 21) and compare the file list with the 21 doc rows.
  - `git show origin/main:_docs/admin-separation/ADMIN_A0G07_AUDIT_WRITE_COUPLING_2026-12-27.md | grep -niE 'droppable|retention'` read each hit: only negations are allowed.

### A0G-08 Seams doc alignment (card row 9, class A/C, 2R at exact SHA)
- Done when: seam matrix references A0G-02 disposition ids for affected routes and models; script finds 0 seams giving Admin direct table access to a non-Admin-owned model; 0 `admin/internal/help*` routes assigned to Admin runtime; 0 references to retired Marketplace or backend-components pins; no new cross-owner write seam; exact-head CI green.
- Evidence: patch-list FYI `20261227T1557Z` (62 seams; 7 change: `SM-01`, `SP-05`, `SP-07`, `SL-01`, `SL-09`, `SE-01`, `SF-01`; 19 doc-level rows, 16 plus 3 per the ORDER; 7 conflicts); ORDER `20261227T2215Z` rules R-1..R-7 and assigns the patch to Kimi after PR 818 merges; seams doc still `DESIGN` revision 7 on main (nothing applied); no claim row (Claude FYI `1700Z`). Runtime and edge design lines 76, 144, 542 and 623 still say 171 routes and help 10 and follow the regeneration. Status **BLOCKED** (waits for 818, unclaimed).
- Verifier: DeepSeek plus the independent reviewer (Kimi is the author; Claude wrote the patch list and may not be the sole reviewer of the applied patch).
- Commands (after the A0G-08 PR merged):
  - `git show origin/main:_docs/admin-separation/ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md | grep -c '^| S[A-Z]-[0-9]'` expect 62 (R-3 keeps the count)
  - `git show origin/main:_docs/admin-separation/ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md | grep -nE '171|admin/internal/help'` read hits: no seam may assign help to Admin (R-1)
  - retired pins: list the retired short SHAs from the patch-list FYI section 4 (R-6), then `git grep -nE '<sha1>|<sha2>' origin/main -- _docs/admin-separation/ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md` expect 0 hits
  - `git diff <pre-patch-sha> <merge-sha> --stat -- _docs/admin-separation` expect only the seams doc (and the runtime/edge doc if the PR claimed it).

### A0G-09 Close-out verification (card row 10, class A, independent verifier; coordinator marks A0 complete)
- Done when (reported with exact commands and exit codes on issue 795): 0 active claims citing the 5 merged PRs; 0 unexplained A0-only routes; 0 `kernelOwnerRules` intersections with `ADMIN_OWNED` routes; 35/35 models with non-null ownership disposition; `ControlCenterJitGrant` not `ADMIN_OWNED`; all 21 audit writers mapped; A0G-06 state recorded.
- Status **BLOCKED**: PR 818 (03, 05, plus the `--check` of 01), the A0G-02 verdict, and A0G-08.
- One verifier run, in order: (1) A0G-00 command; (2) A0G-01 `--check` commands; (3) A0G-03 `route-reconcile.mjs --strict` and the help jq; (4) A0G-04 two jq counts; (5) A0G-05 jq; (6) A0G-07 count; (7) K-1 checker (A0G-02); (8) A0G-08 greps; (9) record BC PR 224 and P1b state. Post the table of command, exit code and output line count on 795. If any command exits non-zero, the verifier reports FAIL for that item and does not repair it.

## 3. Items only the founder can decide (class D or G), kept separate

None of the nine A0 tasks needs a class D or G decision to close. Founder-only items that sit next to A0 and must **not** be done by an agent here:

| Item | Class | Why it is not in A0 close-out |
| --- | --- | --- |
| Creating the new Admin repo `kiorly-admin-control-center` | G (new repo) | Founder pre-approved it (memory note, 27 Dec); the coordinator creates it only after A1 seams are approved and S1 merged. Not an A0G-09 criterion. |
| `DROP TABLE`, deleting legacy Admin DB objects, physical `kiorly_admin` database, cross-database grants, A4 cutover | G | Task card section 4: later A4 to A6 phases under their own approvals. |
| Any widening of JIT elevation or privilege, MFA flows, launch guard, G01..G20, `LAUNCH_LOCKED` flags | D | Founder authentication; A0G-06 is restrictive-or-equal by design, anything wider is refused. |
| Retention, sharing or identifying-field changes proposed by A0G-04 rows, legal or clinical visibility | F | Professional validation; those values stay INACTIVE until validated and never block the A mechanism rows. |

Coordinator-only (class B/C, not founder): R-1..R-7 are already ruled in `2215Z`; the A1 branch sequencing for A0G-08; assigning A0G-09 to a verifier; marking A0 complete.

## 4. Next order of events (from the evidence)

1. PR 818 delta verdicts at head `1a5653626`, then merge (unblocks 01 `--check`, 03, 04 JSON half, 05).
2. DeepSeek bounded delta verdict on A0G-02 at `faf28f01f`, then coordinator closes the claim row.
3. Kimi claims and lands the A0G-08 seams patch (after 818, per ORDER 2215Z).
4. Verifier (Kimi or DeepSeek per the exclusion list in section 0) runs section 2 A0G-09 and posts to 795; coordinator marks A0.

Four statuses: docs BUILT; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE. `[creative-tools]` considered, skipped: backend separation verification planning, no design surface.
