# claude-w666: Phase B T3 owner routing read (27 Dec 2026)

Scope: read-only analysis, one document `_docs/separation/AH_C2_OWNER_ROUTING_READ_2026-12-27.md`.

## How it was done
Static read of marketplace `app.module.ts` roots, the platform library `service-profile.ts`, the zone map, and the workspace compose and Caddy files (read through `gh api`, no host access). Route counts come from a decorator scan of the controller files of the 66 module directories; verdicts from import edges. The method is in section 8 of the document.

## Gotchas
- Method decorators often share a line with `@Public()` and `@Header(...)`; a line-start regex that expects one decorator per line undercounts routes by about half.
- A relative import such as `../policy/` inside `growth/` points at `growth/policy`, not the library module; resolve paths before counting importers.
- The owner container and the Marketplace service are the same container today; do not look for a separate process.
