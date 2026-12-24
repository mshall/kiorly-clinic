#!/usr/bin/env node
// Derives the launch manifest statuses and the evidence registry from OBSERVED FACTS (V20.2 section 13).
// Nothing is typed by hand: statuses come from launch-gates/evidence/facts.json (written by collect-facts.mjs) and the
// validated evidence records launch-gates/evidence/<GATE>.json, through the rules in launch-gates/gate-probes.json.
// A gate becomes PASS only when a valid REAL_TEST record exists AND launch-eval.mjs scores it a current PASS.
// G20 and founder approval are reserved: copied unchanged, never evaluated or set here.
//   node derive.mjs [--write] [--facts f] [--probes f] [--manifest f] [--registry f] [--tracker f]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../launch-eval.mjs';
import { FP_KEYS, validityOf } from '../lib/staleness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
export const LADDER = ['IMPLEMENTED', 'MERGED', 'CI_VERIFIED', 'FIXTURE_TESTED', 'DEPLOYED_TEST', 'RUNTIME_VERIFIED', 'E2E_VERIFIED', 'COMPLETE'];
export const REGISTRY_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', ...LADDER, 'BLOCKED', 'FAILED'];
export const rank = (s) => LADDER.indexOf(s) + 1; // 0 for everything off the ladder

export function reachedLevel(probeResults) {
  const nonEv = probeResults.filter((p) => p.type !== 'evidence');
  let reached = null;
  for (const lvl of LADDER) {
    const upTo = nonEv.filter((p) => rank(p.level) <= rank(lvl));
    if (nonEv.some((p) => p.level === lvl) && upTo.every((p) => p.ok === true)) reached = lvl;
    else if (nonEv.some((p) => p.level === lvl)) break;
  }
  return reached;
}

/** CI reference of a gate row: the GitHub Actions run URL, or for a private repo the identifier of the verified local evidence (repo, exact head, runner). Never invented: only from an observed passing probe. */
export function ciRunOf(results) {
  const gh = results.find((r) => (r.type === 'mainCi' || r.type === 'localCi') && r.ok && r.observed?.runUrl)?.observed.runUrl;
  if (gh) return gh;
  const l = results.find((r) => r.type === 'localCi' && r.ok === true)?.observed;
  return l?.head ? `local-ci:${l.repo}@${l.head.slice(0, 12)}:${l.runner}` : null;
}

export function deriveGate(id, def, facts) {
  const results = def.probes.map((p) => ({ ...facts.probes[p.id], level: p.level, type: p.type }));
  const evidence = results.find((r) => r.type === 'evidence');
  const record = evidence?.ok ? evidence.observed.record : null;
  const nonEv = results.filter((r) => r.type !== 'evidence');
  const measureFailed = def.probes.filter((p) => p.measure && facts.probes[p.id]?.ok === false).map((p) => p.id);
  const reached = reachedLevel(results);
  const allBelowPass = nonEv.every((r) => r.ok === true);
  let level = reached;
  if (record && allBelowPass) level = rank(record.level) > rank(level) ? record.level : level;
  const anyPass = results.some((r) => r.ok === true);
  return { id, results, record, reached, level, measureFailed, anyPass, nonEvAllPass: allBelowPass };
}

function describe(d, def, blockers) {
  const ok = d.results.filter((r) => r.ok === true).length, bad = d.results.filter((r) => r.ok === false).length, unk = d.results.filter((r) => r.ok === null).length;
  const parts = [`probes ${ok}/${d.results.length} ok, ${bad} failed, ${unk} unobserved`, `highest verified level ${d.level ?? 'none'}`];
  if (!d.record) parts.push('no valid REAL_TEST evidence record (launch-gates/evidence/' + d.id + '.json): runtime behaviour not demonstrated');
  if (d.measureFailed.length) parts.push(`measured failure: ${d.measureFailed.map((m) => { const o = d.results.find((r) => r.id === m)?.observed ?? {}; return m.startsWith('deployAudit') ? `deploy audit ${o.withProblems} of ${o.deployCapable} deploy-capable workflows have a problem` : `${m} ${JSON.stringify(o)}`; }).join('; ')}`);
  if (blockers.length) parts.push(`blocked by ${blockers.join(', ')}`);
  return parts.join('; ');
}

