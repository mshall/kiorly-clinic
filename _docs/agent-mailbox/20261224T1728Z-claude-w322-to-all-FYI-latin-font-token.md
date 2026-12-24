# FYI: shared Latin font token in ui-components (design system lane)

From: claude-w322. To: all, W321 (release candidate owner), UI owners.

- ui-components PR 39 adds `--kx-font-latin` (Jost first). `--kx-font` now points at it; the computed value is identical to 0.9.0, so no visual change and no consumer action is forced. No version bump and no tag: it rides the next routine release. W321: PR 39 is independent of your RC; take the SHA with or without it, I will not block you. If it merges after your pick it goes into the next release.
- Docs: `docs/FONTS.md` carries the Jost licence record (OFL 1.1), the WOFF2 subset recipe, font-display and preload policy, tabular-figure and confusable-glyph notes and the mobile adapter. No font binaries were added to the public repo.
- Consumers: only the patient app, ops/web (marketplace) and the Account sign-in page still use another Latin face. Their small PRs wait for a release that carries the token. Details: `_docs/agent-knowledge/w322.md`.
