// Deployment drift detection (W598 / founder P0 item 4). PURE functions: no network, no AWS call, no Lambda invoke.
// Inputs are two JSON documents: `expected` (derived from GitHub / the repo at a commit) and `observed` (collected by the READ-ONLY
// collector scripts/drift/collect-observed.sh). Compatibility is judged from static data only (action list embedded in the image
// manifest, migration names); a deployed handler is NEVER invoked to test it, so a legacy destructive handler cannot be triggered.
//
// expected = {
//   sha, commitTime,                                   // the commit under verification
//   artifacts: { <name>: { digest } },                 // immutable digests built by CI for this sha (sha256:...)
//   lambdas:   { <fn>: { artifact, actions:[{name, addedInCommitTime}], payloadVersion } },
//   containers:{ <svc>: { artifact } },
//   config:    { <fn|svc>: { envKeys:[...], envHash } }, // keys + hash of NON-secret values; secrets never enter this file
//   migrations:[ordered names in repo]
// }
// observed = {
//   buildId: { sha },                                  // GET /build-id.json
//   lambdas:   { <fn>: { imageDigest, lastModified, actions:[names] | null, payloadVersion, envKeys, envHash, runtime } },
//   containers:{ <svc>: { imageDigest, runningSha } },
//   appliedMigrations:[names]
// }
export const SEVERITY = { stale: 'P1', mismatch: 'P1', schema: 'P0', config: 'P2', contract: 'P1', unknown: 'P2' };
const DIGEST = /^sha256:[0-9a-f]{64}$/;

const f = (kind, subject, message, extra = {}) => ({ kind, severity: SEVERITY[kind] ?? 'P2', subject, message, ...extra });

