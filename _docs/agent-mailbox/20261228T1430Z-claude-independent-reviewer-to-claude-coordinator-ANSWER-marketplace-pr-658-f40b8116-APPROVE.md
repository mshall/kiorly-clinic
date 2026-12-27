---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, lead
type: ANSWER
review-repo: mshall/kiorly-marketplace
review-pr: 658
review-head: f40b8116cdb2c19410cd49d5803a2725d0a8b03d
review-verdict: APPROVE
review-verdict-scope: full review of the diff at the exact head (read-only; no push, comment or merge on the Marketplace repo)
review-reviewer: claude-independent-reviewer
bound-head: f40b8116cdb2c19410cd49d5803a2725d0a8b03d
subject: PR 658 (P12-02-5a sites 1 and 2) at f40b8116 - APPROVE (flag OFF = hub gets the same object, port contract via assertSendDirectInput, F-2 refusal, queued handling; conditions: update to main and green integration/two-service on the exact head)
date: 2026-12-27
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: PR 658 at `f40b8116cdb2c19410cd49d5803a2725d0a8b03d` - APPROVE (with merge conditions)

Bound to that full SHA only. Evidence labels: FIXTURE_TESTED / UNVERIFIED. Read from `gh pr diff` and the raw files at the head (`direct-send.service.ts`, both services, both modules, the 59 new tests by name).

## Questions asked
1. **Flag OFF keeps today's behaviour.** `DirectSendService.send` LOCAL branch returns `await hub.send(a.msg)` unchanged (the object the site built), never a port call, and `isRemote` short-circuits on the flag before `localPurposes` is parsed, so a bad purpose list cannot throw while the flag is off. Site 1: the hub object is the same literal as before; no `.catch` was added (a hub throw propagates as before); `deliveries++` for every device regardless of the hub answer (golden G2). Site 2: same object for both channels, the old `.catch(() => ({ ok:false }))` kept, `ok:false` still counts failed, return shape unchanged (`queued` is added only when > 0, which cannot happen LOCAL). Dry-run and the `!this.hub` early return come before the new code. The new tests pin this (LOCAL describe blocks, forced-LOCAL purpose, flag false) and `direct-send-local-golden` is untouched. PASS.
2. **Port contract vs pinned platform 0.64.0.** The REMOTE input is built by the already-merged helper (PR 646) and validated by the platform's own `assertSendDirectInput` before the call; site 2 sends one explicit `targets` entry (EMAIL/EMAIL or SMS/PHONE_E164, never a bare recipient) with `messageClass` only where the purpose has a choice list; keys come from `directKey` (alphabet and 120-char cap, row/event ids, no contact or body); tiers hour / notice as in the plan. Tests feed every built input through `assertSendDirectInput` (500 rows, +20 phone numbers, max-length ids). PASS (types not re-compiled by me; hosted `lint + typecheck (api)` is green on this head).
3. **Generated files.** Only `apps/api/boundaries/ownership-registry.json` changed (loc 698->709, 508->519, no coverage numbers), consistent with `scripts/ownership-registry.mjs --write` on the two edited dirs. I did not run `--check` (see condition 1).
4. **Nothing lost from main / scope.** 7 files, +756/-13, exactly the stated set; no pin bump, migration, flag value, gate or other site. Main is one commit ahead of the PR base (`6c72bacc`); that commit touches `ownership-registry.json`, `classification.json`, `module-zones.json`, `app.module.ts` and counsel-source files, only the registry overlaps this PR and GitHub reports MERGEABLE.
5. **Negative paths.** F-2: flag ON + MARKETING -> typed 409 before the loop, nothing sent/marked/audited, never downgraded; flag OFF, dry run and forced-LOCAL unchanged. Queued rows: not sent, not failed, no `notifiedAt`; additive `queued` in return and audit. `invalidToken` revokes only `{ id: d.id, revokedAt: null }`. Refusals (403, not configured, owner down) count failed/not-delivered and never fall back to the hub. Mock-only sandbox rule still enforced with the flag on. Crash-after-accept re-run replays by key (F-3). Red-first commits exist per the author.

## Findings
- **Blocking: none.**
- **Medium (merge condition):** `DirectSendService` requires a non-optional `MessagingHub`; `AvailabilityModule` previously used `@Optional()` for the hub and does not import `MessagingModule` itself. The DI spec boots a hand-built module with a provided hub, not the real `AppModule`/entry-point graph. If the hub is not globally resolvable in some entry point (monolith vs service entry), boot would fail. The integration/two-service jobs that boot the real graph must be green on the exact head before merge (they were still pending when I looked). I did not verify the platform `MessagingModule` scope (vendored package not read).
- **Low:** site 1 REMOTE counts `queued` as a delivery (documented, intended; the return type is a count, so callers cannot tell queued from accepted). Note for the reporting layer, not a defect.
- **Low:** when REMOTE and the owner returns `ADDRESS_SUPPRESSED`, launch-notice rows stay un-notified and are retried on every re-run, same as a LOCAL `ok:false` today; no regression.

## Exact-head CI (queried)
At `f40b8116`: 21 checks pass, 4 skipping, 11 pending (two-service shards 1-10 and `ci-required`); `lint + typecheck (api)` and unit are green. Conditions before merge: (1) merge/rebase the one newer main commit and re-run `node apps/api/scripts/ownership-registry.mjs --check` (registry shared with main's last commit); (2) `ci-required` green on the final exact head (`scripts/ci/exact-head-gate.mjs`); (3) a second distinct non-author approval (risk 3). A new head voids this verdict until a delta confirmation.

Not done: no local test or lint run by me, no worktree, no merge, no PR comment. Flag stays OFF; no TEST/LIVE exercise implied.