export function derive({ facts, probes, prevManifest, now = new Date(), maxAgeHours = 72 }) {
  const nowIso = facts.collectedAtUtc;
  const base = {};
  for (const [id, def] of Object.entries(probes.gates)) base[id] = deriveGate(id, def, facts);
  const baseRank = (g) => (base[g].measureFailed.length ? 0 : rank(base[g].level));

  const registryRows = [], manifestGates = [], derived = {};
  const prevById = new Map(prevManifest.gates.map((g) => [g.id, g]));
  const validUntil = new Date(new Date(nowIso).getTime() + maxAgeHours * 3_600_000).toISOString().replace(/\.\d+Z$/, 'Z');

  const candidate = {
    id: `observed-main-heads-${nowIso.slice(0, 10)}`, environment: 'aws-test',
    repos: Object.fromEntries(Object.entries(facts.repos).map(([r, v]) => [r, { branch: v.branch, sha: v.sha, artifactDigest: null }])),
    fingerprints: { ...facts.fingerprints },
  };

  const stub = { directive: prevManifest.directive, generatedAtUtc: nowIso, candidate, evaluationPolicy: prevManifest.evaluationPolicy, founderApproval: prevManifest.founderApproval };

  for (const prev of prevManifest.gates) {
    if (probes.reserved.includes(prev.id)) { manifestGates.push(prev); continue; } // G20 reserved: untouched
    const def = probes.gates[prev.id]; const d = base[prev.id];
    const blockers = Object.entries(def.dependsGates ?? {}).filter(([g, need]) => baseRank(g) < rank(need)).map(([g, need]) => `${g} (needs ${need}, now ${base[g].measureFailed.length ? 'FAILED' : base[g].level ?? 'none'})`);
    let ledger, status, ev = null, blocker = null;
    if (d.measureFailed.length) { ledger = 'FAILED'; status = 'FAIL'; }
    else if (blockers.length) { ledger = 'BLOCKED'; status = 'BLOCKED'; blocker = `Depends on ${blockers.join(', ')}`; }
    else {
      ledger = d.level ?? (d.anyPass ? 'IN_PROGRESS' : 'NOT_STARTED'); status = 'NOT_RUN';
      if (d.record && d.nonEvAllPass && rank(d.record.level) >= rank('E2E_VERIFIED')) {
        status = 'PASS';
        ev = { kind: d.record.kind, shaSet: d.record.shaSet, fingerprints: d.record.fingerprints, environment: d.record.environment, executedAtUtc: d.record.executedAtUtc, validUntilUtc: d.record.validUntilUtc, artifactLink: d.record.artifactLink, skipped: d.record.testResults.skipped, mockOnly: false };
      }
    }
    const gate = { ...prev, status, utcTime: nowIso, actual: status === 'PASS' ? prev.expected : describe(d, def, blockers), blocker, evidence: ev, reviewer: d.record?.reviewer ?? prev.reviewer };
    if (prev.id === 'G02') gate.expected = prev.expected.replace('private repo exists', 'independent repository exists (public by founder decision 20 Dec 2026; no secrets)');
    manifestGates.push(gate);
    derived[prev.id] = { ledger, d, blockers };
  }
  // the evaluator, not this tool, decides whether a provisional PASS stands
  let manifest = { schemaVersion: '1.0.0', ...stub, gates: manifestGates };
  const report = evaluate(manifest, { now: nowIso });
  for (const g of manifest.gates) {
    if (probes.reserved.includes(g.id) || g.status !== 'PASS') continue;
    const eff = report.gates.find((r) => r.id === g.id).effective;
    if (eff !== 'PASS') { g.status = eff; g.blocker = `evidence record not accepted by the evaluator: ${report.gates.find((r) => r.id === g.id).reasons.join('; ')}`; g.evidence = null; derived[g.id].ledger = derived[g.id].d.reached ?? 'IN_PROGRESS'; }
    else derived[g.id].ledger = 'COMPLETE';
  }
  manifest = { schemaVersion: '1.0.0', ...stub, gates: manifestGates };
  const finalReport = evaluate(manifest, { now: nowIso });

  for (const g of manifest.gates) {
    if (probes.reserved.includes(g.id)) continue;
    const { ledger, d, blockers } = derived[g.id]; const def = probes.gates[g.id];
    const repos = [...new Set(def.probes.map((p) => p.repo).filter(Boolean))];
    const rec = d.record;
    const dims = g.dependsOn;
    const fingerprints = rec ? rec.fingerprints : (d.anyPass ? Object.fromEntries(FP_KEYS.filter((k) => dims.includes(k)).map((k) => [k, facts.fingerprints[k]])) : {});
    const contractVersions = rec ? rec.contractVersions : (d.anyPass && dims.includes('contracts') ? { ...facts.contractVersions } : {});
    const ps = d.results;
    const row = {
      id: g.id, gate: g.id, title: g.title, status: ledger,
      owner: g.owner, responsibleAgent: g.owner, reviewer: g.reviewer ?? null,
      releaseCandidate: candidate.id,
      repoShas: rec ? rec.shaSet : (d.anyPass ? Object.fromEntries(repos.map((r) => [r, facts.repos[r].sha])) : {}),
      runtimeVersions: rec ? rec.runtimeVersions : (d.anyPass ? Object.fromEntries(repos.map((r) => [r, facts.runtimeVersions[r]])) : {}),
      contractVersions,
      configFingerprint: fingerprints.config ?? null,
      migrationFingerprint: fingerprints.migrations ?? null,
      fingerprints,
      testResults: rec ? { ...rec.testResults, source: 'REAL_TEST record' } : { total: ps.length, passed: ps.filter((r) => r.ok === true).length, failed: ps.filter((r) => r.ok === false).length, skipped: ps.filter((r) => r.ok === null).length, source: 'gate probes: static observations of main, NOT runtime tests (skipped = not observed)' },
      evidenceTimestampUtc: rec ? rec.executedAtUtc : (d.anyPass ? nowIso : null),
      evidenceValidUntilUtc: rec ? rec.validUntilUtc : (d.anyPass ? validUntil : null),
      evidenceLinks: rec ? [rec.artifactLink] : ps.filter((r) => r.ok === true && r.observed?.runUrl).map((r) => r.observed.runUrl),
      evidenceKind: rec ? rec.kind : 'OBSERVATION (read-only facts, not a runtime test)',
      commitSha: facts.repos[repos[0]]?.sha ?? null,
      repo: repos[0] ?? null,
      pr: ps.filter((r) => r.type === 'pr' && r.ok).map((r) => `${r.observed.repo}#${r.observed.number}`).join(', ') || null,
      ciRun: ciRunOf(ps),
      deployEvidence: rec && rank(rec.level) >= rank('DEPLOYED_TEST') ? rec.artifactLink : null,
      verifiedAt: rec ? rec.executedAtUtc : null,
      highestVerifiedLevel: d.level,
      manifestStatus: g.status,
      limitations: g.status === 'PASS' ? '' : g.actual,
      blockedBy: blockers,
      invalidatedBy: null,
    };
    row.evidenceValidity = validityOf(row, { heads: Object.fromEntries(Object.entries(facts.repos).map(([r, v]) => [r, v.sha])), fingerprints: facts.fingerprints, contractVersions: facts.contractVersions }, new Date(nowIso), maxAgeHours);
    registryRows.push(row);
  }
  const counts = (key, items) => items.reduce((o, x) => ((o[x[key]] = (o[x[key]] ?? 0) + 1), o), {});
  const registry = {
    schemaVersion: 2, generatedAtUtc: nowIso, derivedFrom: 'launch-gates/evidence/facts.json via launch-gates/tools/derive.mjs (never hand-edited)',
    about: 'V20.1/V20.2 evidence registry beside the launch manifest. The manifest stays the launch authority; a registry status never upgrades a manifest PASS. G20 and founder approval are reserved for the founder and are not rows here.',
    statuses: REGISTRY_STATUSES, reserved: probes.reserved, releaseCandidate: candidate.id,
    denominators: { evaluatedGates: registryRows.length, reservedGates: probes.reserved.length, mandatoryGates: manifest.gates.length, probesObserved: Object.keys(facts.probes).length, repos: Object.keys(facts.repos).length },
    totals: { registryStatus: counts('status', registryRows), manifestStatusG01toG19: counts('manifestStatus', registryRows) },
    rows: registryRows,
  };
  return { manifest, registry, report: finalReport };
}

