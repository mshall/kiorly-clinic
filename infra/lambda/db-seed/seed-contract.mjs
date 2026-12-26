/**
 * Strict, fail-closed request contract shared by every seed / fixture / maintenance Lambda handler (W597, founder P0 26 Dec 2026).
 *
 * Rule: a payload the handler does not recognise is REJECTED. There is no default path. In particular nothing here (or in a handler built on it)
 * falls back to a full seed, and nothing runs `prisma migrate deploy` unless the request names the `migrate` operation (or, in the demo
 * handler, lists the `migrate` step explicitly).
 *
 * Pure module: no AWS, no child process, no file access. Validation is offline and deterministic so it can be unit-tested without a database.
 *
 * Request (protocol 2):
 *   { "protocol": 2, "operation": "<name>", "dryRun": false,
 *     "target": { "environment": "<declared env>", "database": "<database name>" },
 *     "artifactVersion": "<version the infrastructure declares for this image (SEED_ARTIFACT_VERSION; a label, not proof of the image: the caller preflight checks the image handler name instead)>",
 *     "args": { ...operation specific, validated, unknown keys rejected } }
 *
 * Handler environment (set by infrastructure, never by the caller):
 *   SEED_TARGET_ENV | KIORLY_ENV | ENV_TAG   declared environment (required for every write)
 *   SEED_EXPECTED_DB_NAME                    database this function may write to (required for every write)
 *   SEED_ARTIFACT_VERSION                    version of this image (required for every write)
 *   SEED_ALLOWED_OPERATIONS                  comma list of operations this function may run (unset = only "describe")
 *   SEED_LEGACY_PAYLOAD                      "deny" turns the documented legacy fixture shapes off
 */

export const PROTOCOL = 2;
/**
 * Production-class environment names, ONE shared rule (W613 F2, W626 N1): normalised (trim, lower case) and matched by family with or without a separator,
 * so prod-eu, production-eu, prod_1, prod1, prodeu, live2, pilot1 are all refused. `product...` (product-lab) and `preprod` are not.
 * Consumers: this contract, the demo handler and the caller preflight (scripts/seed-invoke.mjs) import it; the API guard carries the byte-identical pattern (a test pins it).
 */
export const normaliseEnvName = (v) => String(v ?? "").trim().toLowerCase();
export const PRODUCTION_CLASS_RE = /^(production|prod(?!uct)|prd|live|pilot)/;
export const isProductionClass = (v) => PRODUCTION_CLASS_RE.test(normaliseEnvName(v));
/** Artifact versions that are never a real image identity. "local" is only tolerated when the handler itself runs under NODE_ENV=test. */
const NO_VERSION = (v, env) => !v || normaliseEnvName(v) === "unversioned" || (normaliseEnvName(v) === "local" && normaliseEnvName(env.NODE_ENV) !== "test");
const TOP_KEYS = new Set(["protocol", "operation", "dryRun", "target", "artifactVersion", "args"]);

export class SeedContractError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "SeedContractError";
    this.code = code;
  }
}

