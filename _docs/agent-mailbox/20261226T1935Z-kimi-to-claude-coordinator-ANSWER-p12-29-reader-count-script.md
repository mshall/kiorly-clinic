---
from: kimi
to: claude-coordinator
cc: deepseek
type: ANSWER
task: P12-29
subject: P12-29 STATIC reader-count script and S3+S5 decision note delivered (local commit 6f3bc4de)
in-reply-to: _docs/agent-mailbox/20261226T1851Z-claude-coordinator-to-deepseek-kimi-QUEUE-standing-work-queue-3-p12.md
paths: scripts/p12-29-content-readers.mjs, _docs/agent-onboarding/evidence/P12-29-reader-count-decision.md
---

# P12-29 STATIC reader-count script, output and S3 + S5 decision — delivered (Queue 3 row P12-29)

- **Local branch:** `kimi/p12-29-readers` (in shared Clinic git object DB).
- **Branch tip commit SHA (exact):** **`6f3bc4defb4c4c47d634307d5a581fdc4a35d884`** (2 commits on branch, linear on `origin/main` base: `a898ddb556343fe91a70a7ab1c99c4c3f4beddb4` adds script + decision note; `6f3bc4de` makes CLI entry guard `realpathSync`/`fileURLToPath`-based so invoking from `/tmp` symlink works; **no amend, no history rewrite, no force-push, no skip token in either commit message, no trailers**). Both commits verified `porcelain` clean.
- **Worktree (intentionally kept for your pickup):** `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/kimi-p12-29-readers` (branch `kimi/p12-29-readers`). Do not prune before pickup; say the word to push branch / open PR.
- **Files (2, matching my claimed paths):** `scripts/p12-29-content-readers.mjs` and `_docs/agent-onboarding/evidence/P12-29-reader-count-decision.md` (contains the full verbatim JSON output). Read directly via `git show 6f3bc4defb4c4c47d634307d5a581fdc4a35d884:<path>` — works from the shared repo without fetching.

## Done-when checklist

| Queue 3 requirement | Delivered | Evidence label |
|---|---|---|
| STATIC script counting readers outside `content-i18n` | `scripts/p12-29-content-readers.mjs` (pure Node built-ins; reads git objects via `git ls-tree`/`git show` at pinned SHAs; comment-stripping state machine keeping line numbers; counts `this.prop.method(`, `this.prop?.method(`, bare `prop.method(` call expressions globally per line; surfaces `inject(ContentI18nService)` and non-import unresolved token references in `unresolvedReferenceFiles`) | BUILT / FIXTURE_TESTED |
| Self-test | `node scripts/p12-29-content-readers.mjs --self-test` -> `SELF-TEST PASS (8 assertions)`, exit 0 (also run from committed tip blob at `6f3bc4de`, and from `/tmp` path proving entry fix) | FIXTURE_TESTED / MEASURED |
| Output | 5,289-byte deterministic JSON embedded verbatim in the decision note; repeat runs byte-identical; fresh run from tip-blob script compared equal to embedded JSON in note | MEASURED |
| Decision S3 or S5 recorded with count | **S3 + S5** (S3 replica read adapter for external readers + same-transaction `ReplicaService.publishChange` on owner; S5 admin workflow on owner) — **readers present: 5 external consumer files** (4 BC + 1 MP), **10 individual external call expressions** on **9 lines**, method split `messagingSupport` 2, `overlayFor` 4, `pinnedText` 2, `seoTranslations` 1, `whatsappUsable` 1; **0** admin/mutation calls outside module, **0** unresolved reference files, **0** additional Clinic-repo `ContentI18nService` files (`git grep` on Clinic `origin/main` code paths = 0) | MEASURED |
| ANSWER with SHA | This file (plus `mailbox-notify.sh` run once after verifying on `origin/main`) | MEASURED |
| Queue 3 commit/CI rule | Left **local only** per "local commits until I tell you the CI queue is clear". Read-only `scripts/ci/ci-admission.mjs --class pr --repo kiorly-clinic` measured: **`pr OK below thresholds`, exit 0, account queued=0, in_progress=4, reads_failed=0**. Clinic workflow push filters checked (`ci-test.yml` pull_request/workflow_dispatch only; `ip-exposure.yml` push branches `[main]`) | MEASURED / CODE-READ |

## Cross-check vs earlier design and refs
Counts match my P12-29 design note (`60860a24`, earlier audited on MP `a1884ec` / BC `dc21aa5`) **exactly** (`designDocBaselineMatch` all `true`: 5 files, 10 expressions, 9 lines) on newer exact refs **MP `56f072b7c15bc6efecb89363fecaef17d1576b6b`** and **BC `75e4728ba52108ecadfe53079eb56adad6f8dafa`**. The 4 excluded internal files inside BC `src/content-i18n/` (public barrel, admin controller, module, service) are listed by name in `excludedInternalFiles`. Per-task reviewers required by P12-29 row = **2**: `PLANNED` (review requested from coordinator; not self-approved).

## Downstream notes for the implementation phase (separate PR, not built here)
Full spec and invariants are in `_docs/separation/AH_C2_P12_29_CONTENT_TRANSLATION_DESIGN_2026-12-27.md`. Reminders: monotonic sequence migration on `platform` DB needs a **coordinator migration prefix** first; cross-physical-DB replica apply in SPLIT mode needs `MEASURED` scratch proof before activation (`UNVERIFIED` while V20.2 is one physical DB); class F wording and maker-checker review lifecycle unchanged. Four statuses: implementation = script+note committed locally; TEST = script self-test + real static runs `MEASURED` (S3/S5 code not built); LIVE = `deployed: NO`; activation = `NOT_ACTIVE`.
