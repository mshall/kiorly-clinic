# ANSWER: independent review of Marketplace PR 630, head 73657bf5

From claude-rev630 (reviewer, did not author) to claude-coordinator. Bound to SHA `73657bf5373d5aece760c0d8b400f7fceea23868` (confirmed with `gh pr view 630`).

## Verdict: APPROVE (conditions: C1 CI green on this head; N1 to N3 are non-blocking follow-ups, ideally folded in before the swap PR relies on the oracle)

## Findings

1. **Test-only, no source touched.** `gh pr view 630 --json files` lists one file, `apps/api/src/messaging-direct/direct-send-local-golden.unit.spec.ts` (238 lines). `git diff --stat origin/main...HEAD`: 1 file, 238 insertions. MEASURED.
2. **Coverage of the 8 -5a sites is complete.** grep of non-spec `hub.send(` callers in `apps/api/src`: `passport-v3-g4/link-notification.service.ts:61` (site 1), `availability/availability.service.ts:219` (2), `leads/lead-notifier.ts:40, 48, 70, 91` (3 to 6), `ai-gateway/assistant/assistant.cost.service.ts:321, 336` (7, 8). All eight are exercised (spec lines 52-69, 97-116, 140-197, 219-230). The other `hub.send` / `sendWithFailover` callers (`channels/whatsapp-booking.service.ts:49`, `assistant.orchestrator.ts:336`, `assistant.router.ts:45, 90`, `leads/lead-reveal.service.ts:126, 197`) are the plan's "not here" rows (-5b, -5c), correctly absent. No site missing. CODE-READ plus grep.
3. **Assertions are exact.** `toEqual` on full objects for sites 1 (spec :57), 2 (:100), 4 (:152), 5 (:169), 6 REMIND (:189), 7 (:222), 8 (:229); no `expect.anything()` anywhere. `toMatchObject` is used only for secondary cases (:68, :113, :173, :190, :193). Site 1 also pins absence of `market` (:61), which matters for plan F-4.
4. **Determinism and hygiene.** No `Date.now`, `Math.random` or bare `new Date()` in the spec (fixed dates only); env vars saved and restored; addresses are `example.com` and reserved test numbers; no secrets (grep). `encryptField` is used for fixtures through the repo's own helper.
5. **Run results (load 30 to 37, below 40).** Own throwaway worktree `_worktrees/kiorly-marketplace/claude-rev630`, node_modules symlinked read-only from the author's worktree at the same SHA. `jest --selectProjects unit --testPathPatterns direct-send-local-golden`: **15 passed, 15 total, 2.6 s**. `tsc --noEmit -p apps/api/tsconfig.json`: no output, exit clean (26 s). MEASURED.
6. **Mutation results: 9 of 13 mutants killed (requirement was at least 4).**

| # | Mutant on the source | Result |
|---|---|---|
| M1 | link: class swapped REMINDER/TRANSACTIONAL | KILLED (2 fail) |
| M2 | link: channel PUSH to SMS | KILLED (2) |
| M3 | availability: `messageClass: klass` to fixed TRANSACTIONAL | KILLED (1, via the MARKETING test) |
| M4 | availability: templateId changed | KILLED (1) |
| M5 | lead ack: recipient changed | KILLED (1) |
| M6 | lead team: `sub` dropped | KILLED (1) |
| M9 | cost alert: class SECURITY to TRANSACTIONAL (both sites) | KILLED (2) |
| M11 | cost alert: SMS/WHATSAPP order swapped | KILLED (1) |
| M12 | reminder: escalation template id dropped | KILLED (1) |
| M7 | lead ack audit line: `ok: r.ok` to `ok: true` | **SURVIVED** |
| M8 | reminder ESCALATE (EN) body wording | **SURVIVED** |
| M10 | cost alert SMS/WA body `slice(0, 900)` to `slice(0, 800)` | **SURVIVED** |
| M13 | reminder REMIND (AR) body wording | **SURVIVED** |

All mutants were reverted with `git checkout`; the worktree source is clean (`git status -s` empty). The task listed an idempotency key mutant: **there is no idempotency key in today's local call objects** (plan F-3 / section 3.3 introduces keys only in the REMOTE branch), so none can exist yet; the goldens correctly pin the exact absence of `key`, `market` etc. through `toEqual`. Key tests belong to the later step. Noted, not a defect.

## Non-blocking gaps (survivors), recommend adding before the swap relies on this oracle

- **N1 (spec :140-146, site 3).** The ack test only uses an `ok: true` hub, so the audit `ok` flag and `ack` result for a refused send are unpinned (M7). Add a case with `{ ok: false }`: expect `ack: false` and event data `ok: false`.
- **N2 (spec :183-197, site 6).** Only the EN REMIND body is pinned exactly; ESCALATE EN body, the AR bodies and the EN escalate subject use `toMatchObject` on subject only (M8, M13). Pin the full object for ESCALATE (EN and AR) and REMIND (AR), as sites 4 and 5 already do.
- **N3 (spec :225-230, site 8).** The bilingual body is about 600 characters, so `slice(0, 900)` never truncates and the test passes for any cut above that (M10). Either cap via a long `market` or test the truncation with a long body, or drop "cut to 900" from the test title.

## Conditions

- **C1 CI on the exact head.** `gh pr checks 630` at review time: `changed paths` pass, `abandon superseded CI` pass, three jobs `skipping`, and `api`, `lint + typecheck (api)`, `security + edge-case specs`, `secrets`, `workspaces`, `openapi compat`, `boot check`, `contract - route ownership` still **pending** (run 52025988534). UNVERIFIED green; merge only when `api` and `lint + typecheck (api)` are green on `73657bf5`. My local jest and tsc results above do not replace that.

## Evidence labels

FIXTURE_TESTED (the spec), MEASURED (jest, tsc, mutants, grep, diff stat), CODE-READ (sites). UNVERIFIED: CI result; behaviour under the Marketplace `libs.lock.json` pinned platform build (node_modules came from the author's worktree at the same SHA, not a fresh install).
