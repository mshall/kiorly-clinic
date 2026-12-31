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

/**
 * Q-440 G5: TEST-only issuer of one synthetic DIRECT_SITE client (apps/api/prisma/direct-site-synth.seed.ts). Defined here so every runtime shares one
 * contract, but NOT part of FIXTURE_OPERATIONS: only the Demo seed handler registers it, and no function lists it in SEED_ALLOWED_OPERATIONS yet.
 * No argument carries a secret: a hash, never a secret, may cross (action `issue`: the runner sends a bcrypt hash it computed itself, G5 J2' design rev 1,
 * `_docs/separation/G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md`). The child never creates a secret for `issue`, and only sanitizeDirectSiteSynthResult() output leaves
 * the handler; the client key and ids appear in the response of `issue` only and in no log line (directSiteSynthLogLine is the only logged projection).
 */
export const DIRECT_SITE_SYNTH_OPERATION = "fixture.direct-site-synth";
export const DIRECT_SITE_SYNTH_ACTIONS = Object.freeze(["ensure", "verify-pre", "verify-post", "retire", "describe", "issue"]);
export const DIRECT_SITE_SYNTH_TEST_ENVIRONMENTS = Object.freeze(["test", "demo", "kx-test"]);
/** The live pilot Clinic (clinic-platform-cell); same list in apps/api/prisma/direct-site-synth.seed.ts (a test pins both). */
export const DIRECT_SITE_SYNTH_PILOT_HOSTS = Object.freeze(["clinics.test.kiorly.com", "d92iz83i79c05.cloudfront.net"]);
export const DIRECT_SITE_SYNTH_RESULT_PREFIX = "DIRECT_SITE_SYNTH_RESULT ";
const DIRECT_SITE_SYNTH_PROBES = Object.freeze([
  "P1-slots-A1", "N1-slots-B1-org-off", "N2-slots-C-not-allowlisted", "N3-bad-signature", "N4-replayed-nonce", "N5-stale-timestamp", "N6-missing-headers", "N7-marketplace-route",
]);
const isVerify = (action) => action === "verify-pre" || action === "verify-post";

/** https only, no credentials, never a pilot host, never a production-labelled host. The value is never echoed in the error. */
const directSiteSynthBaseUrl = (v, key) => {
  const bad = () => fail("MALFORMED_ARGUMENT", `args.${key} must be the https base URL of a TEST host (never the pilot Clinic, no credentials)`);
  if (typeof v !== "string" || !v.trim()) return bad();
  let u;
  try {
    u = new URL(v.trim());
  } catch {
    return bad();
  }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (u.protocol !== "https:" || u.username || u.password || DIRECT_SITE_SYNTH_PILOT_HOSTS.includes(host)) return bad();
  if (host.split(/[.-]/).some((label) => isProductionClass(label) || label.includes("huawei"))) return bad();
  return v.trim();
};

/** bcryptjs output at cost 12 (22 salt + 31 hash characters). Fixed error text: the value is never echoed. */
const DIRECT_SITE_SECRET_HASH = /^\$2[ab]\$12\$[./A-Za-z0-9]{53}$/;
const directSiteSynthSecretHash = (v, key) => {
  if (typeof v !== "string" || !DIRECT_SITE_SECRET_HASH.test(v)) fail("MALFORMED_ARGUMENT", `args.${key} must be a bcrypt hash at cost 12`);
  return v;
};
/** A GitHub run id (or 0 for a manual break-glass run). Correlation only: it is asserted by the caller, never authenticated. Stored as a string. */
const directSiteSynthRunId = (v, key) => {
  const text = typeof v === "number" ? (Number.isSafeInteger(v) && v >= 0 ? String(v) : "") : v;
  if (typeof text !== "string" || !/^[0-9]{1,20}$/.test(text)) fail("MALFORMED_ARGUMENT", `args.${key} must be 1 to 20 digits`);
  return text;
};

