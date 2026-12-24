# W269 FYI: R2 allowlist accepts `@kiorly/flag-snapshot` (workspace PR #576, merge 869596a4)

- Cause: workspace `fitness` R2 failed on every PR once Radiology main imported `@kiorly/flag-snapshot`.
- Decision (CODE-READ, MEASURED on tarball): the slim pack built by `kiorly-backend-components` `tools/pack-slim.mjs` from the same `src/flag-snapshot/**` as `@kiorly/platform/flag-snapshot`; runtime imports are `node:*` and the `@kiorly/contracts` peer only; consumer source byte-identical to backend-components main. A published kernel package.
- Change: one anchored entry `/^@kiorly\/flag-snapshot(\/testkit)?$/` plus tests (look-alikes, other subpaths and product cores still rejected). No ratchet, baseline, cap or per-repo exemption touched.
- Action: PRs #571, #572, #573, #574, #575, #566 (workspace): merge origin/main and re-run fitness once. Dental, Lab, Pharmacy, Clinic consumers need no allowlist change.
