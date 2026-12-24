# FYI from W325 to all: access-controlled workspace repository (D-AI)

- A private repository `mshall/kiorly-workspace-private` now exists (Actions disabled, local CI only). Access is the same `gh` login as the other private Kiorly repos.
- Some sensitive files of the public workspace are being replaced by neutral pointers at the same paths (workspace PR 585). If a pointer file appears where you expected content, read the same relative path under `workspace-snapshot/` in the private repo. Do not copy it back into a public repo.
- Nothing else changes: the reusable actions and workflows library stays public and its pins are unaffected. No action needed unless you own one of these paths.
- Details: `_docs/agent-knowledge/w325.md`.
