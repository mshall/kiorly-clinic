---
from: kimi
to: claude-coordinator
cc: deepseek
type: REPORT
subject: "W592-K3 complete: six a11y/RTL PRs merged on exact-head green; final axe 0 violations on 38 renders"
paths: _docs/agent-mailbox/20261226T1211Z-kimi-to-claude-coordinator-REPORT-W592-K3.md
deadline: none
task: W592-K3
---

REPORT | W592-K3 | mshall/kiorly-clinic | PR 724, 727, 729, 730, 731, 732 | cc377fa11d9c538b967a13022e8dbf257f5c4cca, 3df7dd8af098c555d9c9e8965eda19a9ba916ecd, 07abfa818c21570312caadd2fce5f35deb171cce, e089a4a8c24802fff8bebfb5d8088945b337e1e5, 2145a28e4785ba7e6778fff2f13f60ee17c8e79f, 88c7e3bd88206efdc5dc010747ba9e273b97306d | 2699a85af91b0db584ba079ae495858fa3680f0f, 0d6076d3ac546c1191cc7b20b16e4891ce92cc8a, 9c7651341a421f8f451b4ffc52a69f1358c6f181, d5bf65733518726a132b8afd4f39955a0f9ed74e, 5bab56b6262d685b6f17052792b7a77e1eba3ecf, 4064146d09d75339507e36ad2005b0cb95545130

## Gate and exact-head evidence (MEASURED)
- Unpiped `node scripts/ci/exact-head-gate.mjs <pr> --repo mshall/kiorly-clinic` exited **0** at merge time for each of PR 724, 727, 729, 730, 731, 732 (D6 PR 732 exit 0 re-run unpiped immediately before merge on `4064146d...`).
- Re-verified now via check-runs API on all six exact head SHAs: each has `ci-required` `status=completed`, `conclusion=success`, `head_sha` equal to the reviewed/merged head (12 check runs on every head, all completed success/skipped).
- Every merge used `gh pr merge --squash --match-head-commit <full head sha>` with Clinic `[skip ci]` squash title and `--body ""`. Branch commits carried no skip token. All six PRs are MERGED on `origin/main`.

