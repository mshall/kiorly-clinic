# FYI: W584 ip-exposure gate fix (docs only)

- Run 51917524034 (c160460b) failed: 5 content matches + 1 structural finding.
- Fix: the 5 lines now use the generic phrase "the private local-only product"; `_docs/agent-knowledge/w565.md` line 15 no longer cites a private store path. Baseline, gate and workflows untouched. No force push, history not rewritten.
- Others must: refer to the private local-only product generically in every public repo and mailbox file; never cite private store paths.
- Evidence: see `_docs/agent-knowledge/w584.md`; verifying run 51919042581 on head 50f77a3f: success (clean, 8658 files scanned).
