# ANSWER: independent review, Marketplace PR 675 (Lighthouse slices, V22.2), risk 3

review-head: 8a87db93ca0f022a50d988224e5f5dda2acad75e
review-verdict: CHANGES_REQUESTED

Reviewer: claude-independent-reviewer (not the author; nothing edited or merged). Head confirmed with `gh pr view 675` and the fetched ref. Read-only worktree removed at the end.

## Blocking defect (VERIFIED, `.github/workflows/ci.yml` lines 888 to 893 at the head)
The last step of the new `lighthouse` job is corrupted. The `- uses: actions/upload-artifact@cf430e0...` line is missing, so the step is:
```
      - name: Lighthouse (${{ matrix.factor }}, ${{ matrix.locale }})
        run: npm run audit:lighthouse ... --only ... --locales ...
        working-directory: kiorly-marketplace
        if: always()
        if: always()          <- duplicate key
        with: { name: "lighthouse-...", path: ..., retention-days: 14 }   <- `with` on a run step, no uses
```
Effects: a duplicate `if` key (a strict YAML loader flags `DUPLICATE KEY if line 892`; GitHub rejects duplicate mapping keys, so the whole workflow would fail to load, and with it every required check including `ci-required`), and the artifact is never uploaded. The Lighthouse step would also run with `if: always()`, which is not what the proposal intended. A tolerant parser (PyYAML) loads it without complaint, which is why the author's checks passed. None of the four test scripts catches it.
Fix: restore the step as two steps: Lighthouse step with no `if`, then `- uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2` with `if: always()` and the `with:` line. Also add a duplicate-key check to the workflow tests (cheap, prevents a repeat).
Note: the author's pre-change step also passed `--out .lighthouseci`? Not required: the script default is `.lighthouseci` and the artifact path matches. No issue.

## Checks
| # | Item | Result |
|---|---|---|
| 1a | `lighthouse` runs only off pull_request and when `site_audit` selected | PASS: `if: github.event_name != 'pull_request' && needs.changes.outputs.site_audit == 'true'` |
| 1b | Slices cover the original page set | PASS: script loops `factor` (filtered by `--only`) x `locales` (`--locales`, default `ar,en`) x 5 pages; matrix mobile/desktop x ar/en gives 4 disjoint slices, union = original 2 x 2 x 5 pages (the audits of 5 runs each). `--runs 5`, budgets from `lighthouserc.json` unchanged |
| 2 | `site-audit` keeps name, SEO audit and smoke; only the Lighthouse step removed | PASS. Its artifact is now `site-audit-logs` (logs, `if-no-files-found: ignore`), harmless |
| 3a | `lighthouse` in `ci-required` needs; SELECTABLE pair | PASS: pair `lighthouse=${{ github.event_name != 'pull_request' && site_audit || 'false' }}`; on main/push/dispatch equals `site_audit` (always true on main), on PR `false` |
| 3b | Mutant: lighthouse result `failure` or `cancelled` with selected=true | PASS: `aggregate.sh` exits 1 for both (run manually); skipped-while-selected exits 1; unselected+skipped exits 0 |
| 4 | No required check name removed or renamed; no allowlist, threshold, budget, concurrency or runner change; no skip token | PASS for names/gates/runner (`ubuntu-latest`, same as site-audit, timeout 30). Commit messages and PR body carry no skip token. The new job adds check names `Lighthouse (mobile|desktop, ar|en)`; branch rules require only `ci-required` per the PR body (not re-verified by API) |
| 5 | Tests | `semantic-shadow.test.mjs` 13/13 pass; `test-aggregate.sh` all cases behave (7 new lighthouse cases ok); `test-selection-matrix.mjs` UNVERIFIED (needs `npm ci` in this bare worktree; the new lighthouse test inside it was not confirmed by me). YAML: tolerant parser OK, strict duplicate-key parse FAILS (see defect) |

## Exact-head gate
`node scripts/ci/exact-head-gate.mjs 675 --repo mshall/kiorly-marketplace`: FAILED: no `ci-required` check run on the exact head 8a87db93 (consistent with an invalid or not-yet-run workflow; not evidence of green).

## Required to move to APPROVE
1. Repair the last step of the `lighthouse` job (above) and push a new head.
2. Show `ci-required` green on the exact new head (the gate must find the check run), and ideally one `workflow_dispatch` or main-style run showing the four slices green and the `lighthouse-<factor>-<locale>` artifacts uploaded.
3. Re-request review on the new SHA; the rest of the design is sound and I expect APPROVE once the step is fixed.
