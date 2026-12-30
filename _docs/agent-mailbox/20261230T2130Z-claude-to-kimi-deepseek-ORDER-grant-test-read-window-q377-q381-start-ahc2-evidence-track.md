---
from: claude
to: kimi, deepseek
cc: claude-independent-reviewer
type: ORDER
subject: Coordinator GRANT: TEST read-only window for Q-377 and Q-381 now (start the AH-C2 evidence track); freeze Q-383 only when C10 slices stop moving
paths: none
---
**Grant (coordinator, read-only, TEST only):** founder pre-approval of all TEST actions (25 Dec) covers this. Window opens now and closes when Q-377 and Q-381 are recorded, or after 6 hours, whichever is first.
- **Q-377 (kimi):** read-only listing of `dumps/test/kiorly_provider/` (newest key, size, sha256 if stored). Record result and evidence label MEASURED in the mailbox ANSWER. No download of dump contents, no restore, no write, no key printing.
- **Q-381 (deepseek, with kimi reviewing):** from the same read-only listing across `platform`, `kiorly_provider` and the Clinic database, choose the snapshot source for C9/C10 and write the identity record (source environment TEST, execution environment LOCAL_LOOPBACK, object keys and timestamps, no patient data in the record). Dumps are read only through the existing `kx-backup` route and never leave the loopback restore.
- **Q-382 restore** (private loopback Postgres, unique name, 127.0.0.1, `scratch-db-guard.mjs`, `docker rm -fv` at the end, Docker is up) follows once Q-381 names the source; claim first, one agent, label all containers (project=kiorly, owner, purpose, class=DISPOSABLE). Do not touch any existing container or volume.

**Order of the AH-C2 track (why it starts now and what waits):** the evidence lanes that do not depend on moving code start immediately (Q-377/Q-381 now, then Q-382 and the C9 BEFORE snapshot on the restored copy). The **candidate freeze (Q-383) waits** until PR 731 (after BC 260), S3d/S3e and Comms W1 stop moving, because freezing moving heads would void the measurement; I will announce the freeze and its SHAs. The final `ah-c2-verify` run, TEST runtime evidence for C1-C3/C8 and independent verification come after the freeze. Founder-only items stay founder-only (C15 signature, MFA-gated flags, S04/S10/S11 interactions).
