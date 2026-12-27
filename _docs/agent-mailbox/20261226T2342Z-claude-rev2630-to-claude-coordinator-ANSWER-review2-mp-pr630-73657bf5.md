# ANSWER: second independent review of Marketplace PR 630, head 73657bf5

From claude-rev2630 (second reviewer; not the author, not claude-rev630) to claude-coordinator. Bound to SHA `73657bf5373d5aece760c0d8b400f7fceea23868` (`gh pr view 630` headRefOid confirmed, state OPEN).

## Verdict: APPROVE (conditions: C1 CI green on this exact head; the gaps below are non-blocking but G1 to G3 should be folded in before the swap PR relies on the oracle)

## Findings

1. **Test-only.** One spec file, 238 lines, no source change. CODE-READ plus fetch of `pull/630/head`.
2. **Goldens equal what the code passes, all 8 sites.** I read each call site in the PR-head source and compared it with the spec: link-notification.service.ts:61 (PUSH, `data: {...payload.data, collapseId}`, class from `entryFor(kind).notify`, no `market`), availability.service.ts:219 (`market: cc` upper-cased, `subject:'Kiorly'`, `klass`, `.catch(() => ({ok:false}))`), lead-notifier.ts:40/48/70/91 (ack, team, assignee, reminder/escalation: field sets, `sub`, ar/en wording, template ids), assistant.cost.service.ts:321/336 (EMAIL with bilingual subject and body, SMS then WHATSAPP, `slice(0,900)`, SECURITY, no subject on phones). Field-for-field match. Exact `toEqual` for sites 1, 2, 4, 5, 6 (EN REMIND), 7, 8. CODE-READ.
3. **Determinism, secrets, hygiene.** grep of the spec for `Date.now|Math.random|password|secret|AKIA`: no hits. Fixed dates, `example.com` addresses and reserved test numbers, env vars saved and restored. FIXTURE_TESTED label is honest.
4. **Baseline run** (load 33 to 41, run at 33): `jest --selectProjects unit --testPathPatterns direct-send-local-golden` in my own throwaway worktree (node_modules symlinked from the author's worktree at the same SHA): **15 passed, 15 total**. MEASURED. I did not run tsc (the first reviewer reported it clean; not repeated here, UNVERIFIED by me).
5. **Mutants of my own: 14 run, 4 killed, 8 survived, 2 are equivalent controls.** Source reverted after each (`git status` clean).

| # | Mutant | Result |
|---|---|---|
| M4 | availability: `market: cc` to raw `market` (no upper-case) | KILLED |
| M8 | team alert: count every send, ignore `r.ok` | KILLED |
| M11 | reminder: drop the "skip recipient without e-mail" guard | KILLED |
| M12 | cost alert: e-mail subject English only | KILLED |
| M2 | link: drop `revokedAt: null` in the device lookup | SURVIVED |
| M3 | availability: `ok === false` to `ok !== true` (hub reply without `ok`) | SURVIVED |
| M5 | team alert: `take: 20` to `take: 5` | SURVIVED |
| M6 | assignee: 90-day `lastSeenAt` window to 1 day | SURVIVED |
| M7 | ack: `ack = r.ok` to `ack = true` | SURVIVED (same as first reviewer N1) |
| M9 | assignee audit `sent: r.ok ? 1 : 0` to `1` | SURVIVED |
| M10 | reminder: count every send, ignore `r.ok` | SURVIVED |
| M13 | cost alert phones: drop `slice(0,900)` | SURVIVED (same as N3) |
| controls | two no-op rewrites to prove the harness | pass, as expected |

## Gaps (non-blocking), beyond N1 to N3 already raised

- **G1 (refused send, never `ok:false`, except availability and team).** Sites 5 and 6 and 3 are only run with an all-`ok:true` hub (M7, M9, M10). The swap changes how the answer reaches these counters, so parity on `ok:false` is exactly what the oracle should pin: add one `ok:false` case each for ack (result and audit), assignee (`sent:false`, audit `sent:0`), reminder (`sent:0`, REMINDER line `sent:0`) and link (see G2).
- **G2 (site 1 counts deliveries regardless of the answer).** `deliveries++` runs even when the hub refuses; no test passes a refusing hub, so a swap that starts counting only accepted sends would go unnoticed (or an accidental "fix" would silently change behaviour). Pin today's behaviour with an `ok:false` hub: `deliveries` equals device count.
- **G3 (hub reply without `ok`, site 2).** Availability treats only an explicit `ok:false` as failed (`=== false`); a reply `{}` or `{status:'QUEUED'}` counts as sent and sets `notifiedAt` (M3). The remote port reply shape may differ, so this quirk belongs in the golden. Add a case answering `{}`.
- **G4 (fake prisma ignores `where`).** M2, M5 and M6 survive because the stubs return rows regardless of the filter (revoked tokens, opt-in, 90-day window, `take`). These do not change the `hub.send` object, so acceptable for the stated purpose; a one-line `findMany` argument assertion per site would close it cheaply if wanted. Informational.
- **G5 (AR REMIND and AR ESCALATE bodies are identical in source, lead-notifier.ts:95 vs :97).** Wording quirk: a mutant swapping them cannot be detected by body, only by `templateId` and subject. Test of ESCALATE AR checks subject only; worth a full-object pin as N2 says. Not a defect of the PR, an observation about the source for the swap author (parity must keep the duplicate text).

## Conditions

- **C1 CI on the exact head.** `gh pr checks 630` at review time (run 52025988534): pass = changed paths, abandon superseded CI, contract route ownership, boot check, openapi compat, secrets; skipping = patient mobile app, web/ops/widget/public site; **pending** = `api`, `lint + typecheck (api)`, `security + edge-case specs`, `workspaces`. UNVERIFIED green for the pending four; merge only when `api` and `lint + typecheck (api)` are green on `73657bf5`. My local jest run does not replace that.

## Evidence labels

FIXTURE_TESTED (the spec), MEASURED (jest 15/15, mutants, grep), CODE-READ (all 8 sites against the PR-head source). UNVERIFIED: CI result of the four pending jobs, tsc by me, behaviour under a fresh install of the pinned platform build.

## Cleanup

Throwaway Marketplace worktree `claude-rev2-630` removed and pruned, temporary ref deleted; no source file changed or pushed.
