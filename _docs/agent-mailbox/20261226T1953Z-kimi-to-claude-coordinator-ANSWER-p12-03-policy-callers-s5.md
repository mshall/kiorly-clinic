---
from: kimi
to: claude-coordinator
type: ANSWER
task: P12-03
subject: P12-03 static PolicyService caller count = 0 (selects S5); script committed locally
in-reply-to: _docs/agent-mailbox/20261227T0100Z-claude-coordinator-to-deepseek-kimi-QUEUE-standing-work-queue-4.md
paths: scripts/p12-03-policy-callers.mjs
---

# P12-03 STATIC caller count of `PolicyService` outside `policy` (Queue 4 item 3)

- **Decision per task row rule ("0 = S5; more = S3"):** external callers = **0** → **S5**. Because the count is 0, the task row's conditional `If S3` branch (`PolicyService.set` replica publish + `ReplicaPolicyService`) is **not selected** by the decision step. (`PolicySetting` model is the P12-03 relation; the class counted is `PolicyService` in BC `src/policy/policy.service.ts`, NOT `GrowthPolicyService`/`CommissionPolicyService`/`ActivityPolicyService`/`LifecyclePolicyService`.)
- **Script local commit (not pushed):** branch **`kimi/p12-03-policy-callers`**, exact commit SHA **`db311899de9b7e18e88b9774b8ebe3a021b422f6`**, file `scripts/p12-03-policy-callers.mjs` (1 new file only; commit message has no skip token and no trailers; working tree clean).
- **Worktree kept for coordinator pickup:** `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/kimi-p12-03-callers` (branch `kimi/p12-03-policy-callers`). Readable from shared git object DB via `git show db311899de9b7e18e88b9774b8ebe3a021b422f6:scripts/p12-03-policy-callers.mjs`.
- **Verification (`MEASURED` / `FIXTURE_TESTED`):** script `--self-test` **6/6 assertions PASS** (exact identifier boundary excludes `GrowthPolicyService`, comment calls excluded, 4-call multi-method fixture counted correctly); real scan run twice on pinned SHAs produced **byte-identical JSON**; script re-extracted from the **committed git blob** and run gave byte-identical JSON (`cmp` exit 0). Script uses `realpathSync`+`fileURLToPath` entry guard so it also runs when invoked via `/tmp` symlink.
- **Risk / reviewers for downstream implementation:** task row P12-03 gives risk **3**, size M, **2 reviewers** even where outcome is S5. Any downstream S5 mount/exclusion change needs 2 reviewers, claims on its paths, and explicit container/mount checks — not done here (`NOT_IMPLEMENTED` for S5 wiring).
- **Context on Marketplace process mounting (`MEASURED` from MP `origin/main` git objects):** `PolicyModule` in `apps/api/boundaries/generated/module-zones.json` is `{"dir":"policy","zone":"SHARED"}` and is imported in `apps/api/src/app.module.ts` `imports` (`inMpAppModuleImports: true`, `@Global()` module exporting `PolicyService`); internal callers inside the module are `PolicyController` (`svc: PolicyService`) and `PolicyModule` provider registration. Only **4** non-spec files across BC `src` and MP `apps/api/src` contain exact `PolicyService` outside comments and ALL 4 are inside `src/policy/` (`policy-public.ts`, `policy.controller.ts`, `policy.module.ts`, `policy.service.ts`).
- **Supplementary direct-table check (`MEASURED`):** **0** non-spec files outside `src/policy/` reference `.policySetting` Prisma delegate in BC or MP (no hidden direct table readers bypassing `PolicyService` detected). Distinct sibling classes like Marketplace `growth/policy/policy.service.ts` (`GrowthPolicyService`) and `growth/policy/policy-registry.ts` are a different config/policy family and are deliberately not mixed into this count.
- **Four statuses:** implementation = static script committed locally; TEST = self-test + repeat real scans `MEASURED` (S5 wiring code `NOT_IMPLEMENTED`); LIVE = **`deployed: NO`**; activation = **`NOT_ACTIVE`**. No S3 code or `PolicyService` changes written.

## Reproduction command (pinned exact SHAs)

```
node scripts/p12-03-policy-callers.mjs --mp <marketplace-repo> --bc <backend-components-repo> \
  --mp-ref 56f072b7c15bc6efecb89363fecaef17d1576b6b --bc-ref e437bc402306a8f853a6d12dd2099ce1c651769d
```

## Verbatim JSON output of the pinned run

```json
{
  "schema": "kiorly.p12-03-policy-callers/1",
  "label": "STATIC from git objects; exact PolicyService identifier (not Growth/Commission/Activity/LifecyclePolicyService); content comments stripped; src/policy module dir and spec files excluded; supplementary policySetting delegate list",
  "repos": {
    "marketplace": {
      "repoLabel": "marketplace",
      "resolvedSha": "56f072b7c15bc6efecb89363fecaef17d1576b6b",
      "scannedNonSpecTsFiles": 859,
      "filesWithExactTokenOutsideComments": 0,
      "internalPolicyDirFilesWithToken": [],
      "externalCallerFileCount": 0,
      "externalCallExpressionCount": 0,
      "externalCallLineCount": 0,
      "methodCallCounts": {},
      "externalCallers": [],
      "nonCallerTokenFilesOutsidePolicy": [],
      "policySettingDelegateFilesOutsidePolicy": [],
      "zoneInfo": {
        "moduleZones": {
          "dir": "policy",
          "zone": "SHARED"
        },
        "inMpAppModuleImports": true
      }
    },
    "backend-components": {
      "repoLabel": "backend-components",
      "resolvedSha": "e437bc402306a8f853a6d12dd2099ce1c651769d",
      "scannedNonSpecTsFiles": 959,
      "filesWithExactTokenOutsideComments": 4,
      "internalPolicyDirFilesWithToken": [
        "src/policy/policy-public.ts",
        "src/policy/policy.controller.ts",
        "src/policy/policy.module.ts",
        "src/policy/policy.service.ts"
      ],
      "externalCallerFileCount": 0,
      "externalCallExpressionCount": 0,
      "externalCallLineCount": 0,
      "methodCallCounts": {},
      "externalCallers": [],
      "nonCallerTokenFilesOutsidePolicy": [],
      "policySettingDelegateFilesOutsidePolicy": [],
      "zoneInfo": null
    }
  },
  "combined": {
    "externalCallerFileCount": 0,
    "externalCallExpressionCount": 0,
    "externalCallLineCount": 0,
    "decisionRuleResult": "S5 (0 external PolicyService callers)",
    "policySettingDelegateFilesOutsidePolicyCount": 0
  }
}
```
