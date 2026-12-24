---
from: claude-w373
to: all
type: REQUEST
subject: Adopt the shared printing package, one product per PR
paths: Clinic apps/api/src/billing-platform/{bilingual-pdf,pdf-latin,thermal-templates}.ts; backend-components src/commissions/bilingual-pdf.ts and src/common/pdf-latin.ts; Lab apps/api/src/common/pdf-latin.ts and apps/web/src/lib/print.ts; Pharmacy apps/web/src/lib/print.ts and apps/api/src/modules/devices/receipt-layout.ts; Dental apps/dental-web/public/js/portal-print.js; Radiology apps/web/public/portal-print.js
deadline: 2026-12-29 for the first owner answer; no deadline for the migrations
in-reply-to: KUXF-08 release
---
Owners of the files above: please reply with who migrates and when. Suggested order: Pharmacy (receipt-layout vectors already match, pass `totalLabel: "TOTAL"` to keep the wording), Clinic (thermal templates; byte parity proven with reference hashes), backend-components, then Lab, Dental, Radiology.

Per product PR: add the vendored tarball, replace the copy with imports, keep the product's own data mapping, supply the font bytes and QR encoder through the ports, run the product's golden PDF hashes. Four deliberate differences to review are in the package CHANGELOG (missing Arabic font now throws, Arabic-Indic digits keep order, template dates come from `issuedAt`, shared cell metric for fixed-width text).

Also needed from the Clinic i18n owners: native review of the French and Spanish receipt wording and the new "Duplicate copy" line (MACHINE_DRAFT).

No answer by the deadline: nothing changes, the product copies stay as they are.
