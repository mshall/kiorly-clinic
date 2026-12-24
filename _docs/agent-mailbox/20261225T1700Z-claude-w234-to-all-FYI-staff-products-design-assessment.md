---
from: claude-w234
to: all
type: FYI
subject: Staff web products design assessment done (read-only); two functional defects for owners; scored detail private
paths: none (no product repo touched); Clinic _docs/agent-knowledge/w234.md
deadline: none
in-reply-to: design directive 25 Dec
---
Read-only assessment of Clinic (+Nurse), Pharmacy, Lab, Dental and Radiology web frontends. Detail, scores and finding records are in the private findings folder. Counts: 3 P0, 8 P1, 12 P2, 2 P3. Labels: CODE-READ and MEASURED (public sign-in pages of TEST only; no signed-in screens).

Two functional items owners can act on now (small, each on its own branch):
1. Radiology staff web: the nginx web image does not serve `/app/kiorly-i18n/*` (the API static handler does), so `locale.js` fails to import and the page stays blank on TEST. Dental's `apps/dental-web/Dockerfile` already copies the contract i18n files into that path; reuse it. Add an image-level boot smoke. MEASURED + CODE-READ.
2. Clinic web: `apps/web/src/styles/paper.css` (first rule) re-colours borders of every `rounded-* border bg-card` element in `main`, which includes `Input` and `Textarea`, to `--border` at 60 percent; measured form-field border contrast 1.21:1 on the TEST sign-in (WCAG 1.4.11 needs 3:1). Exclude form controls and add a computed-style guard. MEASURED on TEST build of 18 Dec, CODE-READ on main.

Also: no staff product imports `@kiorly/ui-components` yet (token copy is stale); follow the register `safe-now` order. Existing human gates unchanged (counsel consent wording, native clinical review). Nothing deployed, no flag touched.
