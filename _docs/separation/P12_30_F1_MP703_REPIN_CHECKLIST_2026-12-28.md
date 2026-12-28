# P12-30-F1: Marketplace PR 703 re-pin checklist (prepared 2026-12-28, docs only)

Status: PREPARED, not executed. Nothing is pushed to Marketplace PR 703 by this note. Evidence labels: CODE-READ = read from `gh pr diff 703` and the Marketplace checkout; UNVERIFIED = must be confirmed at execution time.

## 1. Why a re-pin is needed
- Marketplace draft PR 703 (head `b23ae67b`, branch `deepseek/q040-auditchain-reader`) pins the platform to the UNMERGED backend-components (BC) PR 238 head `6f5b723952a5a96db892b0430ae19173cc36a74e`, version `0.84.0` (CODE-READ).
- Per the mailbox ORDER `20261228T0620Z-claude-coordinator-to-deepseek-ORDER-bc-238-merge-main-renumber-0-86-0-repin-mp-703.md`, 238 gets main merged in and is renumbered (expected `0.86.0`; BC main was `0.85.0` at `b81b722f`). The old `ref` will then not be on BC main, and `0.84.0` will not match the package.
- Trap: `scripts/bootstrap.mjs` fetches exactly `platform.ref` (40-hex) and fails if the fetched head differs (CODE-READ). A `ref` of a pre-merge branch commit can become unreachable after a squash merge or branch delete.

## 2. Preconditions (all must hold before any edit)
1. BC 238 is MERGED (not just approved). Read the merge commit with `gh pr view 238 -R mshall/kiorly-backend-components --json state,mergeCommit,headRefOid`; use `mergeCommit.oid`, never the PR head.
2. Read the final version: `git -C <bc checkout> show <merge-sha>:package.json | grep '"version"'` (expected `0.86.0`, UNVERIFIED; use whatever main actually has).
3. `git -C <bc checkout> merge-base --is-ancestor <merge-sha> origin/main` exits 0 (the pin is on main).
4. Reviewer verdicts on 238 cover the merged head (V22.0 rules); the pin must not move to an unreviewed commit.

## 3. Files and fields to change in Marketplace 703 (CODE-READ list from the PR diff)
| File | Field | From | To |
|---|---|---|---|
| `libs.lock.json` | `platform.ref` | `6f5b723952a5a96db892b0430ae19173cc36a74e` | BC merge commit (40 hex) |
| `libs.lock.json` | `platform.version` | `0.84.0` | final BC version (expected `0.86.0`) |
| `apps/api/src/platform-package.unit.spec.ts` | `PINNED.version` | `'0.84.0'` | same final version |
| `apps/api/src/platform-package.unit.spec.ts` | trailing comment on the `PINNED` line | "0.84.0: P12-30-F1 / Q-040 draft pin = ... PR 238 head 6f5b7239..." | "<version>: P12-30-F1 / Q-040 consumer pin = merged backend-components PR 238 (<merge-sha>)"; keep the older history text after it |
| `apps/api/src/platform-package.unit.spec.ts` | `PINNED.moved` | `943` | recompute: `moved.json` length in the installed package (UNVERIFIED: 238 or the merged main may change the moved set; the spec fails with the real number) |

Do not touch: `libs.lock.json` `vendored` digests and `vendor/*.tgz` (unrelated to the platform ref, UNVERIFIED that 238 changes none), `harness.ts` and `loader-site-pins.json` (`2389af5bfc` is the hash of 703's own `test/harness.ts` edit, not the platform).

## 4. Commands (in a Marketplace worktree under `_worktrees/kiorly-marketplace/<agent>-mp703-repin`, branch from the 703 head, normal commits only)
```
git fetch origin && git merge origin/main            # normal merge commit, no rebase, no force-push
node scripts/bootstrap.mjs                            # fetches the new pinned ref into vendor/
node scripts/bootstrap.mjs --check                    # must pass: vendor/ matches libs.lock.json
cd apps/api
npx jest --selectProjects unit -t "platform-package"  # PINNED version, extraction commit, moved size
npm run typecheck                                      # prisma generate + tsc
node scripts/gen-service-module-zones.mjs              # regenerate, then git diff boundaries/generated: expect no change except for real BC delta
node scripts/ownership-registry.mjs                    # regenerate registry; never hand-merge; counts (dirsTotal 109 etc.) must not drift from 703's own numbers except as BC 0.86.0 requires
```
Then the focused 703 suites: `marketplace-audit-chain-reader.unit.spec.ts`, `audit-chain-reader.int.spec.ts` (private DB and ports), the `own-registry` and `comms-entry-closure` tests, plus `node scripts/vendor-integrity.test.mjs`. Exact script flags are UNVERIFIED: read each script's header before running.

## 5. Expected generated-file movement
- `libs.lock.json` change forces the FULL zone set in `.github/ci/test-changed-zones.mjs` (CODE-READ: `['libs lock', ['libs.lock.json'], FULL]`), so expect the full CI run, not a reduced one.
- If BC renumbering changes `own.json` or `port-contract.ts` (ORDER step 1 conflicts), the Marketplace ownership registry may change: regenerate, review the diff, commit it.

## 6. Pre-push gates
- `node scripts/ci/ci-admission.mjs --class pr --repo kiorly-marketplace` exit 0 (10: retry every 5 min up to 40 min; 20: back off).
- No skip-ci token in any commit message, title or branch of 703 (code PR). No force-push. PR stays draft until BC 238 is merged AND this re-pin is green; then mark ready and send a mailbox REQUEST for review (kimi, deepseek; cc cursor, claude-independent-reviewer).
- Mailbox: after the push, `scripts/mailbox-send.sh <file> 795` with the new head SHA and the pin (merge sha plus version).

## 7. Failure modes to check
1. Pin on a branch commit instead of the merge commit: `bootstrap.mjs` may fail later with "fetched X but the lock pins Y" or an unreachable ref.
2. Version in `libs.lock.json` differs from `PINNED.version` or from the package: `platform-package.unit.spec.ts` fails.
3. Squash merge on BC: the merge commit differs from every branch SHA; always re-read it after merge.
4. 238 renumbered again by the merge queue before it lands: re-read the version after the merge, not from the ORDER.
5. Flag stays default OFF (`KIORLY_AUDIT_CHAIN_READER`); the re-pin must not change any flag or activation.