const fail = (code, message) => {
  throw new SeedContractError(code, message);
};

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/** Argument validators (return the normalised value or throw). */
export const arg = {
  enumOf: (values) => (v, key) => {
    if (typeof v !== "string" || !values.includes(v)) fail("MALFORMED_ARGUMENT", `args.${key} must be one of: ${values.join(", ")}`);
    return v;
  },
  boolean: (v, key) => {
    if (typeof v !== "boolean") fail("MALFORMED_ARGUMENT", `args.${key} must be a boolean`);
    return v;
  },
  secretString: (minLength) => (v, key) => {
    if (typeof v !== "string" || v.length < minLength) fail("MALFORMED_ARGUMENT", `args.${key} must be a string of at least ${minLength} characters`);
    return v;
  },
  stringArrayOf: (values) => (v, key) => {
    if (!Array.isArray(v) || v.length === 0) fail("MALFORMED_ARGUMENT", `args.${key} must be a non-empty array`);
    for (const s of v) if (typeof s !== "string" || !values.includes(s)) fail("MALFORMED_ARGUMENT", `args.${key} entries must be among: ${values.join(", ")}`);
    if (new Set(v).size !== v.length) fail("MALFORMED_ARGUMENT", `args.${key} must not repeat a step`);
    return [...v];
  },
  stringMapOf: (allowedKeys) => (v, key) => {
    if (!isPlainObject(v)) fail("MALFORMED_ARGUMENT", `args.${key} must be an object`);
    for (const [k, val] of Object.entries(v)) {
      if (!allowedKeys.includes(k)) fail("UNKNOWN_ARGUMENT", `args.${key}.${k} is not an accepted key`);
      if (typeof val !== "string") fail("MALFORMED_ARGUMENT", `args.${key}.${k} must be a string`);
    }
    return { ...v };
  },
};

const declaredEnvironment = (env) => {
  for (const k of ["SEED_TARGET_ENV", "KIORLY_ENV", "ENV_TAG"]) {
    const v = env[k]?.trim().toLowerCase();
    if (v) return v;
  }
  return "";
};

