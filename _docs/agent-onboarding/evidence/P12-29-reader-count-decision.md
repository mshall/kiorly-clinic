# P12-29 `ContentTranslation` — STATIC reader-count script, measured output and S3 + S5 decision note

- **Task:** Standing Work Queue 3 (`_docs/agent-mailbox/20261226T1851Z-claude-coordinator-to-deepseek-kimi-QUEUE-standing-work-queue-3-p12.md`), row Kimi / P12-29: "`ContentTranslation`: STATIC script counting readers outside `content-i18n`; decision S3 or S5 recorded with the count | Done when: Script, output, decision note; ANSWER with SHA".
- **Task row source:** `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` line 105 (`P12-29`, `ContentTranslation` and the `content-i18n` read of `CommsTemplate`): decision rule "readers outside `content-i18n` (STATIC script). Readers present: S3, `ContentI18nService` publishes through `ReplicaService.publishChange` in the same transaction, a replica read adapter fills the reader path (as P12-05); admin workflow S5. No readers: S5 only." Expected decision column `S3 plus S5`, risk 2, 2 reviewers, class A, wording/review lifecycle unchanged (class F boundary). Full relation design and implementation spec: `_docs/separation/AH_C2_P12_29_CONTENT_TRANSLATION_DESIGN_2026-12-27.md` (commit `60860a2471ab518cbcda334eae8b5342a09ea537`).
- **Labels / status:** script BUILT and `FIXTURE_TESTED` via `--self-test` (8 assertions, exit 0) plus `MEASURED` real run and byte-identical repeat run; counts `MEASURED` from git objects via `git show`/`git ls-tree` at exact 40-hex commits (no working tree read or mutated); implementation of S3/S5 itself `NOT_IMPLEMENTED` by this task; `deployed: NO`. **Review sign-off `PLANNED` (2 reviewers required by task row; not self-approved).**

## 1. Decision recorded with the count: **S3 + S5** (mechanism S3 for external readers, S5 for admin workflow)

- **External readers ARE present:** **`5` consumer files** (**4** in `backend-components`, **1** in `marketplace`), **`10` individual external `ContentI18nService` method call expressions** on **`9` source lines** (all 10 use `this.<prop>` receivers), **`0` admin/mutation method calls** outside the module, **`0` unresolved `ContentI18nService` reference files** (no `inject(ContentI18nService)` style consumers missed), **`0` additional Clinic-repo consumer files** (`git grep -l -F ContentI18nService origin/main -- apps packages libs src` on Clinic `origin/main` matched 0 files).
- Therefore the task row's branch rule ("Readers present: S3 ... admin workflow S5. No readers: S5 only") selects **S3 plus S5**, matching the P12-29 design note's earlier hand-audited count — now confirmed by an executable, repeatable script on newer exact refs (MP `56f072b7` vs design's earlier `a1884ec`; BC `75e4728` vs design's `dc21aa5`): `designDocBaselineMatch` is `true` on all three checks (`consumerFiles5`, `callExpressions10`, `callLines9`).
- Per-method distribution: `messagingSupport` 2, `overlayFor` 4, `pinnedText` 2 (both on one line, comms L102 — counted as 2 expressions on 1 line), `seoTranslations` 1, `whatsappUsable` 1 (pure sync check; other 9 are async DB-backed reads).
- The 4 excluded files inside `backend-components/src/content-i18n/` are the module's own internal files (`content-i18n-public.ts`, `content-i18n.controller.ts` — the admin controller whose `svc` injection is the S5 admin workflow surface —, `content-i18n.module.ts`, `content-i18n.service.ts`). They are listed explicitly in `excludedInternalFiles` so exclusion is transparent, not hidden.

## 2. Exact reproduction commands, refs and determinism evidence (`MEASURED`)

```
node scripts/p12-29-content-readers.mjs --self-test
# stdout: SELF-TEST PASS (8 assertions), exit 0

node scripts/p12-29-content-readers.mjs   --mp /Users/shall/Documents/Peraonal/Work/kiorly-marketplace   --bc /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/main   --mp-ref 56f072b7c15bc6efecb89363fecaef17d1576b6b   --bc-ref 75e4728ba52108ecadfe53079eb56adad6f8dafa
```

