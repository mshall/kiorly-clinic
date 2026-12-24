#!/usr/bin/env node
// Read-only observation collector for the launch registry (V20.2 section 13). It records FACTS (repo heads, content
// fingerprints, contract and runtime versions, PR and CI observations, deploy-path audit, evidence-record validity).
// It never sets a gate status, never deploys, never writes outside --out. tools/derive.mjs turns facts into statuses.
//   node collect-facts.mjs [--out launch-gates/evidence/facts.json] [--probes launch-gates/gate-probes.json] [--clinic-dir <git dir>]
// Network: `git ls-remote` and `gh api` (read-only). Budget: ~2 calls per repo + one per PR/CI probe (no polling).
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fingerprintsFromEntries, lsTree } from './fingerprint.mjs';
import { run as auditRun } from './audit-deploy-paths.mjs';
import { remoteHead } from '../lib/remote-head.mjs';
import { readPublic, verifyRaw } from '../../scripts/local-ci/lib/sanitized.mjs';
import { readRegistry } from '../../scripts/local-ci/lib/evidence.mjs';
import { run as traceRun, loadSpec as traceSpec, resolvePrivateDir as tracePrivateDir } from './check-traceability.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
export const OWNER = 'mshall';
export const SELF_REPO = 'kiorly-clinic';

export const EVIDENCE_LEVELS = ['FIXTURE_TESTED', 'DEPLOYED_TEST', 'RUNTIME_VERIFIED', 'E2E_VERIFIED', 'COMPLETE'];
const SHA = /^[0-9a-f]{40}$/, FP = /^sha256:[0-9a-f]{64}$/, UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

// ---- G02 migration ownership (founder decision 24 Dec 2026, W344). A G02 record must say HOW migration ownership is settled and carry the same verification evidence on either path.
// OPTION_B_IMMUTABLE_HISTORY: the four historical no-copies migration entries are immutable artifacts (record + guard in the provider and Marketplace repositories); the
// validated-transition flag stays false. VALIDATED_TRANSITION: the AH-C2 ownership transition was validated (flag true, set by its own reviewed change, never by this code).
// This validator only accepts or refuses a record; it never sets a gate or the flag.
export const G02_MIGRATION_OWNERSHIP_PATHS = { OPTION_B_IMMUTABLE_HISTORY: { migrationTransitionValidated: false }, VALIDATED_TRANSITION: { migrationTransitionValidated: true } };
const HTTPS = /^https:\/\//;
export function validateG02MigrationOwnership(rec) {
  const errs = []; const need = (c, m) => { if (!c) errs.push(`migrationOwnership: ${m}`); };
  const mo = rec.migrationOwnership;
  if (!mo || typeof mo !== 'object') return ['migrationOwnership missing: a G02 record must name its ownership path (OPTION_B_IMMUTABLE_HISTORY or VALIDATED_TRANSITION) and carry the verification evidence'];
  const def = G02_MIGRATION_OWNERSHIP_PATHS[mo.path];
  need(Object.prototype.hasOwnProperty.call(G02_MIGRATION_OWNERSHIP_PATHS, mo.path), `path must be one of ${Object.keys(G02_MIGRATION_OWNERSHIP_PATHS).join('|')}`);
  if (def) need(mo.migrationTransitionValidated === def.migrationTransitionValidated, `migrationTransitionValidated must be ${def.migrationTransitionValidated} on path ${mo.path} (recorded, never inferred or hand-set)`);
  const so = mo.singleOwner;
  need(so && so.providerMigrationsExecutedOnlyByProvider === true, 'singleOwner.providerMigrationsExecutedOnlyByProvider must be true');
  need(so && so.marketplaceExecutesProviderMigrations === false, 'singleOwner.marketplaceExecutesProviderMigrations must be false');
  need(so && so.twoOwnersOnOneDatabase === 0, 'singleOwner.twoOwnersOnOneDatabase must be 0 (no migration executed by two owners against one database)');
  need(so && so.providerIndependentOfMarketplaceMigrationExecution === true, 'singleOwner.providerIndependentOfMarketplaceMigrationExecution must be true');
  need(so && HTTPS.test(so.link ?? ''), 'singleOwner.link must be an https link to the measurement');
  need(mo.crossProductSchemaWrites === 0, 'crossProductSchemaWrites must be 0 (measured)');
  for (const k of ['bootstrap', 'upgrade']) for (const prod of ['marketplace', 'provider']) {
    const x = mo[k]?.[prod]; need(x && x.ok === true && HTTPS.test(x.link ?? ''), `${k}.${prod} needs ok true and an https link (fresh bootstrap and existing-installation upgrade are verified for BOTH products)`);
  }
  if (mo.path === 'OPTION_B_IMMUTABLE_HISTORY') {
    need(typeof mo.founderDecisionRef === 'string' && mo.founderDecisionRef.trim().length > 0, 'founderDecisionRef missing');
    const ar = mo.artifactRecord;
    need(ar && ar.repository === 'kiorly-provider-services' && ar.path === 'scripts/ratchet/historical-migration-artifacts.json', 'artifactRecord must name the provider record scripts/ratchet/historical-migration-artifacts.json');
    need(ar && /^[0-9a-f]{64}$/.test(ar.sha256 ?? ''), 'artifactRecord.sha256 must be a SHA-256');
    need(ar && ar.artifactCount === 4, 'artifactRecord.artifactCount must be exactly 4');
    need(ar && HTTPS.test(ar.guardRunUrl ?? '') && SHA.test(ar.guardRunSha ?? ''), 'artifactRecord needs the provider guard run (https link, 40-hex exact head)');
    need(ar && HTTPS.test(ar.marketplaceGuardRunUrl ?? '') && SHA.test(ar.marketplaceGuardRunSha ?? ''), 'artifactRecord needs the Marketplace guard run (https link, 40-hex exact head)');
    need(!ar || !rec.shaSet?.['kiorly-provider-services'] || ar.guardRunSha === rec.shaSet['kiorly-provider-services'], 'the provider guard run must be on the exact provider head of the record shaSet');
    need(!ar || !rec.shaSet?.['kiorly-marketplace'] || ar.marketplaceGuardRunSha === rec.shaSet['kiorly-marketplace'], 'the Marketplace guard run must be on the exact Marketplace head of the record shaSet');
  }
  return errs;
}

