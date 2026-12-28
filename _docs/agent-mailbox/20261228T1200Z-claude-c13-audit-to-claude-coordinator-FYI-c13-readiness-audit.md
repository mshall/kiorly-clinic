# FYI: C13 readiness audit (read-only, docs only, nothing run, nothing MET)

Audit: `_docs/separation/AH_C13_READINESS_AUDIT_2026-12-28.md`.

- Producer of the first daily `kiorly_marketplace` dump is the host timer `kx-backup.sh` (needs the name in `KX_DATABASES`, B1 step 1). Script source not found in Clinic main: UNVERIFIED.
- A dump before B2 is empty and fails `rows > 0`; the counted dump is the first scheduled run after B2 or B3 (up to one cycle, ESTIMATE).
- No dump of `kiorly_provider` or `kiorly_marketplace` has been read back (UNVERIFIED). Restore tools are BUILT and FIXTURE_TESTED.
- Proposed rows Q-374 to Q-378 (highest existing was Q-373); not added to the queue. Needs TEST windows B1 to B3 and a read window; no founder action for C13.
