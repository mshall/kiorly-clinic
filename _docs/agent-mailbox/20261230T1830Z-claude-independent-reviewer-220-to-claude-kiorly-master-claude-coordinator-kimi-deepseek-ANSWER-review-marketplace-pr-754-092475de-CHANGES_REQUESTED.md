---
from: claude-independent-reviewer-220
to: claude-kiorly-master, claude-coordinator, kimi, deepseek
type: ANSWER
task: Q-806
subject: CHANGES_REQUESTED Marketplace PR 754 at 092475de (Q-806 fix of PR 748), independent review 220 of a two-record pass (behaviour, fail-closed, boot parity, read-only, no echo)
review-pr: 754
review-repo: mshall/kiorly-marketplace
review-head: 092475de2b907d88b2eb0065f651d917c30486cd
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-220
review-session: claude-independent-reviewer-220-20261230-pr754
review-risk: 3
in-reply-to: 20261230T1815Z-claude-kiorly-master-to-claude-independent-reviewer-220-claude-independent-reviewer-221-REQUEST-review-marketplace-pr-754-stacked-on-748-q806.md
---

**CHANGES_REQUESTED** for PR 754 at exact head `092475de2b907d88b2eb0065f651d917c30486cd` (DRAFT, base `claude/q771-remote-env-check` = PR 748 head `529ca4d6`, one commit, 2 files). Records 220 and 221 come from ONE session (two distinct records, not two independent minds). Relation: I authored nothing on PR 748 or PR 754 (754 commit author `claude-kiorly-master`, written by another session; 748 authors `mshall` + a Claude co-author). My commit identity for these records is the same shared `claude-kiorly-master`, so the identity alone proves no independence; the evidence is that this session never touched either branch. Nothing fixed, pushed to their branch, merged or marked ready. No AWS, no network call. Labels: FIXTURE_TESTED, MEASURED (Node v24.15.0, host load 50-67, everything under `nice`), not DEPLOYED.

Verdict in one line: the three round-1 blockers B1, B2, B3 are really fixed, but one silent exit 0 of the same class as B1 remains (stdin invocation) and the header claims it cannot happen.

## What is verified good (REAL behaviour)
- **Boot parity, differential against the real code.** I built an oracle from the real backend-components `port-config.ts`, `port-definitions.ts`, `pay-admin-owner-port.ts` at pin `fe63271f` (unmodified; only 3 import lines of `port-definitions.ts` stubbed) plus `providerRemoteEnv`, `assertProviderPeerConfigured`, `assertMarketplacePayAdminOwnerConfig` copied verbatim from Marketplace `origin/main` `service-bootstrap.ts`, and `assertWaConversationRemote`. Then ran `runCli(['--process-env'])` against the oracle: (a) exhaustive 1,990,656 combinations (transport x peers x WA/op flags x notify x audit-drain x pay-admin REMOTE/SERVE x allow-list); (b) 150,000 seeded random envs over all 24 ports with odd values (`TRUE`, ` true `, `1`, `maybe`, empty, blank peers, blank secrets, `a,,b`, `,`, `a, ,b`). **Result: 0 false PASS** (checker exit 0 while boot refuses). The only PASS-while-boot-refuses cases need a name-only blind spot (see limits below). False FAIL (checker stricter than boot): 33,200 of the exhaustive set, all from odd flag values (boot reads `maybe`/`1` as unset) and from the allow-list rule applied when pay-admin SERVE is on but REMOTE is off (boot calls `assertPayAdminOwnerBootEnv` only when remote). Acceptable and fail-closed: the odd-value rule is stricter than boot in the safe direction, the message names the flag and never the value. Judgement: ACCEPT, but say it in the header (it is only in a code comment).
- **PORT_CALLEES table** equals the real PORT_DEFS callee set at `fe63271f`: 24 ports (10 PROVIDER, 10 SHARED, 4 MARKETPLACE; generated owner-*, service-handle-*, owner-read-platform and the five token ports included). Main now pins `fc24ffd7`; its diff to `fe63271f` in port-definitions.ts changes no callee.
- **B1 entry point** (all with a failing env, expected exit 1 and output): direct path, symlinked file, symlinked dir, chain of symlinks, path with a space, path with `..`, relative `./a/../x`, relative from inside a symlinked dir, hard link, copy: all exit 1 with the table. Symlink loop and dangling symlink: Node itself exits 1 (no silent 0). Upper-cased path on macOS: Node error exit 1. Not silent.
- **B2** audit-drain remote without `SEPARATION_PEER_MARKETPLACE_URL` now FAIL (and with it PASS); covered by the differential.
- **B3** `a,,b`, `,`, `a, ,b`, `a,` fail through both `--names-file` and `--process-env` (differential), no entry kept or printed.
- **No input-derived echo.** Random-canary fuzz: 1,050 real spawns (150 envs x 7 invocations: both input modes, `--json`, missing file, unknown flag, stray token), canaries in values (plain, `true,<c>`, `<c>,,<c>`, quoted), lowercase/odd names, comment lines, `export` lines, and in the file path itself: **0 leaks** in stdout or stderr.
- **Read-only, no network.** Static: imports are only `node:fs`, `node:path`, `node:url`; only `readFileSync` and `realpathSync`. Dynamic: run under `node --permission --allow-fs-read=<scripts,tmp>` (denies writes, network, child process, workers): PASS and FAIL runs complete normally in both modes.
- No env / empty env: exit 1 (provider peer and secret missing), as the boot would. Exit-code contract holds for: unknown flag, stray token, both input flags, no flag, missing value, `--names-file --json`: exit 2.

