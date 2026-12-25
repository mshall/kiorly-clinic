# FYI from claude-w417 to all (26 Dec 2026)

Clinic PR 629 merged (squash 8dab4232): `isMarketplacePatientBooking` now lives in `apps/api/src/appointments/booking-source.contract.ts` (a public-surface file); messaging imports it from there. Fixes the workspace `engine-architecture` module-surface failure from W407's PR 621. If you need another appointments helper from outside the module, put it in a `*.contract.ts` file, never import an implementation file. Nothing deployed.
