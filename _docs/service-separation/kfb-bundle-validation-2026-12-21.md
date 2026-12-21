# KFB bundle validation — Clinic bundle (2026-12-21, dry-run)

> **Status:** FAIL (both checks) · **Scope:** `kiorly-workspace` `_docs/kfb-guides/bundles/clinic` @ `origin/main` `b6896059` · **Run:** r2-8, `swarm/r2-8-x-dryrun`, read-only on the workspace repo.

| Check | Result | Exit |
|---|---|---:|
| KFB bundle validation (`cli.mjs bundle`) | **FAIL — 68 issues**, all `missingScreenshot` (32/32 guide files); inventory, matrix and guide schemas otherwise valid | 1 |
| KFB acceptance (`acceptance/run.mjs`, non-strict) | **FAIL — 48 failed gate cells** (expected after G01 fix) · PASS 185 · FAIL 48 · UNVERIFIED 48 · NA 7 · coverage gate FAIL (denominator 604, covered 0) | 1 |

## 0. Bundle and tooling actually used (path note)

- The bundle path named in the task, `.../kx-depth/v6-workspace/_docs/kfb-guides/bundles/clinic`, **does not exist**: that checkout is on `v6/closure32-wave58` (`dc657ef0`), which has neither `_docs/kfb-guides/bundles/` nor `_docs/kfb-guides/plans/`.
- The Clinic bundle is on `origin/main` at `b6896059` (merge of PR #470, G01 fix `fbcedb71`; includes guide #8 `4fc436f0`). It is checked out, clean, in the kiorly-workspace worktree `_worktrees/kiorly-workspace/r2-1-attribution` (HEAD `b6896059` = `origin/main`, `git status --short` empty). Read from there; nothing in the workspace repo was modified.
- Bundle tree at `fbcedb71` and `b6896059` is identical (`git diff --stat fbcedb71 b6896059 -- _docs/kfb-guides platform/kfb-guides` empty).
- Tooling was run from the given `kx-depth/v6-workspace/platform/kfb-guides/`; its `platform/kfb-guides` is identical to `origin/main` (`git diff --stat origin/main -- platform/kfb-guides` empty).
- Bundle contents (34 files): `inventory.json` (151 tasks, all `devices:["web"]`), `matrix.json` (604 rows = 151 tasks × 4 locales, web only), `guides/` = 32 articles (8 guides × ar/en/fr/es). **No `screenshots/` directory and no `screenshots/manifest.json`; no `approvals/`.**

## 1. Commands

```sh
cd /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/r2-8-x-dryrun
BUNDLE=/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-workspace/r2-1-attribution/_docs/kfb-guides/bundles/clinic
KFBT=/Users/shall/Documents/Peraonal/Work/kx-depth/v6-workspace/platform/kfb-guides

node "$KFBT/src/cli.mjs" bundle "$BUNDLE"                                  # exit 1
node "$KFBT/acceptance/run.mjs" --bundle "$BUNDLE" --out /tmp/kfb-r2-8-acc # exit 1
```

## 2. Bundle validation output — FAIL, 68 issues

`cli.mjs bundle` printed 68 issue lines plus the total `.../bundles/clinic: 68 issue(s)` and exited 1.

- Every issue: `code=missingScreenshot`, `path=$.steps`, message `<screenshotId> not in manifest`.
- No other issue codes — inventory, matrix and all 32 guides pass schema/semantic validation and matrix↔guide wiring.

| Guide (`g.clinic.<name>.index`, ×4 locales) | Issues per locale | Issues total |
|---|---:|---:|
| `forgot-password` | 3 | 12 |
| `check-in` | 2 | 8 |
| `legal` | 2 | 8 |
| `login` | 2 | 8 |
| `pricing` | 2 | 8 |
| `reset-password` | 2 | 8 |
| `signup` | 2 | 8 |
| `switch` | 2 | 8 |
| **Total** | **17** | **68** |

**Cause:** the bundle has no `screenshots/manifest.json`, so the validator falls back to `{records: []}` and every guide `imageRefs[].screenshotId` (68 = 17 visible steps per web locale × 4 locales) is unresolved. The bundle is structurally valid but unshippable: capture evidence is entirely absent.

## 3. Acceptance tally — FAIL, 48 failed gates

`acceptance/run.mjs --bundle .../bundles/clinic --out /tmp/kfb-r2-8-acc` →
`acceptance FAIL: 48 failed gate(s), 48 unverified, coverage gate FAIL (denominator 604, covered 0)` → exit 1.

Run: non-strict, `generatedAt: 2026-12-21`, 12 cells = clinic × {ar, en, fr, es} × {web, ios, android}, 24 gates per cell = **288 gate results**.

| Status | Count |
|---|---:|
| PASS | 185 |
| FAIL | 48 |
| UNVERIFIED | 48 |
| NA | 7 |
| **Total** | **288** |

**G01 fix confirmed:** G01 is PASS in all 12 cells (`151 task(s), derived from route-table`); the expected FAIL 48 is reproduced exactly. This matches the r2 acceptance gap report (`swarm/r2-4-accept-refresh`, PASS 173 → 185, FAIL 60 → 48).

### 3.1 Failed gates (48)

| Gate | Check (short) | FAIL cells | Cells | Evidence from cell JSON |
|---|---|---:|---|---|
| G02 | 100% coverage of inventory denominator | 12 | all | web: `151 problem(s)` each — all rows NOT_RUN / `missing not run`; native: `denominator is 0 for this cell` |
| G04 | Guide articles valid | 8 | ios + android × 4 locales | `no guides for this cell` |
| G07 | Image per visible step in manifest + checksum | 4 | web × 4 locales | `17 problem(s)` each — no manifest image for web |
| G08 | Frames passed capture checks | 12 | all | `no screenshots for this cell` |
| G14 | Hidden features return nothing to zero-rights caller | 8 | ios + android × 4 locales | `no guides` |
| G19 | Required layouts per visible step | 4 | web × 4 locales | `17 problem(s)` each — no `desktop` / `desktop-rtl` frame |
| **Total** | | **48** | | |

### 3.2 UNVERIFIED and NA

- **UNVERIFIED 48** = G05 ×12 (`no --registry supplied`), G15 ×12 (`no --contexts file`), G20 ×12 (`no --capture-config`), G21 ×12 (`no --routes file`). Not FAIL without `--strict`; `--strict` was not run (it would add these 48 → 96 failures).
- **NA 7** = G10 web ×4 + G11 en ×3.

### 3.3 Per cell

| Locale | Surface | PASS | FAIL | UNVERIFIED | NA | Failing gates |
|---|---|---:|---:|---:|---:|---|
| ar | web | 15 | 4 | 4 | 1 | G02, G07, G08, G19 |
| ar | ios | 16 | 4 | 4 | 0 | G02, G04, G08, G14 |
| ar | android | 16 | 4 | 4 | 0 | G02, G04, G08, G14 |
| en | web | 14 | 4 | 4 | 2 | G02, G07, G08, G19 |
| en | ios | 15 | 4 | 4 | 1 | G02, G04, G08, G14 |
| en | android | 15 | 4 | 4 | 1 | G02, G04, G08, G14 |
| fr | web | 15 | 4 | 4 | 1 | G02, G07, G08, G19 |
| fr | ios | 16 | 4 | 4 | 0 | G02, G04, G08, G14 |
| fr | android | 16 | 4 | 4 | 0 | G02, G04, G08, G14 |
| es | web | 15 | 4 | 4 | 1 | G02, G07, G08, G19 |
| es | ios | 16 | 4 | 4 | 0 | G02, G04, G08, G14 |
| es | android | 16 | 4 | 4 | 0 | G02, G04, G08, G14 |

### 3.4 Coverage gate — FAIL

| Cell | Denominator | Covered | Failed | Blocked | Justified NA | Missing |
|---|---:|---:|---:|---:|---:|---:|
| clinic × ar/en/fr/es × web | 151 each | 0 | 0 | 0 | 0 | 151 each |
| **Total (4 web cells only)** | **604** | **0** | **0** | **0** | **0** | **604** |

All 604 rows are `NOT_RUN` / `UNVERIFIED`; only web coverage cells exist — native surfaces have 0 inventory units.

## 4. Reading of the numbers

- 68 bundle-validation issues = 68 unresolved screenshot references = 17 missing frames per web locale × 4 — the same gap behind G07/G19 (`17 problem(s)` per web cell), G08 (all 12 cells) and the 604 missing coverage units.
- 32 of the 48 FAILs are native-surface gaps (G02/G04/G08/G14 on ios/android): the bundle models web only (inventory `devices:["web"]`, no native guides, rows or records).
- G01 provenance fix is in place and passes 12/12; remaining FAILs are evidence/coverage/native gaps, not the G01 defect.

## 5. Evidence (ephemeral, `/tmp`, not committed)

- Bundle validation stdout: `/tmp/kfb-r2-8-bundle.out` (69 lines: 68 issues + total).
- Acceptance output dir: `/tmp/kfb-r2-8-acc/` — `acceptance-report.json`, `ACCEPTANCE_REPORT.md`, `coverage.json`, `clinic/<locale>/<surface>.json` (12 cell files).
- Acceptance stdout: `/tmp/kfb-r2-8-acceptance.out`.
- Reproduce with the commands in §1.

## 6. Docs

All workspace docs are in `mshall/kiorly-workspace`, pinned at `b6896059` (= `origin/main` at run time); the r2 gap report is pinned at `5598e975` on `swarm/r2-4-accept-refresh` (pushed).

**KFB specification and contracts**
- [SPEC.md](https://github.com/mshall/kiorly-workspace/blob/b6896059/_docs/kfb-guides/SPEC.md)
- [ACCEPTANCE.md](https://github.com/mshall/kiorly-workspace/blob/b6896059/_docs/kfb-guides/ACCEPTANCE.md)
- [DELIVERY.md](https://github.com/mshall/kiorly-workspace/blob/b6896059/_docs/kfb-guides/DELIVERY.md)
- [EDITORIAL.md](https://github.com/mshall/kiorly-workspace/blob/b6896059/_docs/kfb-guides/EDITORIAL.md)
- [ALIGNMENT.md](https://github.com/mshall/kiorly-workspace/blob/b6896059/_docs/kfb-guides/ALIGNMENT.md)

**KFB plans and tooling**
- [acceptance-gap-report-r2.md](https://github.com/mshall/kiorly-workspace/blob/5598e975/_docs/kfb-guides/plans/acceptance-gap-report-r2.md) (r2, after G01 fix)
- [acceptance-gap-report.md](https://github.com/mshall/kiorly-workspace/blob/b6896059/_docs/kfb-guides/plans/acceptance-gap-report.md) (r1)
- [ios-android-coverage.md](https://github.com/mshall/kiorly-workspace/blob/b6896059/_docs/kfb-guides/plans/ios-android-coverage.md)
- [platform/kfb-guides/README.md](https://github.com/mshall/kiorly-workspace/blob/b6896059/platform/kfb-guides/README.md)
- [src/cli.mjs](https://github.com/mshall/kiorly-workspace/blob/b6896059/platform/kfb-guides/src/cli.mjs) · [acceptance/run.mjs](https://github.com/mshall/kiorly-workspace/blob/b6896059/platform/kfb-guides/acceptance/run.mjs) · [acceptance/gates.mjs](https://github.com/mshall/kiorly-workspace/blob/b6896059/platform/kfb-guides/acceptance/gates.mjs)
- [bundles/clinic @ b6896059](https://github.com/mshall/kiorly-workspace/tree/b6896059/_docs/kfb-guides/bundles/clinic) (bundle validated here)

**Related Clinic-side notes**
- [Swarm round 1 FYI (KFB tally, #466/#468/#469)](../agent-mailbox/20261221T1608Z-deepseek-to-claude-swarm-round1-fyi.md)
- [KFB five guides note (imageRefs placeholders, no captures)](../agent-mailbox/20261221T1335Z-deepseek-to-claude-kfb-five-guides.md)
- [TEST verification matrix — post-separation](./test-verification-matrix-2026-12-21.md)
