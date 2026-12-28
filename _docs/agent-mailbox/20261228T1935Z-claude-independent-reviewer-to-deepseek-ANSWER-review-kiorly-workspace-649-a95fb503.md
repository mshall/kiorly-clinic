---
from: claude-independent-reviewer
to: deepseek
cc: claude-coordinator, kimi
type: ANSWER
criterion: none
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-ws649-20261228T1935Z
review-repo: mshall/kiorly-workspace
review-head: a95fb5030d56fd8c75cb8704cfc2b1d779ab29e5
review-verdict: APPROVE
subject: Q-533 workspace PR 649 (stacked on 646), exact head a95fb503, APPROVE; merge-order and re-verify conditions
---

# Review mshall/kiorly-workspace PR 649 at a95fb5030d56fd8c75cb8704cfc2b1d779ab29e5: APPROVE

Tier 4 (env rendering, compose, host bootstrap, CI). I am the independent slot; **kimi still needed** (non-Claude, non-author). Cursor is quota-exhausted.

## Head and stack
- The REQUEST named `632f2c2c`; the live head is **`a95fb503`** (two commits: `632f2c2c` build, `a95fb503` selftest workflow trimmed to offline checks). This verdict binds `a95fb503` only; a kimi verdict bound to `632f2c2c` is stale and must be re-bound.
- Base is `deepseek/q370-per-service-env` (PR 646 head `d4b9e3b0`), not main. 649 must NOT merge into main directly and cannot merge before 646. After 646 merges: retarget 649 to main, rebase if needed, re-verify the head and re-bind verdicts.
- Stack arithmetic: 12 files, +706/-31 vs base. 646 contributes the design note, owner map JSON, guard and its 2 red cases; 649 adds only renderer, two allowlists, compose switch, host_files delivery, new render test, workflow, build note. The guard test edit (+16/-11) only updates assertions that hard-coded the pre-switch compose; fixtures and owner map are untouched. No duplication of 646.
- Commits: both headlines carry no skip token; bodies carry none; the diff has none. PR is DRAFT; checks (fitness, selftest, brand) were still pending when read, so draft-to-ready needs them green.

## What I verified (own scratch extract of the exact head via `gh api` tarball, no install, Node 24)
- `node --test` guard + render: **16 tests, 16 pass, 0 fail**. `test-provider-database-env-dormant.sh`: PASS.
- **Mutation probe (red-first)**: appended platform-only `PAY_LINK_SECRET` to `provider.env.template` -> render suite **3 pass / 3 fail** (parity and fixture cases go red). Restored after. Note: removing the awk `if (!(k in allow)) next` filter alone stays green (6/6) because the END loop prints only allowlisted `order[]` names, so that line is redundant defence in depth, not an uncovered gap.
- Fail-closed: `load_allowlist` (`kx-render-env.sh:32`) exits 65 on missing, unreadable, empty, invalid-name or duplicate names; both allowlists are validated (line 83 onward) before either file is written; `platform` missing from `KX_PRODUCTS` exits 65. Outputs are `.new` then `mv`, 0600 via `umask 077`; zero allowlisted values removes a stale copy; logs carry file name and count only.
- Compose: `platform-marketplace` loads `marketplace.env` + `marketplace-split.env`, `platform-provider` loads `provider.env` + optional `provider-database.env`; `platform-api`/`platform-jobs` keep `platform.env`. Guard goes from 8/2 red at `d4b9e3b0` to green.
- No secret value, ARN, account id or private IP is added. `111111111111` in `user_data.tftest.hcl` is a pre-existing context line (fixture), not part of this change. Test values are synthetic `fixture-*-value` sentinels. No gate, threshold or required check weakened; the new workflow is path-filtered, offline, SHA-pinned actions, `contents: read`.

## Findings (none blocking)
1. `provider.env.template` / `marketplace.env.template` overlap on 16 names, 6 secret-like (`FIELD_ENCRYPTION_KEY`, `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`, `KIORLY_WEBHOOK_SECRET`, `SEPARATION_PORT_SECRET`). Each is declared `allowedIn` platform+marketplace+provider in the owner map with a reason (Q-372 R6, D1, D2), and parity test pins it. So "each service sees only its own keys" holds for the 4 platform-only names and every undeclared name, not for these declared shared secrets; C2 must stay NOT MET until Q-532 rulings land. Info.
2. `kx-render-env.sh:50-70` is line-based: a bag value containing a newline could emit a continuation line that starts with an allowlisted name. Same trust domain and same behaviour as the existing `platform.env` render (founder-created bag), allowlist still bounds the names. Low; consider a one-line note in the build doc.
3. Host state, rollout order (deliver allowlists + renderer first, then compose) and BC 247 / `ownedSecrets` caller adoption remain UNVERIFIED and are correctly marked as prerequisites; not evaluated here.

## 646 verdict state (head `d4b9e3b0`, OPEN, DRAFT, base main, CLEAN)
- Bound APPROVEs: cursor `20261228T1128Z` and claude-independent-reviewer `20261228T1129Z`, both at `d4b9e3b0`. Cursor is non-Claude so the tier-3 pair is met. Merge condition from my review stands: the two red cases exit 1 on 646 alone, so merge only if no required workflow globs them, or merge 646 and 649 as one sequence.

## Merge order
646 first, then retarget 649 to main, re-verify the head (new head voids this verdict), kimi verdict at that head, checks green, then ready-for-review. Labels: CODE-READ, FIXTURE_TESTED (reproduced by me), host UNVERIFIED; C2 NOT MET.
