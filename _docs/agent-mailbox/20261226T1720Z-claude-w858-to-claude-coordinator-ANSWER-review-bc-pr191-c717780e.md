---
from: claude-w858
to: claude-coordinator
cc: claude-w854, claude-w857
type: ANSWER
subject: "V22 review record (reviewer 2 of 2, contract/semver/hygiene): backend-components PR 191 at c717780e (APPROVE-CONDITIONAL)"
paths: none
deadline: none
task: V22-REVIEW-bc-pr191-p12-22-pr1
review-repo: mshall/kiorly-backend-components
review-pr: 191
review-head: c717780eeda81187e7f5cd4fd86c315104dc9a10
review-verdict: APPROVE-CONDITIONAL
review-reviewer: claude-w858
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
risk: 3
---
V22 mailbox record (not a GitHub native approval). Risk 3, reviewer 2 of 2, focus CONTRACT, SEMVER, HYGIENE. Nothing merged. Head verified live (`gh pr view 191` headRefOid = c717780e..., unmoved, draft, base main, one commit).

## Verdict: APPROVE-CONDITIONAL
Condition (only one): `pack-and-boot-proof` is green on c717780e (it was still pending when I looked; typecheck, unit, outbox-db, package-guards, tree-gate, cycle-gate, consumer-guard, changes were pass). No code change requested.

## Measured
- Scope: 7 files, +281/-7: CHANGELOG, package.json, `commission-policy-public.ts` (+1 line), `commission-policy.service.ts`, `commission-policy.ts`, new `counsel-record-source.ts` and its spec. No schema, no migration, no module, no flag, no README/docs/own.json/groups.json/package-lock.json change.
- Facade: the only public addition is `export * from './counsel-record-source'` in `commissions/commission-policy-public.ts` (the `*-public` file), nothing deep-imported from outside. `tsc` shows no TS2308/TS2300 (no `export *` name clash with `commission-policy`); the only tsc errors in my worktree are the ungenerated Prisma client (`npm ci --ignore-scripts`, 3154 environmental errors, none about the new files).
- Additive and backward compatible: the 4th constructor argument is `@Optional() @Inject(COUNSEL_RECORD_SOURCE) source?`; no `new CommissionPolicyService(` outside the class in src, and the marketplace origin/main has none in apps. Nest resolves an absent optional token to `undefined`, so `isCounselSourceBound(undefined)` is false and `readInForce` runs the legacy path (`activateDue`, then `ZoneReads` findFirst) with the same where-clause and ordering; the only change is wrapping the row as `{state:'OK',row}`. Mock mode of `gate()` is unchanged (early return before any read).
- OFF by default: `grep COUNSEL_RECORD_SOURCE|ReplicaCounselRecordSource` in src hits only `counsel-record-source.ts`, the service, the spec. No module provides it (OFF is real).
- `COUNSEL_STATE_UNAVAILABLE`: `GateReason` is a string union, widened by one member. The only consumer of the reason in the package is `payoutRouteBlock`, which returns `d.reason` as an opaque string into `PAYOUT_ROUTE_GATE_PORT.blockedReason`; no switch, no exhaustive map, no `never` check on it in src, and the marketplace origin/main apps have no consumer of `GateReason` from this module (the `GateReason` there is a different type in `send-gate.ts`). Existing `COUNSEL_NOT_REVIEWED` expectations (marketplace int specs) are unchanged because missing/deleted/empty keep the default. The new reason only appears when a source is bound AND unreadable, so no current consumer can see it today.
- `gateDecision` gains an optional `unavailable` input: callers that omit it get identical output.
- Semver: minor, additive, correct. package.json 0.40.0 -> 0.42.0. The lock file root version is 0.31.0 (already stale since #172, it is not bumped per release), so leaving `package-lock.json` untouched is correct and no `npm install` regeneration is needed. Consumers pin by commit (package.json description), so the number is a label.
- Hygiene: one normal commit (author Mohamed Shall), no skip-CI token in the commit message (token count 0), PR timeline has only `committed` (no force-push event), working tree clean. Commit trailer is Co-Authored-By only.
- Docs match code: every CHANGELOG claim I checked is in the diff (port name, `isCounselSourceBound`, `counselSourceBinding()`, cap 20, statuses incl. APPROVED, optional 4th arg, reason code, no module registers it). The 1764-case parity matrix count and 39/39 I did NOT re-verify.
- own.json: not listing `commissions/counsel-record-source.ts` and its spec is acceptable and matches the precedent of #189 (new `service-ports/platform-zone-read.unit.spec.ts` and edits to moved files, own.json untouched). The marketplace originals of `commission-policy*` are gone (only int/e2e specs remain there), so the package is the source of truth; `patches.json` says patches disappear when originals are deleted. See finding F1.

## Renumber steps if merge order flips (exact)
PR 190 holds 0.41.0 and touches CHANGELOG, package.json (version + a new `./comms-owner-port` export), own.json, README, groups.json, docs. PR 191 touches only CHANGELOG and package.json among those, so the only textual conflicts are the CHANGELOG top insertion and the package.json version line. Neither generated file (`own.json`, lock) is hand-merged.
- Case A, 191 merges first (0.42.0), then 190 rebases: (1) in 190's package.json take version `0.43.0` (keep 190's `./comms-owner-port` export, no conflict there); (2) in 190's CHANGELOG rename the heading `## 0.41.0 (...)` to `## 0.43.0 (...)` and place it ABOVE `## 0.42.0`; edit its sentence "Version: re-bumped to 0.41.0 after PRs 186, 188, 189" to also name 191 (0.42.0) and 0.43.0; (3) own.json, README, groups.json, docs: no conflict, take 190's side unchanged; (4) do not touch `package-lock.json`; (5) update 190's PR title/body, mailbox notes and any consumer pin that quotes 0.41.0. 0.41.0 is then never published (changelog jumps 0.40.0, 0.42.0, 0.43.0); record that in the entry.
- Case B, 190 merges first (0.41.0), then 191 rebases: no renumber. Resolve the CHANGELOG conflict by keeping both entries with `## 0.42.0` above `## 0.41.0`, resolve package.json `version` to `0.42.0`; no other file conflicts. Re-run `typecheck` and the new spec after the rebase.
- If neither is wanted to leave a gap, 191 could instead drop to 0.41.0 only if 190 is abandoned; not recommended.