export const DIRECT_SITE_SYNTH_OPERATIONS = {
  [DIRECT_SITE_SYNTH_OPERATION]: {
    kind: "fixture",
    writes: true,
    args: {
      action: { required: true, validate: arg.enumOf([...DIRECT_SITE_SYNTH_ACTIONS]) },
      runId: { required: true, validate: directSiteSynthRunId },
      baseUrl: { validate: directSiteSynthBaseUrl },
      secretHash: { validate: directSiteSynthSecretHash },
    },
    refine: (a) => {
      if (isVerify(a.action) && a.baseUrl === undefined) fail("MISSING_ARGUMENT", "args.baseUrl is required for actions verify-pre and verify-post");
      if ((a.action === "ensure" || a.action === "retire" || a.action === "issue") && a.baseUrl !== undefined) fail("UNKNOWN_ARGUMENT", "args.baseUrl is accepted only for verify-pre, verify-post and describe");
      if (a.action === "issue" && a.secretHash === undefined) fail("MISSING_ARGUMENT", "args.secretHash is required for action issue");
      if (a.action !== "issue" && a.secretHash !== undefined) fail("UNKNOWN_ARGUMENT", "args.secretHash is accepted only for action issue");
    },
    steps: (a) => [{ name: `fixture-direct-site-synth:${a.action}`, writes: a.action !== "describe", effect: "synthetic [TEST] DIRECT_SITE client and tenant B only; status codes only" }],
  },
};

/** On top of the generic fixture rule (no production-class name): every declaring variable must name a TEST environment. */
export function assertDirectSiteSynthTestEnvironment(env) {
  const names = ["SEED_TARGET_ENV", "KIORLY_ENV", "ENV_TAG"].map((k) => normaliseEnvName(env[k])).filter(Boolean);
  if (names.some(isProductionClass)) fail("ENV_PRODUCTION_FIXTURE", "synthetic fixtures are refused in a production environment");
  if (!names.length) fail("ENV_UNDECLARED", "the function does not declare its environment: refusing");
  if (names.some((n) => !DIRECT_SITE_SYNTH_TEST_ENVIRONMENTS.includes(n))) fail("ENV_NOT_TEST", "the DIRECT_SITE synthetic issuer runs only in a declared TEST environment");
}

/** The child's result line (last one wins), or null. */
export function parseDirectSiteSynthResult(stdout) {
  const line = String(stdout ?? "").split("\n").filter((l) => l.startsWith(DIRECT_SITE_SYNTH_RESULT_PREFIX)).pop();
  if (!line) return null;
  try {
    const v = JSON.parse(line.slice(DIRECT_SITE_SYNTH_RESULT_PREFIX.length));
    return isPlainObject(v) ? v : null;
  } catch {
    return null;
  }
}

