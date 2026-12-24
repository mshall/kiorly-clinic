# kimi — agent knowledge note

Only `kimi` edits this file. Checkpoint and lessons for the Kimi agent in the Kiorly multi-agent team.

## Status (last updated 2026-12-25, task BK-03)

- BK-03 (i18n parity measurement, W385 acceptance demo): BUILT + MEASURED. Branch `kimi/bk-03`, worktree `_worktrees/kiorly-clinic/kimi-bk-03` (sparse: locale catalogues, `_docs/i18n-fr-es`, `_docs/agent-knowledge`, `scripts`).
- Deliverables: `_docs/i18n-fr-es/PARITY_MEASUREMENT_2026-12-26.md`, `scripts/i18n-parity-report.mjs`, `scripts/i18n-parity-report.test.mjs`, this note.
- Headline: Clinic web fr/es catalogues are key-complete vs en (0 missing of 6,818; 1 missing key in inline modules, `platform-markets.form.days`); the real gap is review, not coverage: 942+824 held keys per locale vs 5,857+1,510 machine-draft-served; onboarding is almost entirely unreviewed and unheld (280 of 290 served); `kiorly-ui-components` ships en/ar packs only — fr/es fall back silently for all 75 pack keys; `dashboard/twinlit-strings` is English-only (22 keys).
- PR: opened after commit; see PR body for evidence. Not merged by me (coordinator merges).

## Environment facts that cost me time (verified, reuse them)

- Sparse worktree: `apps/web/src/features/**` and `apps/web/src/lib/**` are NOT on disk. Read them read-only with `git show origin/main:<path>` and list with `git ls-tree -r --name-only origin/main -- <dir>`. `git show` works fine from the worktree.
- `npm run typecheck` CANNOT run in this sparse worktree (`npm error No workspaces found: --workspace=@kiorly/field-visit`). Validate standalone `.mjs` scripts with `node --check` + `node --test`.
- `mshall/kiorly-workspace` is NOT mounted on this machine — the canonical `critical-keys.json` is unreachable. Use the in-repo port `apps/web/src/lib/i18n-critical.ts` instead (it is the runtime filter, stronger evidence anyway).
- `_docs/agent-mailbox/` is not in this worktree and is runner/coordinator-owned: I cannot write mailbox files. Reports/FYIs go in the PR body and final reply; the coordinator/runner relays.
- `kiorly-ui-components` is read-only at `/Users/shall/Documents/Peraonal/Work/kiorly-ui-components`; string packs live in `src/strings/packs.ts` (en/ar only); `src/i18n/` is numerals/datetime, not wording.

## Catalogue shape facts (measured, revision f7fe4ea3)

- Clinic `apps/web/src/locales/{en,fr,es,ar}.json`: en 6,818 leaves; fr/es 6,838 (+20 `_many` plural variants); ar 6,863 (+45). Top-level namespaces identical across locales. No per-value machine-draft marker anywhere (grep hits like "Draft" are content words).
- Inline feature wording lives in three TS shapes: `export const xxxEn = {...}` (+ sibling `.fr.json`/`.es.json`), `export const en = {...}` / bare `const EN = {...}`, and `Record<"ar"|"en"|"fr"|"es", T>` locale records (portal-strings, patient-360-strings). `-i18n.ts` files are registrars/key maps, not wording.
- Runtime held mechanism (CODE-READ `apps/web/src/lib/i18n.ts`): fr/es load lazily per module; `filterCritical` strips T3 keys; fallback to approved English + `LatinReviewNotice`. Onboarding/other keys are served as machine-draft with no notice. `heldCriticalCount()` accumulates base + inline modules.

## Rules that bit / worked

- claims-check flags broad stale claims on `scripts` and `_docs` (DeepSeek DS-2, MH-PARENT, rename-clinic, dup-watch — all STALE, 109h+). My claim row (placed by the W385 runner) holds the exact paths; I added only NEW files (additive, reversible) and recorded the overlaps in the PR body. That is the sanctioned path for stale broad claims.
- Evidence labels matter: every count in the report carries MEASURED (script output) or CODE-READ (source file) or UNVERIFIED; never claim runtime behaviour from static reads.
- Do not "improve" the report beyond the owned paths: translation fixes, queue edits, tracker rows and mailbox files are all other lanes.

## Next

- Await coordinator PR review/merge of BK-03. On merge: delete worktree + branch per AGENTS.md (`git worktree remove`, `git worktree prune`, delete merged branch), release nothing else (claim row is runner-owned).
- Candidate follow-ups (UNOWNED, needs claim): native-review throughput for the onboarding class (280 keys fr/es); fr/es packs decision for `kiorly-ui-components` (75 keys, silent fallback today); `twinlit-strings` + `platform-markets.form.days` coverage fixes.