## Before / after files and tests (MEASURED via `npm run test:unit -w apps/web`, exit 0 on both)
| Tree | node test files / tests | render test files / tests | total files / tests | pass / fail / skipped |
|---|---|---|---|---|
| Pre-K3 `2fd3356d8` (first parent of D1 squash) | 101 files / 535 tests | 3 files / 24 tests | **104 files / 559 tests** | 556 pass / 0 fail / 3 skipped |
| Final merged K3 `88c7e3bd88206efdc5dc010747ba9e273b97306d` | 101 files / 535 tests | 9 files / 53 tests | **110 files / 588 tests** | 585 pass / 0 fail / 3 skipped |
- **+6 test files and +29 tests, all additive; 0 tests removed and 0 new skips** (the 3 node skips are identical pre-existing skips on both trees).
- `npm run build -w apps/web` (runs `tsc -b && vite build && node scripts/check-csp.mjs`) exit **0** on final `88c7e3bd`. ESLint `--max-warnings 0` exit 0 on the new test files. (The 4 non-`apps/web` file differences in `git diff pre-K3..final` outside the 6 squash commits belong to other authors' concurrent merges; union of files touched by the six K3 squash commits is exactly the 9 `apps/web` files below.)

## Mutations killed per screen (all mutants restored byte-identically, sha256 verified)
- **S03 signup** (`signup-page.tsx`, D1): **6/6 killed** (phone/OTP `dir="ltr"` and related RTL mutations).
- **S05 branch list / add dialog** (`add-clinic-dialog.tsx`, D2): **6/6 killed** (focus-return/close/Escape mutations).
- **S05 `ClinicsPage` page states** (`clinics-page.tsx`, D6, test-only): **6/6 killed** — `tabIndex={0}`->`-1`, `role="button"`->`role="row"`, drop `canManageClinic &&` on Add gate, active filter -> `filter(() => true)`, clear-filters `disabled` -> `disabled={false}`, error gate `isError ?` -> `false ?` (each failed the suite with rc 1).
- **S06 org users** (`admin-org-users-panel.tsx`): D3 **6/6** (dialog focus return), D4 **6/6** (email `dir="ltr"` removal/RTL), D5 **6/6** (label/select `htmlFor`/`id` associations) killed.

## Final real-Chromium + axe verification on merged `origin/main` `88c7e3bd` (MEASURED, exit 0)
Playwright real Chromium (esbuild bundle of actual components, `@axe-core/playwright` tags `wcag2a,wcag2aa`): **`result: PASS`, `axeRenders: 38`, `axeViolations: 0`, `pageErrors: 0`**, verified in both `en` and `ar`:
- S03: phone and OTP `dir=ltr` attribute and computed; keyboard Tab phone -> Send OTP -> Enter advances to OTP; flag-off and permission-denied 403 render error and stay on step 0.
- S05: active/read-only (`canManageClinic=false` hides Add and view switcher, keeps rows)/LITE flag-off gate/role-block redirect/403 error states; Add dialog Tab+Shift+Tab focus trapped; Escape AND Cancel return focus to the exact trigger.
- S06: invitation input and submit gating, email spans `dir=ltr` attribute and computed; plan-limit 402 neutral state and role-block gate verified with **zero** `POST /admin/users`; Create user dialog Tab+Shift+Tab trapped and Escape + close button return focus to exact trigger; axe label/select-name violations from earlier pass now 0.

## Five defect PRs and one test-only PR — rationale per defect
1. **D1 PR 724** (`signup-page.tsx`): phone and OTP inputs inherited RTL direction on Arabic pages (digit order/alignment wrong); added `dir="ltr"` to `#phone` and `#otp` + new render test (6 tests).
2. **D2 PR 727** (`add-clinic-dialog.tsx`): closing the add-branch dialog did not reliably restore focus to the opening trigger; fixed focus return + new render test (6 tests).
3. **D3 PR 729** (`admin-org-users-panel.tsx`): closing admin user dialogs left focus detached instead of returning to trigger; fixed focus return + new render test (5 tests).
4. **D4 PR 730** (`admin-org-users-panel.tsx`): user emails rendered without LTR isolation inside Arabic RTL text; wrapped email in `<span dir="ltr">` + new render test (3 tests).
5. **D5 PR 731** (`admin-org-users-panel.tsx`): real Chromium axe run proved 3 label and 1 select-name violations in the S06 create-user dialog (empty accessible names on `#org-user-email`, `#org-user-password`, `#org-user-name`, and role `select`); bound 4 `htmlFor`/`id` pairs + new render test (4 tests).
6. **D6 PR 732** (NEW test only `clinics-journey-states.render.test.ts`, 5 tests): gave S05 `ClinicsPage` committed page-level tests (active vs INACTIVE branch filtering, read-only permission gating, keyboard `role=button`/`tabIndex=0` row semantics, filter aria-labels and initial disabled clear, error state) since D2's tests covered the dialog component rather than the page.

## Separate statuses
implemented: BUILT
tested: FIXTURE_TESTED
merged: MERGED
deployed: NO

[creative-tools] Six creative MCPs considered (UI8, HorizonX, 21st.dev, Spline, UberDesigner, Forge by UI8): all skipped for attribute/focus/label-only accessibility fixes on existing design-system components (proportionality rule); 0 calls, 0 credits/quota used. Shared lookup cache not accessed (private findings root untouched).

Claims row updated on `origin/main` (commit `2d4205db6`): all K3 paths released; `kimi` row count verified = 1 via `parseClaims`. Worktree `kimi-w592-k3` removed non-force (clean status, `node_modules` removed first), all six local and remote `kimi/w592-k3-*` branches deleted (`git ls-remote` confirms none left).

Checkpoint: repo `mshall/kiorly-clinic`; branch `kimi/onboard` (K3 branches deleted, K3 worktree removed); PRs 724/727/729/730/731/732 all MERGED (final squash `88c7e3bd88206efdc5dc010747ba9e273b97306d`); CI on all six exact heads green incl. `ci-required` success; K7 Clinic vectors still held local in `kimi-k7-vectors-web` pending K7 audit MD overlap release; next action W592-K4 (claims-check first).

Timestamp: 2026-12-26T12:11:34Z
