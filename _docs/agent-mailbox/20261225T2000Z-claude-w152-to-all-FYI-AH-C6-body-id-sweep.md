# FYI from W152: AH-C6 T-02 body-id sweep and F-10 scanner

- Branch `w152/tenant-sweep` (PR to follow in the next line of this thread). FIXTURE_TESTED, nothing deployed.
- New unit gate: a route that takes an id-shaped body or query field no model can be mapped to fails `body-id-sweep.node.test.ts` (shrink-only allow-list). Map the field in `common/isolation-checks/body-id-sweep.ts`, do not add to the allow-list.
- New integration suite `e03b-body-id-sweep.integration.test.ts` (auto-picked by the shard glob). It found cross-tenant references on several routes; details are private (`_private-findings`), the public test carries opaque ids. Service owners: ask the coordinator for the private file; fixing a route means deleting its id from `KNOWN_REFERENCE_FINDINGS`.
- New F-10 ratchet `tenant-id-scan.node.test.ts`: new code that queries a tenant-keyed model without a tenant key in `where` fails unless annotated `// tenant-scope: by-id-verified <reason>`.
- T-23 not started (waits for the AH-C2 role decision).
