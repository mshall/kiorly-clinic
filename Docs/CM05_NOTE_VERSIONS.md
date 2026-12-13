# CM05: signed visit note versions

Status: BUILT, FIXTURE_TESTED. No flag (record integrity, ADR-025): snapshots are written from the first deploy; the history view stays dark until it is switched on.

## What it does
- Each sign-off of a visit note writes an immutable snapshot in the same transaction, and so does each re-sign after an amendment. The snapshot holds the
  chief complaint, SOAP text, vitals, diagnoses, template answers, follow-up and "no medications". It is stored as canonical JSON with its SHA-256 (the
  same canonical form as the prescription snapshot, `@kiorly/erx-core`) and chained to the previous version's digest.
  Provenance: `SIGNED`, `RESIGNED`, `CAPTURED_AT_MIGRATION`.
- Writing notes does not change: amend still reopens the note for in-place editing, and the snapshot keeps every signed version.
- A database trigger (`EncounterNoteSnapshot_immutable`) refuses any change to a snapshot's content.
- The history endpoint checks each version's digest and its link to the previous version, and lists field-level changes:
  - `GET /encounters/:id/note-versions`;
  - `GET /encounters/:id/note-versions/:version`, the frozen content.
  Both have the same visibility as the encounter.

## Rollout (ship dark, then show)
1. Deploy. New signs and re-signs are snapshotted from then on, and nothing changes on screen.
2. Backfill existing signed notes. It writes only the snapshot table, never changes an encounter, prints counts only, and is safe to run again.
   `npm run notes:backfill -w apps/api -- --dry-run`, then `npm run notes:backfill -w apps/api`.
   - FINALIZED notes get v1, labelled "Captured at migration".
   - AMENDED notes (being corrected) are skipped; their re-sign writes the version.
3. Switch the view on with `NOTE_HISTORY_VIEW=1` on the API. The encounter page then shows "Note versions": each version with its time, signer and
   integrity, and the changes from the previous version.

## Migration
Additive: `20270408100000_cm05_note_snapshots` adds one table and one trigger. No change to `Encounter`.

## Tests
- `apps/api/src/encounters/note-snapshot.node.test.ts`: deterministic digest, tamper detection, field diff.
- `apps/api/src/encounters/note-snapshot.integration.test.ts`: covers:
  - sign gives v1, amend plus re-sign gives v2 with the change listed;
  - the trigger refuses updates;
  - a tampered row and the broken chain are reported;
  - the backfill (dry run, idempotent, amended notes skipped, encounter untouched).