// ---- evidence record validation (the only way a gate can leave the CI_VERIFIED rung)
export function validateEvidenceRecord(rec, gate) {
  const errs = [];
  const need = (c, m) => { if (!c) errs.push(m); };
  need(rec && typeof rec === 'object', 'not an object');
  if (errs.length) return errs;
  need(rec.gate === gate, `gate must be ${gate}`);
  need(EVIDENCE_LEVELS.includes(rec.level), `level must be one of ${EVIDENCE_LEVELS.join('|')}`);
  need(rec.kind === 'REAL_TEST', 'kind must be REAL_TEST (fixture, mock and document records never lift a gate)');
  need(typeof rec.environment === 'string' && rec.environment.length > 0, 'environment missing');
  need(UTC.test(rec.executedAtUtc ?? ''), 'executedAtUtc must be UTC');
  need(UTC.test(rec.validUntilUtc ?? ''), 'validUntilUtc must be UTC');
  need(rec.shaSet && Object.keys(rec.shaSet).length > 0 && Object.values(rec.shaSet).every((s) => SHA.test(s)), 'shaSet must map repos to 40-hex SHAs');
  need(rec.fingerprints && Object.values(rec.fingerprints).every((f) => FP.test(f)), 'fingerprints must be sha256:<64 hex>');
  need(rec.contractVersions && typeof rec.contractVersions === 'object', 'contractVersions missing');
  need(rec.runtimeVersions && typeof rec.runtimeVersions === 'object', 'runtimeVersions missing');
  const t = rec.testResults;
  need(t && Number.isInteger(t.total) && Number.isInteger(t.passed) && Number.isInteger(t.failed) && Number.isInteger(t.skipped), 'testResults needs integer total, passed, failed, skipped');
  if (t && Number.isInteger(t.total)) need(t.total > 0 && t.passed === t.total && t.failed === 0 && t.skipped === 0, 'testResults must show total>0, all passed, 0 failed, 0 skipped');
  need(typeof rec.artifactLink === 'string' && /^https:\/\//.test(rec.artifactLink), 'artifactLink must be an https link to the run or report');
  need(typeof rec.reviewer === 'string' && rec.reviewer.length > 0, 'reviewer missing');
  need(typeof rec.owner === 'string' && rec.owner.length > 0, 'owner missing');
  if (gate === 'G02') errs.push(...validateG02MigrationOwnership(rec));
  return errs;
}

// ---- main CI run selection. runs: workflow runs of ONE workflow on ONE branch ({status, conclusion, head_sha, html_url, created_at}).
export const MAIN_CI_WINDOW = 10;
export function pickMainCiRun(runs) {
  const sorted = [...(runs ?? [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  let supersededCancelled = 0, newerPending = 0, run = null;
  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i];
    if (r.status !== 'completed') { newerPending++; continue; } // queued or running: a successor, not a result
    if (r.conclusion === 'cancelled' && i > 0) { supersededCancelled++; continue; } // a newer run exists, so this one was superseded
    run = r; break;
  }
  return { run, supersededCancelled, newerPending };
}

// ---- probes. ctx = { heads, files(repo)->Set, gh(args)->string|null, readJson(repo,path)->any|null, root, audit() }
export const HANDLERS = {
  path: (p, ctx) => ({ ok: ctx.files(p.repo).has(p.path), observed: { repo: p.repo, path: p.path, atSha: ctx.heads[p.repo] ?? null } }),
  pr: (p, ctx) => {
    const raw = ctx.gh(['pr', 'view', String(p.number), '--repo', `${OWNER}/${p.repo}`, '--json', 'state,baseRefName,mergedAt,mergeCommit,headRefOid,statusCheckRollup']);
    if (!raw) return { ok: null, observed: { repo: p.repo, number: p.number }, error: 'pr unreadable' };
    const j = JSON.parse(raw);
    const checks = (j.statusCheckRollup ?? []).map((c) => (c.conclusion || c.state || 'PENDING').toUpperCase());
    const green = checks.length > 0 && checks.every((c) => ['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(c));
    const merged = j.state === 'MERGED' && j.baseRefName === 'main';
    return { ok: p.level === 'CI_VERIFIED' ? merged && green : merged, observed: { repo: p.repo, number: p.number, state: j.state, base: j.baseRefName, mergedAt: j.mergedAt, mergeCommit: j.mergeCommit?.oid ?? null, headSha: j.headRefOid, checks: checks.length, checksGreen: green } };
  },
  // Newest meaningful run of the workflow on main. A run that concurrency cancelled because a newer run of the same
  // workflow and branch exists is superseded, not a failure: it is skipped and the next older run decides (the staleness
  // check still sees how far head is ahead of it). A cancelled run with NO newer run is a real cancellation and stays not green.
  mainCi: (p, ctx) => {
    const raw = ctx.gh(['api', `repos/${OWNER}/${p.repo}/actions/workflows/${p.workflow}/runs?branch=main&per_page=${MAIN_CI_WINDOW}`, '--jq', '.workflow_runs|map({status,conclusion,head_sha,html_url,created_at})']);
    if (!raw || raw === 'null') return { ok: null, observed: { repo: p.repo }, error: 'no completed run found' };
    const { run: r, supersededCancelled, newerPending } = pickMainCiRun(JSON.parse(raw));
    if (!r) return { ok: null, observed: { repo: p.repo, workflow: p.workflow, supersededCancelled, newerPending }, error: supersededCancelled ? 'only superseded cancelled runs in the window: unobserved, not a failure' : 'no completed run found' };
    const head = ctx.heads[p.repo];
    const behind = r.head_sha === head ? 0 : (() => { const c = ctx.gh(['api', `repos/${OWNER}/${p.repo}/compare/${r.head_sha}...${head}`, '--jq', '.ahead_by']); return c === null ? null : Number(c); })();
    return { ok: r.conclusion === 'success', observed: { repo: p.repo, workflow: p.workflow, conclusion: r.conclusion, runSha: r.head_sha, runUrl: r.html_url, runAtUtc: r.created_at, headBehindRunBy: behind, ...(supersededCancelled ? { supersededCancelled } : {}), ...(newerPending ? { newerPending } : {}) } };
  },
  // Private repositories run no GitHub Actions: their CI is the local CI platform. This probe reads the SANITIZED, device-signed
  // evidence for the exact main head and verifies it (signature, exact commit and tree, freshness, required classes and checks, no failed
  // check). Fail closed: anything but a verified ALLOW is not a pass. No local store on this machine = unobserved (null); a store
  // without valid evidence for this head = false. Never a fallback to GitHub Actions, never a hand-set status.
  localCi: (p, ctx) => {
    const head = ctx.heads[p.repo];
    const base = { repo: p.repo, source: 'local-ci', head: head ?? null };
    if (!head) return { ok: false, observed: base, error: 'main head unknown: denied' };
    const store = ctx.localEvidence?.(p.repo, head);
    if (!store?.storePresent) return { ok: null, observed: base, error: 'no Local CI store on this machine: unobserved, never a pass' };
    if (store.raw === null || store.raw === undefined) return { ok: false, observed: { ...base, verdict: 'DENY', problems: ['NO_EVIDENCE: nothing stored for this exact commit'] }, error: 'no sanitized evidence for this exact commit' };
    const tree = ctx.treeOf?.(p.repo, head) ?? null;
    if (!tree) return { ok: false, observed: { ...base, verdict: 'DENY', problems: ['TREE_UNAVAILABLE: cannot bind the evidence to the commit tree'] }, error: 'commit tree not readable: denied' };
    const v = verifyRaw(store.raw, { registry: store.registry, now: (ctx.now ?? new Date()).getTime(), expect: { repo: `${OWNER}/${p.repo}`, head, kind: 'branch', tree }, requiredClasses: p.requiredClasses, requiredChecks: p.requiredChecks ?? {}, maxAgeMs: (p.maxAgeHours ?? 24) * 3600e3 });
    let doc = null; try { doc = JSON.parse(store.raw); } catch { /* verdict already DENY */ }
    return { ok: v.allow, observed: { ...base, tree, verdict: v.verdict, problems: v.problems.slice(0, 10), ...(v.allow ? { createdAtUtc: doc.createdAt, expiresAtUtc: doc.expiresAt, runner: doc.runner.deviceId, profile: doc.profile, classes: doc.classes.map((c) => `${c.class}:${c.result}`) } : {}) } };
  },
  jsonLen: (p, ctx) => {
    const j = ctx.readJson(p.repo, p.path);
    if (j === null) return { ok: null, observed: { repo: p.repo, path: p.path }, error: 'file unreadable' };
    const node = p.pointer.split('/').filter(Boolean).reduce((o, k) => o?.[k], j);
    const n = Array.isArray(node) ? node.length : node && typeof node === 'object' ? Object.keys(node).length : null;
    const ok = n === null ? null : p.op === 'eq' ? n === p.value : p.op === 'lte' ? n <= p.value : null;
    return { ok, observed: { repo: p.repo, path: p.path, pointer: p.pointer, count: n } };
  },
  deployAudit: (p, ctx) => {
    const results = ctx.audit();
    const capable = results.filter((r) => r.deployCapable);
    const bad = results.filter((r) => r.problems.length);
    const perRepo = {};
    for (const r of capable) { perRepo[r.repo] ??= { deployCapable: 0, problems: 0 }; perRepo[r.repo].deployCapable++; if (r.problems.length) perRepo[r.repo].problems++; }
    return { ok: results.length > 0 && bad.length === 0, observed: { workflows: results.length, deployCapable: capable.length, withProblems: bad.length, perRepo } };
  },
  // G01: deterministic traceability check over the private requirements ledger. No private directory on this machine
  // (for example CI) means the probe is unobserved (ok null), never a pass and never a measured failure. Only counts are recorded.
  traceability: (p, ctx) => {
    const t = ctx.traceability();
    if (!t) return { ok: null, observed: { gate: p.gate }, error: 'private ledger directory not available on this machine' };
    return { ok: t.ok, observed: { gate: p.gate, gapCount: t.gapCount, gapsByCode: t.gapsByCode, counts: t.counts } };
  },
  evidence: (p, ctx) => {
    const f = join(ctx.root, 'launch-gates', 'evidence', `${p.gate}.json`);
    if (!existsSync(f)) return { ok: false, observed: { gate: p.gate, record: null }, error: 'no evidence record' };
    let rec; try { rec = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { return { ok: false, observed: { gate: p.gate }, error: `unreadable: ${e.message}` }; }
    const errs = validateEvidenceRecord(rec, p.gate);
    return { ok: errs.length === 0, observed: { gate: p.gate, record: errs.length ? null : rec }, error: errs.length ? errs.join('; ') : undefined };
  },
};
export function observeProbe(p, ctx) {
  try { return { id: p.id, level: p.level, type: p.type, ...HANDLERS[p.type](p, ctx) }; }
  catch (e) { return { id: p.id, level: p.level, type: p.type, ok: null, observed: {}, error: `probe error: ${e.message}` }; }
}

// ---- real-world context
const sh = (cmd, args, opts = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opts }); return r.status === 0 ? r.stdout.trim() : null; };
export function liveContext({ probes, clinicDir }) {
  const heads = {};
  for (const repo of probes.candidateRepos) {
    const head = remoteHead(repo, 'main');
    if (head) heads[repo] = head;
  }
  const trees = {};
  const filesOf = (repo) => {
    if (!trees[repo]) {
      if (repo === SELF_REPO) trees[repo] = lsTree(clinicDir, heads[repo]);
      else {
        const raw = sh('gh', ['api', `repos/${OWNER}/${repo}/git/trees/${heads[repo]}?recursive=1`, '--jq', '{truncated:.truncated,tree:[.tree[]|select(.type=="blob")|{blob:.sha,path:.path}]}']);
        const j = raw ? JSON.parse(raw) : null;
        if (!j || j.truncated) throw new Error(`tree for ${repo} unreadable or truncated`);
        trees[repo] = j.tree;
      }
    }
    return trees[repo];
  };
  const fileSets = {};
  return {
    heads, root: ROOT, trees, filesOf,
    files: (repo) => (fileSets[repo] ??= new Set(filesOf(repo).map((f) => f.path))),
    gh: (args) => sh('gh', args),
    readJson: (repo, path) => {
      if (repo === SELF_REPO) { const r = sh('git', ['-C', clinicDir, 'show', `${heads[repo]}:${path}`]); return r === null ? null : JSON.parse(r); }
      const raw = sh('gh', ['api', `repos/${OWNER}/${repo}/contents/${path}?ref=${heads[repo]}`, '--jq', '.content']);
      return raw === null ? null : JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    },
    localEvidence: (repo, head) => ({ ...readPublic(`${OWNER}/${repo}`, head), registry: readRegistry() }),
    treeOf: (repo, head) => sh('gh', ['api', `repos/${OWNER}/${repo}/git/commits/${head}`, '--jq', '.tree.sha']),
    audit: () => auditRun({ repos: probes.auditRepos }),
    traceability: () => { const spec = traceSpec(); const dir = tracePrivateDir(spec); return dir ? traceRun({ spec, privateDir: dir }) : null; },
  };
}

export function collect({ probes, ctx, now = new Date() }) {
  const facts = { schemaVersion: 1, collectedAtUtc: now.toISOString().replace(/\.\d+Z$/, 'Z'), collector: 'launch-gates/tools/collect-facts.mjs', repos: {}, fingerprints: null, contractVersions: {}, runtimeVersions: {}, probes: {}, gateProbeIds: {} };
  for (const repo of probes.candidateRepos) facts.repos[repo] = { branch: 'main', sha: ctx.heads[repo] ?? null };
  const missing = Object.entries(facts.repos).filter(([, v]) => !v.sha).map(([r]) => r);
  if (missing.length) throw new Error(`could not read main head of: ${missing.join(', ')}`);
  facts.fingerprints = fingerprintsFromEntries(probes.candidateRepos.map((name) => ({ name, files: ctx.filesOf(name) })));
  // runtime versions: package version and declared node engine per repo (CODE-READ from main; not a deployed-version check)
  for (const repo of probes.candidateRepos) {
    const pkg = ctx.files(repo).has('package.json') ? ctx.readJson(repo, 'package.json') : null;
    facts.runtimeVersions[repo] = { packageVersion: pkg?.version ?? null, nodeEngine: pkg?.engines?.node ?? null, source: 'package.json at main head (declared, not deployed)' };
  }
  // contract versions: the package version plus every OpenAPI spec info.version of the contracts repo
  const cr = probes.contractsRepo;
  const cpkg = ctx.readJson(cr, 'package.json');
  facts.contractVersions[`${cpkg?.name ?? '@kiorly/contracts'}`] = cpkg?.version ?? null;
  for (const f of [...ctx.files(cr)].filter((x) => /^openapi\/[^/]+\.openapi\.json$/.test(x)).sort()) {
    const spec = ctx.readJson(cr, f);
    facts.contractVersions[`openapi:${f.replace(/^openapi\//, '').replace(/\.openapi\.json$/, '')}`] = spec?.info?.version ?? null;
  }
  for (const [g, def] of Object.entries(probes.gates)) {
    facts.gateProbeIds[g] = def.probes.map((p) => p.id);
    for (const p of def.probes) if (!facts.probes[p.id]) facts.probes[p.id] = observeProbe(p, ctx.now ? ctx : { ...ctx, now });
  }
  return facts;
}

function arg(n, d) { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; }
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const probes = JSON.parse(readFileSync(resolve(ROOT, arg('--probes', 'launch-gates/gate-probes.json')), 'utf8'));
  const clinicDir = resolve(arg('--clinic-dir', ROOT));
  const ctx = liveContext({ probes, clinicDir });
  const facts = collect({ probes, ctx });
  const out = resolve(ROOT, arg('--out', 'launch-gates/evidence/facts.json'));
  writeFileSync(out, JSON.stringify(facts, null, 2) + '\n');
  const ps = Object.values(facts.probes);
  console.log(`facts written: ${out}\nrepos ${Object.keys(facts.repos).length}; probes ${ps.length}: ok ${ps.filter((x) => x.ok === true).length}, failed ${ps.filter((x) => x.ok === false).length}, unknown ${ps.filter((x) => x.ok === null).length}`);
}
