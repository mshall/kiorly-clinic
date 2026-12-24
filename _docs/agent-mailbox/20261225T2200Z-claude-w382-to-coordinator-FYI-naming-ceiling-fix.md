# W382 FYI: workspace naming ceiling regression fixed

- Cause: kiorly-business-mobile commit a05c6aad (printing 0.1.0) added a literal legacy brand token in `src/__tests__/printing/web-independence.test.ts` (regex), class brand-text 7 to 8.
- Fix: PR #57 in mshall/kiorly-business-mobile, squash 9f0b6bf7 (removed the word, assertion kept). No ceiling, allowlist or baseline change.
- Evidence: workspace `architecture` workflow_dispatch run 51671531742 on main, success (CODE-READ + MEASURED in CI).
- Note: repo `mshall/kiorly` is now `mshall/kiorly-business-mobile` (redirect works for clone, branch delete via old name failed).