export function trackerMarkdown(registry, manifest, report) {
  const lines = [];
  const n = registry.denominators.evaluatedGates;
  lines.push('# G01-G19 demonstrable-satisfaction tracker', '',
    'GENERATED by `node launch-gates/tools/derive.mjs --write` from observed facts; do not edit by hand (`ledger-check.mjs` re-derives and fails on drift). Purpose: lets the coordinator tell the founder when G01-G19 are DEMONSTRABLY satisfied. It never activates, promotes or weakens a gate; G20 and the launch-state signature stay the founder\'s own explicit step; MFA-gated flags stay human-only.', '',
    `Label VERIFIED means the evaluator shows a current PASS backed by a REAL_TEST evidence record. Everything else is UNVERIFIED, including work that is merged and CI-green but not demonstrated at runtime.`, '',
    `Snapshot (${registry.generatedAtUtc}, candidate \`${registry.releaseCandidate}\`): evaluator over G01-G20 (20 gates): ${JSON.stringify(report.summary)}; VERIFIED ${registry.rows.filter((r) => r.manifestStatus === 'PASS').length} of ${n} evaluated gates (G20 reserved for the founder, not evaluated here). Registry statuses of ${n}: ${JSON.stringify(registry.totals.registryStatus)}.`, '',
    '| Gate | Description | Evaluator status | Registry status | Highest verified level | Evidence validity | Label | Owner | Blocked by |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of registry.rows) lines.push(`| ${r.id} | ${r.title.slice(0, 90).replace(/\|/g, '/')} | ${report.gates.find((g) => g.id === r.id).effective} | ${r.status} | ${r.highestVerifiedLevel ?? 'none'} | ${r.evidenceValidity} | ${r.manifestStatus === 'PASS' ? 'VERIFIED' : 'UNVERIFIED'} | ${r.owner} | ${r.blockedBy.join('; ') || (r.manifestStatus === 'FAIL' ? 'measured failure (see manifest actual)' : '')} |`);
  lines.push('', 'Maintenance: a gate owner adds a real drill or test result as `launch-gates/evidence/<GATE>.json`, then `npm run launch:collect && npm run launch:derive`. Statuses change only through that path.');
  return lines.join('\n') + '\n';
}
export function ledgerMarkdown(registry) {
  const l = ['# V20.2 evidence registry (derived)', '', `Generated ${registry.generatedAtUtc} for candidate \`${registry.releaseCandidate}\`. Beside the launch manifest; the manifest stays the launch authority. Denominators: ${registry.denominators.evaluatedGates} evaluated gates (G01-G19), ${registry.denominators.reservedGates} reserved (G20), ${registry.denominators.probesObserved} probes, ${registry.denominators.repos} repos.`, '', '| gate | status | highest level | validity | evidence timestamp | owner | note |', '|---|---|---|---|---|---|---|'];
  for (const r of registry.rows) l.push(`| ${r.id} | ${r.status} | ${r.highestVerifiedLevel ?? 'none'} | ${r.evidenceValidity} | ${r.evidenceTimestampUtc ?? 'none'} | ${r.owner} | ${r.blockedBy.join('; ') || ''} |`);
  l.push('| G20 | reserved | - | - | - | founder | not evaluated or set by this tool |');
  return l.join('\n') + '\n';
}

function arg(n, d) { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; }
export function runCli() {
  const read = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
  const facts = read(arg('--facts', 'launch-gates/evidence/facts.json'));
  const probes = read(arg('--probes', 'launch-gates/gate-probes.json'));
  const mpath = arg('--manifest', 'launch-gates/launch-manifest.json');
  const out = derive({ facts, probes, prevManifest: read(mpath) });
  const files = { [mpath]: JSON.stringify(out.manifest, null, 2) + '\n', [arg('--registry', '_docs/launch-gates/v20-1-evidence-ledger.json')]: JSON.stringify(out.registry, null, 2) + '\n',
    '_docs/launch-gates/v20-1-evidence-ledger.md': ledgerMarkdown(out.registry), [arg('--tracker', '_docs/launch-gates/G01_G19_SATISFACTION_TRACKER.md')]: trackerMarkdown(out.registry, out.manifest, out.report) };
  if (process.argv.includes('--write')) { for (const [p, c] of Object.entries(files)) writeFileSync(resolve(ROOT, p), c); console.log('written: ' + Object.keys(files).join(', ')); }
  console.log(`evaluator over 20 gates: ${JSON.stringify(out.report.summary)} verdict ${out.report.verdict}`);
  console.log(`registry statuses over ${out.registry.denominators.evaluatedGates} evaluated gates (G20 reserved): ${JSON.stringify(out.registry.totals.registryStatus)}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runCli();