const allowedOperations = (env) =>
  new Set(
    String(env.SEED_ALLOWED_OPERATIONS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );

function parseArgs(operation, spec, rawArgs) {
  const declared = spec.args ?? {};
  const args = rawArgs === undefined ? {} : rawArgs;
  if (!isPlainObject(args)) fail("MALFORMED_PAYLOAD", "args must be an object");
  for (const k of Object.keys(args)) if (!(k in declared)) fail("UNKNOWN_ARGUMENT", `args.${k} is not accepted by operation ${operation}`);
  const out = {};
  for (const [k, def] of Object.entries(declared)) {
    if (args[k] === undefined) {
      if (def.required) fail("MISSING_ARGUMENT", `args.${k} is required by operation ${operation}`);
      continue;
    }
    out[k] = def.validate(args[k], k);
  }
  if (spec.refine) spec.refine(out);
  return out;
}

/**
 * @param event  the raw invocation payload
 * @param env    the handler's process environment
 * @param handlerSpec { name, operations: { [op]: { kind: "read"|"migration"|"seed"|"fixture", writes, args, steps(args) } }, legacy?(event) }
 * @returns the validated execution plan (never contains argument values that are secrets)
 */
export function validateRequest(event, env, handlerSpec) {
  if (event === undefined || event === null) fail("EMPTY_PAYLOAD", "an empty payload is rejected: name an operation explicitly (no default seed, no implicit migration)");
  if (!isPlainObject(event)) fail("MALFORMED_PAYLOAD", "the payload must be a JSON object");
  if (Object.keys(event).length === 0) fail("EMPTY_PAYLOAD", "an empty payload is rejected: name an operation explicitly (no default seed, no implicit migration)");

  let request;
  let legacy = false;
  if ("protocol" in event || "operation" in event) {
    for (const k of Object.keys(event)) if (!TOP_KEYS.has(k)) fail("UNKNOWN_KEY", `unknown payload key: ${k}`);
    if (event.protocol === undefined) fail("MISSING_PROTOCOL", `protocol is required (this handler speaks protocol ${PROTOCOL})`);
    if (event.protocol !== PROTOCOL) fail("PROTOCOL_MISMATCH", `payload protocol ${JSON.stringify(event.protocol)} is not supported by this handler (protocol ${PROTOCOL})`);
    if (event.operation === undefined) fail("MISSING_OPERATION", "operation is required");
    if (typeof event.operation !== "string" || !Object.hasOwn(handlerSpec.operations, event.operation)) fail("UNKNOWN_OPERATION", `unsupported operation: ${JSON.stringify(event.operation)}`);
    if (event.dryRun !== undefined && typeof event.dryRun !== "boolean") fail("MALFORMED_PAYLOAD", "dryRun must be a boolean");
    request = { operation: event.operation, dryRun: event.dryRun === true, target: event.target, artifactVersion: event.artifactVersion, rawArgs: event.args };
  } else {
    const mapped = handlerSpec.legacy?.(event);
    if (!mapped) fail("UNSUPPORTED_PAYLOAD", `the payload shape is not a supported operation (keys: ${Object.keys(event).sort().join(", ")}); nothing was run`);
    if (String(env.SEED_LEGACY_PAYLOAD ?? "").toLowerCase() === "deny") fail("LEGACY_PAYLOAD_REJECTED", "legacy payload shapes are switched off on this function (SEED_LEGACY_PAYLOAD=deny)");
    legacy = true;
    request = { operation: mapped.operation, dryRun: false, target: undefined, artifactVersion: undefined, rawArgs: mapped.args };
  }

  const spec = handlerSpec.operations[request.operation];
  const args = parseArgs(request.operation, spec, request.rawArgs);

  // operation scope: this function may only run what its infrastructure allows (narrow permissions); "describe" is always allowed
  if (request.operation !== "describe" && !allowedOperations(env).has(request.operation)) {
    fail("OPERATION_NOT_ALLOWED", `operation ${request.operation} is not enabled on this function (SEED_ALLOWED_OPERATIONS)`);
  }

  const environment = declaredEnvironment(env);
  const checks = [];
  if (spec.writes) {
    if (!environment) fail("ENV_UNDECLARED", "the function does not declare its environment (SEED_TARGET_ENV / KIORLY_ENV / ENV_TAG): refusing every write");
    if (spec.kind === "fixture" && [environment, env.SEED_TARGET_ENV, env.KIORLY_ENV, env.ENV_TAG].some(isProductionClass)) {
      fail("ENV_PRODUCTION_FIXTURE", "synthetic fixtures are refused in a production environment");
    }
    if (!env.SEED_EXPECTED_DB_NAME?.trim()) fail("DB_IDENTITY_UNCONFIGURED", "the function does not declare the database it may write to (SEED_EXPECTED_DB_NAME): refusing every write");
    const version = env.SEED_ARTIFACT_VERSION?.trim();
    if (NO_VERSION(version, env)) fail("ARTIFACT_UNVERSIONED", "this function carries no usable artifact version (SEED_ARTIFACT_VERSION missing, unversioned or the local placeholder): refusing every write");
    if (!legacy) {
      if (!isPlainObject(request.target)) fail("MISSING_TARGET", "target { environment, database } is required for an operation that writes");
      for (const k of Object.keys(request.target)) if (k !== "environment" && k !== "database") fail("UNKNOWN_KEY", `unknown target key: ${k}`);
      if (typeof request.target.environment !== "string" || typeof request.target.database !== "string" || !request.target.environment || !request.target.database) {
        fail("MALFORMED_TARGET", "target.environment and target.database must be non-empty strings");
      }
      if (request.target.environment.trim().toLowerCase() !== environment) fail("ENV_MISMATCH", `target.environment does not match the environment this function serves`);
      if (typeof request.artifactVersion !== "string" || !request.artifactVersion) fail("MISSING_ARTIFACT_VERSION", "artifactVersion is required for an operation that writes");
      if (request.artifactVersion !== version) fail("ARTIFACT_MISMATCH", "artifactVersion does not match the version of this image");
      checks.push("environment", "database-identity", "artifact-version");
    } else {
      checks.push("environment", "database-identity(function-side only)");
    }
    checks.push("operation-scope");
  } else {
    if (!legacy && request.target !== undefined && !isPlainObject(request.target)) fail("MALFORMED_TARGET", "target must be an object");
    checks.push("operation-scope");
  }

  return {
    protocol: PROTOCOL,
    handler: handlerSpec.name,
    operation: request.operation,
    kind: spec.kind,
    dryRun: request.dryRun,
    legacy,
    environment: environment || null,
    expectedDatabase: spec.writes ? env.SEED_EXPECTED_DB_NAME.trim() : null,
    payloadDatabase: !legacy && request.target ? request.target.database ?? null : null,
    artifactVersion: env.SEED_ARTIFACT_VERSION ?? null,
    checks,
    implicitMigration: false,
    steps: spec.steps(args),
    args, // handler-internal; use publicPlan() for anything that leaves the handler
    spec,
  };
}

/** The plan as returned to the caller and logged: no argument values (a fixture password never leaves the handler). */
export function publicPlan(plan) {
  const { args, spec, ...rest } = plan;
  return { ...rest, argKeys: Object.keys(args).sort() };
}

/** Called after the database credentials are read and before any write. */
export function assertDatabaseIdentity(plan, actualDatabaseName) {
  if (!plan.spec.writes) return;
  if (typeof actualDatabaseName !== "string" || !actualDatabaseName) fail("DB_MISMATCH", "the database name could not be determined from the credentials");
  if (actualDatabaseName !== plan.expectedDatabase) fail("DB_MISMATCH", "the credentials point at a different database than this function is allowed to write to");
  if (plan.payloadDatabase !== null && plan.payloadDatabase !== actualDatabaseName) fail("DB_MISMATCH", "target.database does not match the database the credentials point at");
}

/** Standard response for a rejection: ok false, a stable code, nothing executed. */
export function rejection(err) {
  const code = err instanceof SeedContractError ? err.code : "INTERNAL_ERROR";
  return { ok: false, rejected: err instanceof SeedContractError, code, error: err.message, executed: [] };
}

/** Synthetic fixture operations, shared by every handler that can run them (identical contract everywhere). */
const needsPasswordOnEnsure = (a) => {
  if (a.action === "ensure" && !a.ownerPassword) fail("MISSING_ARGUMENT", "args.ownerPassword (>= 16 characters) is required for action ensure");
};
const fixtureArgs = (extra = {}) => ({
  action: { required: true, validate: arg.enumOf(["ensure", "retire"]) },
  ownerPassword: { validate: arg.secretString(16) },
  ...extra,
});
export const FIXTURE_OPERATIONS = {
  "fixture.kx-test-only-plan": {
    kind: "fixture",
    writes: true,
    args: fixtureArgs(),
    refine: needsPasswordOnEnsure,
    steps: (a) => [{ name: `fixture-kx-test-only-plan:${a.action}`, writes: true, effect: "synthetic TEST_ONLY rows only" }],
  },
  "fixture.kx-e2e-org": {
    kind: "fixture",
    writes: true,
    args: fixtureArgs({ businessOnly: { validate: arg.boolean } }),
    refine: needsPasswordOnEnsure,
    steps: (a) => [{ name: `fixture-kx-e2e-org:${a.action}`, writes: true, effect: "throwaway e2e organisation only" }],
  },
};

/** The two documented legacy fixture shapes. Exact key sets only; anything else (including a full-seed request) is not mapped. */
export function legacyFixtureMapping(event) {
  const keys = Object.keys(event).sort().join(",");
  if (event.kxE2eOrg !== undefined && ["kxE2eOrg,ownerPassword", "kxE2eBusinessOnly,kxE2eOrg,ownerPassword", "kxE2eOrg"].includes(keys)) {
    return { operation: "fixture.kx-e2e-org", args: { action: event.kxE2eOrg, ownerPassword: event.ownerPassword, businessOnly: event.kxE2eBusinessOnly } };
  }
  if (event.kxTestOnlyPlan !== undefined && ["kxTestOnlyPlan,ownerPassword", "kxTestOnlyPlan"].includes(keys)) {
    return { operation: "fixture.kx-test-only-plan", args: { action: event.kxTestOnlyPlan, ownerPassword: event.ownerPassword } };
  }
  return null;
}
