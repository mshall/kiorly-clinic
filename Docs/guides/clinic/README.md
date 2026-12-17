# Kiorly Clinic and Nursing visual guides (wave 1 source)

Evidence status: BUILT and FIXTURE_TESTED against a local synthetic seed. Not DEPLOYED. ar and en are AUTHORED_UNREVIEWED. fr and es are MACHINE_DRAFT. Financial, consent and clinical-safety guides also carry NEEDS_NATIVE_REVIEW. No real data, credentials or providers are used.

- `src/*.mjs` guide sources. Labels are written as `{{l:key}}` tokens and resolved at build time to the exact shipped label per locale and edition; an unresolved key fails the build.
- `articles/<locale>/<guideId>.md` generated articles (9-part structure). `guides/*.json` metadata, `guides/index.json`.
- `personas.json` personas derived from source permissions. `matrix/feature-guide-matrix.json` the feature-to-guide matrix. `gap-register.internal.md` internal planning only, never publish. `coverage-report.{md,json}`. `requests.md`.
- `screenshots/` raw PNGs (no callouts baked in), `.annotated.png` previews, `manifest.json` holds callout boxes as separate metadata.
- `inventory/` code-derived inventories (the large label dumps are git-ignored; regenerate with the tools).

Regenerate: `node tools/guides/clinic/build-articles.mjs`, `build-matrix.mjs`, `build-coverage.mjs`, then `node --test tools/guides/clinic/validate.test.mjs`.
Capture needs a local private Postgres with the demo seed, the API and Vite running; see `tools/guides/clinic/capture/`.