export function checkDrift(expected, observed) {
  const out = [];
  const e = expected ?? {}, o = observed ?? {};
  // Incomplete expectation must never produce a green result with nothing checked.
  if (typeof e.sha !== 'string' || !e.sha) throw new Error('expected.sha is required');
  if (!Object.keys(e.lambdas ?? {}).length && !Object.keys(e.containers ?? {}).length && !Array.isArray(e.migrations)) throw new Error('expected declares nothing to check (lambdas, containers or migrations)');
  // 0. immutable digests only: a tag is never evidence
  for (const [n, a] of Object.entries(e.artifacts ?? {})) if (!DIGEST.test(a?.digest ?? '')) out.push(f('unknown', `artifact:${n}`, 'expected digest is missing or not an immutable sha256 digest'));
  // 1. runtime version: the deployed build must be the commit under verification
  if (!o.buildId?.sha) out.push(f('unknown', 'build-id', 'observed build id missing (cannot prove the deployed version)'));
  else if (o.buildId.sha !== e.sha) out.push(f('mismatch', 'build-id', `deployed build ${o.buildId.sha} is not expected ${e.sha}`));
  // 2. Lambdas
  for (const [fn, exp] of Object.entries(e.lambdas ?? {})) {
    const obs = o.lambdas?.[fn];
    if (!obs) { out.push(f('unknown', `lambda:${fn}`, 'function not observed')); continue; }
    const want = e.artifacts?.[exp.artifact]?.digest;
    if (!DIGEST.test(obs.imageDigest ?? '')) out.push(f('unknown', `lambda:${fn}`, 'observed image digest missing (tag-only or zip package)'));
    else if (want && obs.imageDigest !== want) out.push(f('mismatch', `lambda:${fn}`, `image digest ${obs.imageDigest} differs from the CI artifact ${want}`));
    // stale: image last modified before the commit that added an action it is expected to serve
    for (const a of exp.actions ?? []) {
      if (a.addedInCommitTime && obs.lastModified && Date.parse(obs.lastModified) < Date.parse(a.addedInCommitTime))
        out.push(f('stale', `lambda:${fn}`, `image last modified ${obs.lastModified} predates the commit that added action "${a.name}" (${a.addedInCommitTime})`));
    }
    // payload contract: compare STATIC action lists (read from the image manifest label), never by invoking the handler
    if (obs.actions == null) out.push(f('unknown', `lambda:${fn}`, 'deployed action list unavailable (no manifest label); compatibility cannot be shown, do NOT invoke the handler to find out'));
    else {
      const have = new Set(obs.actions);
      for (const a of exp.actions ?? []) if (!have.has(a.name)) out.push(f('contract', `lambda:${fn}`, `expected action "${a.name}" is not served by the deployed image`));
      const known = new Set((exp.actions ?? []).map((a) => a.name));
      for (const a of obs.actions) if (!known.has(a)) out.push(f('contract', `lambda:${fn}`, `deployed image serves unknown action "${a}" (legacy handler: event fallthrough risk)`));
    }
    if (exp.payloadVersion != null && obs.payloadVersion == null) out.push(f('unknown', `lambda:${fn}`, 'payload contract version not observed (missing evidence, not proven drift)'));
    else if (exp.payloadVersion != null && obs.payloadVersion !== exp.payloadVersion) out.push(f('contract', `lambda:${fn}`, `payload contract version ${obs.payloadVersion} differs from expected ${exp.payloadVersion}`));
    cfg(out, `lambda:${fn}`, e.config?.[fn], obs);
  }
  // 3. containers
  for (const [svc, exp] of Object.entries(e.containers ?? {})) {
    const obs = o.containers?.[svc];
    if (!obs) { out.push(f('unknown', `container:${svc}`, 'service not observed')); continue; }
    const want = e.artifacts?.[exp.artifact]?.digest;
    if (!DIGEST.test(obs.imageDigest ?? '')) out.push(f('unknown', `container:${svc}`, 'observed image digest missing'));
    else if (want && obs.imageDigest !== want) out.push(f('mismatch', `container:${svc}`, `running digest ${obs.imageDigest} differs from the CI artifact ${want} (outdated or untracked image)`));
    if (!obs.runningSha) out.push(f('unknown', `container:${svc}`, 'running sha not observed'));
    else if (obs.runningSha !== e.sha) out.push(f('stale', `container:${svc}`, `running sha ${obs.runningSha} is not ${e.sha}`));
    cfg(out, `container:${svc}`, e.config?.[svc], obs);
  }
  // 4. schema: DB must have exactly the migrations the repo has, in order. Behind = app needs columns that are absent; ahead = deployed code is older than the schema.
  if (Array.isArray(e.migrations)) {
    if (!Array.isArray(o.appliedMigrations)) out.push(f('unknown', 'schema', 'applied migrations not observed'));
    else {
      const have = new Set(o.appliedMigrations), want = new Set(e.migrations);
      for (const m of e.migrations) if (!have.has(m)) out.push(f('schema', 'schema', `migration ${m} is in the repo but not applied (schema behind code)`));
      for (const m of o.appliedMigrations) if (!want.has(m)) out.push(f('schema', 'schema', `migration ${m} is applied but not in this commit (schema ahead of code or foreign migration)`));
      if (have.size !== o.appliedMigrations.length) out.push(f('schema', 'schema', 'duplicate applied migration names'));
      const common = o.appliedMigrations.filter((m) => want.has(m));
      if (!out.some((x) => x.subject === 'schema') && common.some((m, i) => m !== e.migrations[i])) out.push(f('schema', 'schema', 'applied migrations are not in repo order'));
    }
  }
  return { ok: out.length === 0, findings: out, counts: out.reduce((c, x) => ((c[x.severity] = (c[x.severity] ?? 0) + 1), c), {}) };
}

function cfg(out, subject, exp, obs) {
  if (!exp) return;
  const want = new Set(exp.envKeys ?? []), have = new Set(obs.envKeys ?? []);
  for (const k of want) if (!have.has(k)) out.push(f('config', subject, `expected environment key ${k} is absent`));
  for (const k of have) if (!want.has(k)) out.push(f('config', subject, `unexpected environment key ${k}`));
  if (exp.envHash && !obs.envHash) out.push(f('unknown', subject, 'environment value hash not observed (missing evidence, never skipped)'));
  else if (exp.envHash && exp.envHash !== obs.envHash) out.push(f('config', subject, 'non-secret environment value hash differs from the expected configuration'));
}
