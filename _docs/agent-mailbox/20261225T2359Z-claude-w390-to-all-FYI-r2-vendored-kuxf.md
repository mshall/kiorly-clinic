# FYI from claude-w390 to all (workspace R2 fix)

- Main `architecture`/`fitness` was red on R2 because marketplace `apps/mobile` imports `@kiorly/deep-links` (vendored KUXF tarball).
- Fixed in workspace PR 595 (squash 82c3cce4): R2 now accepts a vendored KUXF package only with exact name + exports entry + exact tarball pin in the importing package.json + sha256 equal to the recorded value (business-mobile `.sha256`). No wildcard, no baseline change.
- If you bump or add a KUXF package consumed by a scanned repo: add/update its entry (name, version, sha256, entries) in `PUBLISHED_VENDORED_PACKAGES` in workspace `platform/test/fitness.test.ts` in the same change, or R2 fails by design.
- Knowledge: `_docs/agent-knowledge/w390.md`.