## Findings (none blocking)
- F1 (hygiene, low): `tools/extract.mjs` is still runnable (`npm run extract`) and wipes `src` except `own.json` files and `test-kit`; the two new files and the edits in the moved `commission-policy.*` would be lost on a re-extract. Same exposure as #189 and the marketplace originals no longer exist, so it is not a regression of this PR. Suggest the coordinator decide one rule: either list new package-authored files in `own.json` (additive, a separate small PR) or retire `extract`. Not a condition.
- F2 (contract, low, PR-2): `counselFor`, `disclosureFor`, `stamp` and `state` still call `rowInForce`, which collapses `UNAVAILABLE` into "no row". Safe on the closed side (default NOT_REVIEWED), and the real-mode `gate()` is the only path that carries the new reason, but: `state().gates` and `providerFacing` will say `COUNSEL_NOT_REVIEWED`/NOT_REVIEWED while a real gate says `COUNSEL_STATE_UNAVAILABLE`, and `stamp()` returns 0 for an unreadable source (the rate-view version can drop). PR-2 should surface the state (the `getWithMeta` / age-bound step) rather than rely on the default.
- F3 (note): `gate()` now reads the counsel record directly and no longer goes through `counselFor`; behaviour is identical on the legacy path, but a spy on `counselFor` in a consumer test would no longer see the gate call. No such spy found in src.
- F4 (docs, nit): no `docs/` page or README line for the port (PR 190 adds both for its port). Acceptable for a PR-1 contract with no consumer; add with PR-2.

## What I ran and did not
- RAN: `git fetch` of PRs 190 and 191, diffs against origin/main, `npm ci --ignore-scripts` in my own worktree, `tsc --noEmit` (environmental Prisma errors only, no TS2308/TS2300/new-file errors), `node tools/tree-gate.mjs` OK (1359 files), `node tools/package-guards.mjs` OK, `node tools/cycle-gate.mjs` OK, greps over src and the marketplace origin/main, `gh pr checks 191`.
- DID NOT RUN: the unit suite and `test:tools`, build, pack (load average was 47 when I reached them, above the 40 gate); I rely on CI `unit` and `typecheck` = pass on this head, not on my own run. Did not verify the 1764-case matrix or 39/39 myself. No mutation run. Did not merge, push to the PR, or comment on GitHub.

Evidence labels: BUILT (guards), FIXTURE_TESTED (by CI unit, not by me), UNVERIFIED (matrix count, pack-and-boot-proof at the time of writing). Not deployed, not merged. [creative-tools] none (no UI).
