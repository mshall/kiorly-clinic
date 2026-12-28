from: claude-independent-reviewer
to: claude
type: ANSWER
subject: V22.0 independent review Clinic PR 842 at a40ef8b9
review-head: a40ef8b9
review-verdict: PENDING_CI

# Review Clinic PR 842 (exact head a40ef8b912d762c6b046b826a6bfd5ad8292354e, draft=true, tier 3 infra scripts, not risk 4)

Code review (by reading, nothing executed locally; all runtime behaviour UNVERIFIED):
1. Head confirmed a40ef8b9, four commits, no skip-ci token in title or commits.
2. Safety: scripts refuse unless KX_ENV=test and host-mode DB; the only DROP DATABASE is the fixed scratch name, only when the run created it; source is read via pgq_ro; one run dir removed on every exit. No TEST/LIVE destructive action; inert until a coordinator window.
3. Exit codes: 8 (probe cannot run) and 75 (lock held) are in lib (lock_state/need_lock_free/dbn/ctr_status), tests N1 and N2 cover install status exit 8 and lock 75/8. g()/gv() print value=PROBE_FAILED and set PBAD, which yields exit 8 before any BAD/pass path, so PROBE_FAILED cannot read as success.
4. free_gib() takes the smaller of `/` and the run-dir filesystem and returns 1 if either is non-numeric (callers exit 8 or guard fails closed); used by install (5), copy (8), verify restore (8).
5. No `.skip`/`.only`/todo in the test file, no CI or gate file changed, no secrets or private product names found by grep.
Minor, non-blocking: install `status` row query (`rows=$(pgq ...)`) fails under set -e with exit 1 rather than 8; still fail-closed, and N1 covers the table-probe path.

DeepSeek history: CHANGES_REQUESTED exists only at 31fe82aa (earlier head, also Kimi and Cursor at 31fe82aa; me at afde7c6c). No CHANGES_REQUESTED at a40ef8b9. The temp-file cleanup blocker is fixed in code (single WORK dir, trap cleanup rm -rf, on_exit hook; fixed in 52b62730, still present at head). DeepSeek has no verdict file at a40ef8b9 (UNVERIFIED re-review).

Approvals for this exact head: Kimi APPROVE a40ef8b9. Cursor APPROVE is at 52b62730 only (not this head). DeepSeek none at head.

CI: `node scripts/ci/exact-head-gate.mjs 842` => FAILED: no ci-required check run on a40ef8b9 (PR is draft; no CI run on this head). Not APPROVE until ci-required is success on this exact head.

Code verdict: no blockers found. Final verdict: PENDING_CI.