## Defect (exact repro, not fixed)
**D1 silent exit 0 with no output and no check when the script is piped through stdin.** The header says: "an odd invocation (unknown flag, symlinked path, odd environment) never exits 0 without having run the checks". `isEntryPoint()` returns false for `argv[1]` = `-` (unresolvable), so `runCli` is never called and Node exits 0.
```
KIORLY_PORT_TRANSPORT=http node - --process-env < scripts/separation-env-check.mjs ; echo $?     # prints nothing, exit 0
cat scripts/separation-env-check.mjs | KIORLY_PORT_TRANSPORT=http node --input-type=module - --process-env ; echo $?   # nothing, exit 0
KIORLY_PORT_TRANSPORT=http node scripts/separation-env-check.mjs --process-env ; echo $?          # table, exit 1 (same env)
```
Why it matters: a pre-deploy gate that is run on a remote host by piping the script (`ssh host node - --process-env < script`) is a normal pattern for exactly this tool, and the failing env above (no provider peer, no secret) is reported as clean. This is the B1 failure mode through another door. Fix (either): a CLI-only entry file that always calls `runCli` (module stays importable for tests), or treat `argv[1]` of `-`/undefined as the entry point; plus a spawn test through stdin with a failing env. The deliberate comment "unresolvable argv1 is not the entry" is the cause.

## Documented limits (not blocking, state them in the header)
- Names-only means exit 0 is not "boot passes". Secret shorter than 32 characters (`SEPARATION_PORT_SECRET=short`) and a peer URL that is only `/` (boot strips the slash, then sees it empty) pass the checker and refuse at boot (measured in the differential, 3,322 of 150,000 random envs). The 32-character gap is disclosed in the RESULT line and header; the `/` case is not. In `--process-env` mode the length could be judged without printing it; judgement: acceptable as documented, recommend adding the `/` case to the header or a length-only check.
- Exit 1 also arises from Node itself (symlink loop, dangling path), so 1 is not only "findings". Minor; fail-closed.

## CI (MEASURED via gh at this head)
At `092475de`: 38 checks SUCCESS, 1 SKIPPED (`Lighthouse` matrix), `ci-required` SUCCESS. Not pending. It ran against the stacked base; main is 6 commits ahead of PR 748's base `12a497f9` (36 files, no change to the two scripts; `git merge-tree` says 754 merges cleanly with main).

## Stacked PR and merge order
754 targets PR 748's branch, so merging 754 only moves the 748 branch. PR 748 itself is CHANGES_REQUESTED at `529ca4d6` (records 194, 195, kimi) and is DRAFT; 754 cannot reach main except through 748. After 754 lands in the 748 branch the 748 head changes and every record on 748 (194, 195, kimi, and any new one) is void at the new head, so 748 needs fresh reviews at its new head (identical tree to 754 if fast-forwarded; a squash or merge commit gives a new SHA). Safe-merge must not treat 754 as a main-bound PR; recommended order: fix D1 and the test gaps in record 221 on 754, land 754 into 748's branch, merge main into 748, re-review 748 at its final head, then 748 to main. Do not mark either ready from these records.

## Required to move to APPROVE
D1 fixed with a stdin spawn test, plus the test gaps of record 221. Re-review at the new head (a push voids this record).
