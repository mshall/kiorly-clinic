# PROGRESS v3 g1 (Claude V3 group 1: sections 01, 03, 04)

Branch `claude/v3-g1` (Clinic worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinics-management/claude-v3-g1`; marketplace worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/claude-v3-g1`). Migration prefix 202712191xxxxx (none used; no schema change). Unreleased. Evidence labels only.

STATUS_BLOCK v1: g1 | 01 DONE(docs) | 03 DONE(ADR proposed) | 04 DONE(design + static baseline), device baseline UNVERIFIED | next: owner review of ADR, device baseline run.

Columns: ID | parent | actor | pre | risk | expected | existing | delta | paths | deps | test | persisted result | actual | evidence | owner | rollback | status

| ID | Parent | Actor | Pre | Risk | Expected | Existing | Delta | Source paths | Deps | Test | Persisted | Actual | Evidence | Owner | Rollback | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| P01-V3-R001 | V3 01 | coordinator | V2 handover merged | wrong dependency state | V2 done verified from Git | Clinic a1a7cbbb; mkt 64b75178 TEST; Clinic bd41b76c TEST | none | `_docs/kiorly-passport-scale/v2/HANDOVER_AR_EG.md`, `DEPLOY_TABLE.md` | V2 g1..g8 | git log, gh pr list | none | 0 passport PRs open; handover refreshed | Git read | g1 | n/a | VERIFIED (source), no re-run of V2 qualification |
| P01-V3-R002 | V3 01 | g1 | open V2 items | hidden blocker | open items listed with owners | R007 BLOCKED (MFA founder gate), R009, R005 (g1), R009, R008 (g4); no hosted journeys | none | v2 PROGRESS files | founder | n/a | none | none block V3 engineering | doc | g1 | n/a | BLOCKED rows carried, not blocking |
| P01-V3-R003 | V3 01 | g1 | single owner | duplicate execution | one lease, own worktrees | claims row added; worktrees claude-v3-g1 (Clinic, marketplace) | claims row | `_docs/LLM_HANDOFF.md` 0b | none | n/a | claims row | done | git | g1 | remove row | BUILT |
| P03-V3-R001 | V3 03 | g1 | repos readable | wrong consolidation case | inventory of real repos, ids, flavors, links, push, storage, analytics | marketplace `apps/mobile` is the patient app (`com.kiorly.app`), already hosts Passport; business app separate; passport-ui is web | ADR | `ADR-V3-01...md` | none | source read; tsc + jest | none | tsc 0; jest 65 suites 505 pass 1 skip | local run | g1 | revert doc | FIXTURE_TESTED (local), store facts UNVERIFIED |
| P03-V3-R002 | V3 03 | g1 | inventory | irreversible listing choice | decision A (extend in place), identifiers kept | no second published app found | decision + rules | ADR sections 4, 5 | owner review | n/a | none | proposed | doc | founder/coordinator | revert doc | REVIEW_PENDING |
| P03-V3-R003 | V3 03 | brand-purge owner | decision | breaking registered redirects | additive cutover plan for legacy-brand scheme, client id, link host, channel id | values still legacy in `app.json`, `eas.json`, `config/link-hosts.default.json` | none by g1 | those files | purge owner | n/a | none | mailbox REQUEST sent | doc | purge owner + coordinator | n/a | DEFERRED (owner decision) |
| P03-V3-R004 | V3 03 | founder | store accounts | unverifiable history | store history, installed population, Apple team id, Play SHA-256 | none in repo | none | `kiorly-account/config/app-links/*` placeholders | founder | n/a | none | not accessible | n/a | founder | n/a | UNVERIFIED / BLOCKED (NEEDS_HUMAN) |
| P04-V3-R001 | V3 04 | g1 | ADR | duplicate authority | thin shell and module interfaces documented | no registry; Explore is a permanent tab | contract doc | `MOBILE_ARCHITECTURE_V3.md` sections 2-4 | g2, g3, g4, g5 | review | none | published for other groups | doc | g1 | revert doc | BUILT (design; no code) |
| P04-V3-R002 | V3 04 | g1 | measurable build | regression unnoticed | static baseline and budget with a repeatable script | none | `perf/measure.mjs`, `perf/budget.json` | marketplace `apps/mobile/perf/` | none | `node perf/measure.mjs --platform both` passes twice with identical bytes | none | Hermes 4,794,268 / 4,795,732 B; assets 2.99 MB; modules 1,740 / 1,743 | local run | g1 | revert PR | FIXTURE_TESTED |
| P04-V3-R003 | V3 04 | g1 or device owner | native build on device/simulator | start-time regressions invisible | cold/warm start, memory, network baseline | none | protocol written | `MOBILE_ARCHITECTURE_V3.md` section 5 | native build | protocol | none | not run (no native build in this session) | n/a | g1 | n/a | UNVERIFIED |
| P04-V3-R004 | V3 04 | g1 | after g2/g3 merge | budget not enforced | CI step runs measure script | not wired | one workflow line | marketplace workflow | g2, g3 merged | CI | none | deferred to avoid workflow collision | n/a | g1 | remove step | DEFERRED |

Resumable checkpoint: Clinic branch `claude/v3-g1`, marketplace branch `claude/v3-g1`. Next commands: `gh pr checks <n> --repo mshall/kiorly-marketplace`, merge on green, then `gh pr merge` Clinic docs PR (squash, `[skip ci]` in title). Private findings: none recorded (no security finding raised).

## Parseable rows (short form read by the V3 manifest)
P01-V3-R001 | VERIFIED | Git: Clinic a1a7cbbb, marketplace TEST 64b75178, Clinic TEST bd41b76c, 0 passport PRs open | V2 DONE; V2 qualification not re-run
P01-V3-R002 | BLOCKED | v2 PROGRESS_g1/g4/g5 | inherited: R007 (founder MFA gate), P26-R009, P21-R005, P11-R009, P12-R008; none block V3 engineering
P01-V3-R003 | BUILT | claims row in LLM_HANDOFF 0b, worktrees claude-v3-g1 | single-owner lease
P03-V3-R001 | FIXTURE_TESTED | ADR-V3-01 inventory; tsc 0; jest 65 suites 505 pass | store facts UNVERIFIED
P03-V3-R002 | REVIEW_PENDING | ADR-V3-01 decision A, identifiers kept | owner review
P03-V3-R003 | DEFERRED | legacy-brand scheme, client id, link host cutover | owner decision, mailbox REQUEST
P03-V3-R004 | UNVERIFIED | store history, installed population, Apple team id, Play SHA-256 | founder, NEEDS_HUMAN
P04-V3-R001 | BUILT | MOBILE_ARCHITECTURE_V3.md | design contract, no code
P04-V3-R002 | FIXTURE_TESTED | marketplace apps/mobile/perf/measure.mjs, budget.json | Hermes 4,794,268 B android, 4,795,732 B ios
P04-V3-R003 | UNVERIFIED | no native build run | cold/warm start, memory, network baseline pending
P04-V3-R004 | DEFERRED | CI hook for perf budget | after g2/g3 merge
