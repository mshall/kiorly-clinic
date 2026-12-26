# Seed, fixture and migration Lambda contract (W597, founder P0 26 Dec 2026)

Rule: an unsupported payload is rejected. No handler falls back to a full seed, and nothing runs `prisma migrate deploy` unless the request names the `migrate` operation (demo handler: lists the `migrate` step).

Code: `infra/lambda/db-seed/seed-contract.mjs` (validation, pure), `seed-exec.mjs` (one executor per operation), `run.mjs` (handler), `infra/lambda/demo-seed/run.mjs` (demo handler, non-production only), caller `scripts/seed-invoke.mjs`. Tests: `infra/lambda/db-seed/run.test.mjs`, `infra/lambda/demo-seed/run.test.mjs`, `scripts/seed-invoke.test.mjs`.

## Request (protocol 2)
`{ "protocol": 2, "operation": "<op>", "dryRun": false, "target": { "environment": "<declared>", "database": "<name>" }, "artifactVersion": "<image version>", "args": { ... } }`

| Operation | Handler | Effect | args |
|---|---|---|---|
| `describe` | both | read only: contract, operations, version | none |
| `migrate` | db-seed | `prisma migrate deploy` only | none |
| `seed` | db-seed | migrate STATUS check (read only), enum repair, seed script; never migrates | none |
| `demo.seed` | demo-seed | listed steps among `migrate`, `base`, `sync`, `demo` (no default list) | `steps` (required), `reset`, `env` |
| `fixture.kx-test-only-plan` | both | synthetic TEST_ONLY pricing fixture, own CLI only | `action` ensure or retire, `ownerPassword` (ensure, >= 16 chars) |
| `fixture.kx-e2e-org` | both | throwaway e2e organisation, own CLI only | `action`, `ownerPassword`, `businessOnly` |

Documented legacy shapes still accepted (fixtures only, plus `{steps, reset?, env?}` on the demo handler): `{kxE2eOrg, ownerPassword, kxE2eBusinessOnly?}`, `{kxTestOnlyPlan, ownerPassword}`. They are mapped explicitly, flagged `legacy` in the plan, and still checked against the function scope. `SEED_LEGACY_PAYLOAD=deny` switches them off. Empty payloads, unknown keys and operations, and the old implicit full seed are rejected with a stable `code` (`EMPTY_PAYLOAD`, `UNSUPPORTED_PAYLOAD`, `UNKNOWN_OPERATION`, `UNKNOWN_KEY`, `PROTOCOL_MISMATCH`, `ARTIFACT_MISMATCH`, `ENV_MISMATCH`, `DB_MISMATCH`, `OPERATION_NOT_ALLOWED`, ...).

## Checks before any write (in this order)
1. payload shape, protocol, operation, argument validation (offline)
2. operation scope: `SEED_ALLOWED_OPERATIONS` of the function (unset means only `describe`)
3. declared environment (`SEED_TARGET_ENV`, `KIORLY_ENV`, `ENV_TAG`); fixtures refused in a production environment; `target.environment` must match
4. artifact version: `artifactVersion` must equal `SEED_ARTIFACT_VERSION` of the image (`unversioned` or empty refuses every write)
5. database identity: credentials are read (read only) and the database name must equal `SEED_EXPECTED_DB_NAME` and `target.database`
6. `dryRun: true` stops here and returns the execution plan (`plan.steps`, `plan.checks`, `plan.implicitMigration: false`); argument values never appear in the plan or the log

## Callers
`node scripts/seed-invoke.mjs --function <name> --operation <op> [--dry-run] [--arg k=v] [--secret-arg k=ENV_VAR]`. A preflight reads the function configuration and refuses to send anything unless the function runs the image handler name `seed-v2.handler` or `demo-seed-v2.handler` (these files exist only in a strict image, so an older image cannot load them; W613), also declares `SEED_HANDLER_PROTOCOL=2`, has a real artifact version (not `local`), allows the operation, and for fixtures is not production-class (prod, production, prd, live, pilot, prod-eu, normalised). `artifactVersion` is an infrastructure label, not proof of the image; the handler name is the image-carried identity. Child process output is redacted before logging. an image from before W597 ignores unknown keys and runs migrate plus the full seed, so it must never receive a new payload. `scripts/cicd-post-deploy-seed.sh` and the deploy workflow now call `migrate` then `seed` as two invocations.

## Not done here (needs a governed deploy or a separate change)
- Deploying this image to any stack. Until a function runs this image its old behaviour is unchanged.
- Separate Lambda functions and IAM roles per operation class. The operations are separated in code and scoped per function by `SEED_ALLOWED_OPERATIONS`; one function per class is an infrastructure change.
- Moving the existing fixture callers (`scripts/business-only/journey/*`) to protocol 2 with the preflight.