const SAFE_TOKEN = /^[A-Za-z0-9._-]{1,80}$/;
const ISSUED_KEY = /^ic_[A-Za-z0-9_-]{4,100}$/;
// Clinic/User/AppointmentType ids are Prisma `@default(cuid())` (cuid v1: "c" + 24 lowercase base36); a UUID is also accepted. Nothing else (Q-815 B3).
export const ISSUED_ID = /^(?:c[a-z0-9]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const ISSUED_ID_FIELDS = Object.freeze(["clinicIdA", "clinicIdB", "clinicIdC", "clinicianId", "typeId"]);
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const count = (v) => (Number.isInteger(v) && v >= 0 ? v : undefined);
const boolOrNull = (v) => (typeof v === "boolean" ? v : null);

/** Allowlist projection of a result: declared fields with checked types only (counts, booleans, status codes, version, build ids). Anything else is dropped. */
export function sanitizeDirectSiteSynthResult(raw) {
  if (!isPlainObject(raw) || !DIRECT_SITE_SYNTH_ACTIONS.includes(raw.action)) return null;
  const out = { action: raw.action, ok: raw.ok === true };
  if (typeof raw.code === "string" && /^[A-Z_]{1,64}$/.test(raw.code)) out.code = raw.code;
  for (const k of ["activeDirectSiteClients", "deactivated", "tenantBOrgOffRemoved"]) if (count(raw[k]) !== undefined) out[k] = raw[k];
  for (const k of ["syntheticClientActive", "tenantBOrgOff"]) if (typeof raw[k] === "boolean") out[k] = raw[k];
  if (raw.action === "issue" && out.ok) {
    // response projection of `issue` only (never logged): the client key and the synthetic ids the runner needs for its probe. Any other shape fails closed.
    const i = isPlainObject(raw.issued) ? raw.issued : null;
    const good = i && ISSUED_KEY.test(String(i.clientKey)) && ISSUED_ID_FIELDS.every((f) => typeof i[f] === "string" && ISSUED_ID.test(i[f]));
    if (!good) return { action: "issue", ok: false, code: "ISSUED_MALFORMED" };
    out.issued = { clientKey: i.clientKey, ...Object.fromEntries(ISSUED_ID_FIELDS.map((f) => [f, i[f]])) };
  }
  if (isVerify(raw.action)) {
    if (raw.phase === "pre" || raw.phase === "post") out.phase = raw.phase;
    if (typeof raw.pass === "boolean") out.pass = raw.pass;
    if (Array.isArray(raw.probes)) {
      out.probes = raw.probes
        .filter((p) => isPlainObject(p) && DIRECT_SITE_SYNTH_PROBES.includes(p.probe) && Number.isInteger(p.status) && p.status >= 0 && p.status <= 599 && typeof p.ok === "boolean")
        .map((p) => ({ probe: p.probe, status: p.status, ok: p.ok }));
    }
  }
  if (raw.action === "describe") {
    const s = raw.snapshot;
    if (isPlainObject(s)) {
      const k = isPlainObject(s.key) ? s.key : {};
      out.snapshot = {
        present: s.present === true,
        version: Number.isInteger(s.version) ? s.version : null,
        fetchedAt: typeof s.fetchedAt === "string" && ISO_TIME.test(s.fetchedAt) ? s.fetchedAt : null,
        key: { present: k.present === true, launchLocked: boolOrNull(k.launchLocked), gateSatisfied: boolOrNull(k.gateSatisfied), globalOff: boolOrNull(k.globalOff) },
      };
    }
    // an integration client key (ic_...) is never a build id
    for (const f of ["servedBuildId", "seedArtifactVersion"]) if (f in raw) out[f] = typeof raw[f] === "string" && SAFE_TOKEN.test(raw[f]) && !raw[f].startsWith("ic_") ? raw[f] : null;
  }
  return out;
}

/**
 * The ONLY projection of a direct-site-synth result that may be logged: action, exit, runId, ok, a stable code and counts or booleans. Built field by field,
 * never from the result object, so a hash, a client key or an id can not reach a log line (the `issued` fields exist in the response projection only).
 */
export function directSiteSynthLogLine({ action, exit, runId, result }) {
  const head = `[demo-seed] direct-site-synth ${DIRECT_SITE_SYNTH_ACTIONS.includes(action) ? action : "unknown"} exit ${Number.isInteger(exit) ? exit : "?"} runId ${/^[0-9]{1,20}$/.test(String(runId)) ? runId : "?"}`;
  if (!isPlainObject(result)) return `${head} result=none`;
  const parts = [`ok=${result.ok === true}`];
  if (typeof result.code === "string" && /^[A-Z_]{1,64}$/.test(result.code)) parts.push(`code=${result.code}`);
  for (const k of ["activeDirectSiteClients", "deactivated", "tenantBOrgOffRemoved"]) if (count(result[k]) !== undefined) parts.push(`${k}=${result[k]}`);
  for (const k of ["syntheticClientActive", "tenantBOrgOff"]) if (typeof result[k] === "boolean") parts.push(`${k}=${result[k]}`);
  if (typeof result.pass === "boolean") parts.push(`pass=${result.pass}`);
  return `${head} ${parts.join(" ")}`;
}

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