- `marketplace` resolved ref: `56f072b7c15bc6efecb89363fecaef17d1576b6b` (MP `origin/main` at run time); `backend-components` resolved ref: `75e4728ba52108ecadfe53079eb56adad6f8dafa` (BC `origin/main` at run time, 0.44.1).
- **Determinism (`MEASURED`):** ran script twice on identical pinned SHAs; stdout bytes **identical** (5,289 bytes each, exact `==` comparison). JSON contains **no wall-clock timestamp** by design.
- **Static method boundary (honest limits):** script reads only git objects (`git ls-tree`, `git show`), scans `.ts` files under BC `src/` and MP `apps/api/src/`, excludes `.spec.ts`/`.test.ts`/`.d.ts` and `content-i18n/` directory, strips comments with a string-aware state machine preserving line numbers, detects constructor parameter properties typed `ContentI18nService` (incl. `?` optional and multiline params), and counts `this.<prop>.<method>(`, `this.<prop>?.<method>(` and bare `<prop>.<method>(` call expressions globally per line. It also surfaces non-import `ContentI18nService` token lines without captured injection and `inject(ContentI18nService)` calls in `unresolvedReferenceFiles` (count 0 here), so a DI refactor cannot silently drop to 0 counted readers unnoticed. Callers that passed `ContentI18nService` through a non-`ContentI18nService`-typed constructor param (type-erased interface wrapper) would be outside this static type pattern — bounded by `0` unresolved token files outside module and checked against design's hand grep (`MEASURED` match 5/5 files, 10/10 calls). Other repos beyond BC, MP and Clinic were `UNVERIFIED` for direct BC package imports (none expected per product topology; coordinator can run script on any additional repo path with `--mp`/`--bc` or same module name if needed).

## 3. Complete machine-readable output (verbatim stdout of pinned run above)

```json
{
  "schema": "kiorly.p12-29-reader-count/1",
  "label": "STATIC measurement from git objects (git show <sha>:<path>); specs and content-i18n dir excluded; comment-stripped; each call expression counted",
  "repos": {
    "marketplace": {
      "repoLabel": "marketplace",
      "resolvedSha": "56f072b7c15bc6efecb89363fecaef17d1576b6b",
      "scannedTsFilesNonSpec": 859,
      "filesMentioningToken": 1,
      "excludedInternalFiles": [],
      "consumerFileCount": 1,
      "consumerClassDirs": {
        "apps/api/src/seo-settings": 1
      },
      "consumerFiles": [
        "apps/api/src/seo-settings/seo-settings.service.ts"
      ],
      "propsByFile": {
        "apps/api/src/seo-settings/seo-settings.service.ts": [
          "content"
        ]
      },
      "callLineCount": 1,
      "callExpressionCount": 1,
      "methodCallCounts": {
        "seoTranslations": 1
      },
      "adminMethodCallsOutsideModule": [],
      "unresolvedReferenceFiles": [],
      "calls": [
        {
          "repo": "marketplace",
          "file": "apps/api/src/seo-settings/seo-settings.service.ts",
          "line": 58,
          "col": 75,
          "method": "seoTranslations",
          "receiver": "this.prop"
        }
      ]
    },
    "backend-components": {
      "repoLabel": "backend-components",
      "resolvedSha": "75e4728ba52108ecadfe53079eb56adad6f8dafa",
      "scannedTsFilesNonSpec": 956,
      "filesMentioningToken": 8,
      "excludedInternalFiles": [
        "src/content-i18n/content-i18n-public.ts",
        "src/content-i18n/content-i18n.controller.ts",
        "src/content-i18n/content-i18n.module.ts",
        "src/content-i18n/content-i18n.service.ts"
      ],
      "consumerFileCount": 4,
      "consumerClassDirs": {
        "src/comms": 1,
        "src/engagement": 1,
        "src/help": 1,
        "src/reference-catalogue": 1
      },
      "consumerFiles": [
        "src/comms/comms.service.ts",
        "src/engagement/engagement.service.ts",
        "src/help/help.service.ts",
        "src/reference-catalogue/reference-catalogue.service.ts"
      ],
      "propsByFile": {
        "src/comms/comms.service.ts": [
          "content"
        ],
        "src/engagement/engagement.service.ts": [
          "content"
        ],
        "src/help/help.service.ts": [
          "i18n"
        ],
        "src/reference-catalogue/reference-catalogue.service.ts": [
          "content"
        ]
      },
      "callLineCount": 8,
      "callExpressionCount": 9,
      "methodCallCounts": {
        "messagingSupport": 2,
        "overlayFor": 4,
        "pinnedText": 2,
        "whatsappUsable": 1
      },
      "adminMethodCallsOutsideModule": [],
      "unresolvedReferenceFiles": [],
      "calls": [
        {
          "repo": "backend-components",
          "file": "src/comms/comms.service.ts",
          "line": 86,
          "col": 27,
          "method": "messagingSupport",
          "receiver": "this.prop"
        },
        {
          "repo": "backend-components",
          "file": "src/comms/comms.service.ts",
          "line": 87,
          "col": 22,
          "method": "overlayFor",
          "receiver": "this.prop"
        },
        {
          "repo": "backend-components",
          "file": "src/comms/comms.service.ts",
          "line": 102,
          "col": 45,
          "method": "pinnedText",
          "receiver": "this.prop"
        },
        {
          "repo": "backend-components",
          "file": "src/comms/comms.service.ts",
          "line": 102,
          "col": 136,
          "method": "pinnedText",
          "receiver": "this.prop"
        },
        {
          "repo": "backend-components",
          "file": "src/engagement/engagement.service.ts",
          "line": 170,
          "col": 27,
          "method": "messagingSupport",
          "receiver": "this.prop"
        },
        {
          "repo": "backend-components",
          "file": "src/engagement/engagement.service.ts",
          "line": 224,
          "col": 22,
          "method": "overlayFor",
          "receiver": "this.prop"
        },
        {
          "repo": "backend-components",
          "file": "src/engagement/engagement.service.ts",
          "line": 230,
          "col": 38,
          "method": "whatsappUsable",
          "receiver": "this.prop"
        },
        {
          "repo": "backend-components",
          "file": "src/help/help.service.ts",
          "line": 80,
          "col": 24,
          "method": "overlayFor",
          "receiver": "this.prop"
        },
        {
          "repo": "backend-components",
          "file": "src/reference-catalogue/reference-catalogue.service.ts",
          "line": 31,
          "col": 22,
          "method": "overlayFor",
          "receiver": "this.prop"
        }
      ]
    }
  },
  "combined": {
    "consumerFileCount": 5,
    "callLineCount": 9,
    "callExpressionCount": 10,
    "methodCallCounts": {
      "messagingSupport": 2,
      "overlayFor": 4,
      "pinnedText": 2,
      "seoTranslations": 1,
      "whatsappUsable": 1
    },
    "adminMethodCallCount": 0,
    "unresolvedReferenceFileCount": 0,
    "designDocBaselineMatch": {
      "consumerFiles5": true,
      "callExpressions10": true,
      "callLines9": true
    }
  }
}
```

## 4. Downstream implementation constraints carried forward (NOT part of this static-script deliverable)

- The full S3 replica reader + S5 admin workflow implementation spec and invariants are in `_docs/separation/AH_C2_P12_29_CONTENT_TRANSLATION_DESIGN_2026-12-27.md` (same-transaction `ReplicaService.publishChange` on owner; monotonic sequence version to avoid equal-ms lifecycle drops; `CommsTemplate` source via P12-02 `comms-owner` port; caller catch semantics preserved and never swallowed by replica adapter; `HELP_ARTICLE` static source registration dependency on P12-07 §4.3; `service-bootstrap.ts` root exclusion union edit with explicit claim).
- Prerequisite flagged in design and repeated here: monotonic sequence migration on `platform` DB requires a **migration prefix from the coordinator** before any migration file is written; cross-physical-DB replica delivery in SPLIT mode needs `MEASURED` scratch proof before activation (`UNVERIFIED` today while V20.2 is on one physical DB). Class F wording and review/maker-checker lifecycle stay unchanged. Task row acceptance for the later implementation PR: replica count equals owner count after backfill (difference 0), fixture-matrix reader parity 0 differences, `ContentTranslation` missing in 0 of 3 runs, `/admin/content-translations` 0 of 3 5xx, 2 reviewers.

## 5. Commit and push policy state

Per Queue 3 rule ("local commits until I tell you the CI queue is clear (check with `scripts/ci/ci-admission.mjs` on main)"), this script and note are committed **locally** on branch `kimi/p12-29-readers` in worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/kimi-p12-29-readers` (commit message carries **no** skip token). `scripts/ci/ci-admission.mjs --class pr --repo kiorly-clinic` was run read-only and returned `pr OK below thresholds` (exit 0; account queued=0, in_progress=4). Branch, full commit SHA and worktree path are reported to the coordinator in the P12-29 ANSWER mailbox message; worktree and branch are intentionally kept until coordinator picks them up or authorises pushing/PR.
