// V3 release rehearsal runner: node tools/passport-qualify/v3/run-all.mjs [--no-docs]
// Executes T01-T12 on the reference model, runs the defect-injection self-check, evaluates the section 13 release gates,
// writes evidence/rehearsal.json and renders REHEARSAL.md + GATES.md under _docs/kiorly-passport-scale/v3, then refreshes the manifest and handover.
import { writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runModel, TESTS, t06Matrix } from './rehearsal.mjs';
import { FIXTURE_DIGEST, FIXTURE } from './fixture.mjs';
import { GATES } from './lib/assert.mjs';
import { ROUTES } from './lib/world.mjs';
import { STATUS, weakest } from '../lib/result.mjs';
import { readProgress, build } from '../../../_docs/kiorly-passport-scale/v3/tools/build.mjs';
import { DONE } from '../../../_docs/kiorly-passport-scale/v3/tools/sections.mjs';

const here = dirname(fileURLToPath(import.meta.url)); const EV = resolve(here, 'evidence'); const DOCS = resolve(here, '../../../_docs/kiorly-passport-scale/v3');
// defect -> tests that MUST fail when it is injected (proves the assertions bite)
export const DEFECTS = { 'dup-identity': ['T01', 'T02'], 'lost-history': ['T01'], 'lost-draft': ['T01'], 'key-change-loses-session': ['T01'], 'implicit-link': ['T02'], 'context-bleed': ['T02'], 'discovery-blocks-core': ['T03', 'T09'], 'direct-needs-marketplace': ['T03'], 'unenforced-eligibility': ['T06'], 'dup-waitlist': ['T05'], 'send-after-withdraw': ['T05'], 'double-book': ['T07'], 'dup-payment': ['T07'], 'pause-drops-obligations': ['T07'], 'link-side-effect': ['T08'], 'expose-private': ['T08'], 'replay': ['T08'], 'dup-upload': ['T09'], 'analytics-leak': ['T11'] };

const stepStatus = (s) => (s.failed.length ? STATUS.FAIL : s.assertions.length ? STATUS.PASS : STATUS.UNVERIFIED);
const unv = (note) => ({ status: STATUS.UNVERIFIED, note });

export async function runAll({ progressDir } = {}) {
  const { rows } = readProgress(progressDir);
  const results = runModel(); const adapters = [];
  const adir = resolve(here, 'adapters');
  if (existsSync(adir)) for (const f of readdirSync(adir).filter((x) => x.endsWith('.mjs'))) adapters.push(await import(pathToFileURL(resolve(adir, f)).href));
  const tests = [];
  for (const r of results) {
    const owner = [...rows.values()].filter((x) => r.sections.includes(x.id.slice(1, 3)));
    const merged = owner.filter((x) => DONE.has(x.status)).length;
    const model = weakest(r.steps.map(stepStatus).concat(STATUS.PASS));
    const ad = adapters.filter((a) => a.covers?.includes(r.id)); const adRes = await Promise.all(ad.map((a) => a.run(r.id)));
    const byLayer = (L) => { const i = ad.map((a, k) => [a, adRes[k]]).filter(([a]) => a.layer === L); return i.length ? { status: weakest(i.map(([, x]) => x.status)), note: i.map(([a, x]) => `${a.id}: ${x.note}`).join(' | ') } : null; };
    const hostedAd = byLayer('HOSTED'); const productAd = byLayer('PRODUCT');
    const product = productAd ?? unv(`not executed by this tool; owner rows in sections ${r.sections.join(',')}: ${owner.length} reported, ${merged} MERGED or beyond`);
    const layers = { MODEL: { status: model, note: 'reference model executed' }, PRODUCT: product, NATIVE_BUILD: unv('no signed canonical test binary (BLOCKED: signing profile/approved mobile pipeline)'), DEVICE: unv('no device/emulator run recorded'), HOSTED: hostedAd ?? unv('no hosted flag-on journey run by this tool') };
    const overall = weakest(Object.values(layers).map((l) => l.status));
    tests.push({ id: r.id, title: r.title, sections: r.sections, status: overall, layers: Object.fromEntries(Object.entries(layers).map(([k, v]) => [k, v.status])), layer_notes: Object.fromEntries(Object.entries(layers).map(([k, v]) => [k, v.note])),
      steps: r.steps.map((s) => ({ id: s.id, desc: s.desc, status: stepStatus(s), assertions: s.assertions.length, by_channel: s.assertions.reduce((a, x) => ((a[x.ch] = (a[x.ch] ?? 0) + 1), a), {}), failed: s.failed, notRun: s.notRun, evidence: s.evidence })) });
  }
  // gates
  const allA = results.flatMap((r) => r.steps.flatMap((s) => s.assertions.map((a) => ({ ...a, test: r.id }))));
  const gates = Object.entries(GATES).map(([id, name]) => { const a = allA.filter((x) => x.gate === id); const f = a.filter((x) => !x.ok); return { id, name, assertions: a.length, failed: f.map((x) => `${x.test}: ${x.msg}`), status: f.length ? 'FAIL' : a.length ? 'MODEL_PASS' : 'NO_EVIDENCE' }; });
  // mutation self-check
  const mutation = Object.entries(DEFECTS).map(([d, expect]) => { const res = runModel({ defects: [d] }); const failedTests = res.filter((r) => r.steps.some((s) => s.failed.length)).map((r) => r.id); return { defect: d, expected: expect, detectedBy: failedTests, detected: expect.every((e) => failedTests.includes(e)) }; });
  const t06 = t06Matrix(); const t12 = tests.find((x) => x.id === 'T12').steps; 
  const w12 = results.find((r) => r.id === 'T12');
  const totals = { tests: tests.length, steps: tests.reduce((a, t) => a + t.steps.length, 0), assertions: allA.length, failed_assertions: allA.filter((x) => !x.ok).length, channels: allA.reduce((a, x) => ((a[x.ch] = (a[x.ch] ?? 0) + 1), a), {}) };
  const t12tab = w12 ? (() => { const s = w12.steps[1]; const m = /derived from config: (\d+)/.exec(s.assertions.find((a) => /minimum compatible/.test(a.msg))?.msg ?? ''); return m ? Number(m[1]) : null; })() : null;
  const summary = t06.filter((r) => r.build === 300 && r.platform === 'ios').map(({ person, vertical, invited, exposure, server }) => ({ person, vertical, invited, exposure, server }));
  const ev = { schema: 1, tool: 'passport-qualify/v3', label: 'FIXTURE_TESTED (reference model); PRODUCT/NATIVE/DEVICE/HOSTED layers UNVERIFIED', fixture_version: FIXTURE.version, fixture_digest: FIXTURE_DIGEST, totals, tests, gates, mutation,
    routes: ROUTES, t06: { combinations: t06.length, disagreements: t06.filter((r) => r.ui !== r.server || r.ui !== (r.linkRoute === 'discover')).length, summary }, t12: { minDiscover: t12tab, table: [200, 220, 240, 250, 260, 300].map((n) => { const x = results; return n; }).length ? null : null }, t04: tests.find((x) => x.id === 'T04').steps[0].evidence };
  // rebuild t12 table from the model directly (kept separate to avoid parsing messages)
  ev.t12.table = t12Table(); ev.t12.minDiscover = ev.t12.table.find((r) => r.discoverEligible)?.build ?? null;
  return ev;
}
import { World } from './lib/world.mjs';
import { cfg } from './rehearsal.mjs';
function t12Table() { return [200, 220, 240, 250, 260, 300].map((n) => { const w = new World(); w.applyConfig(cfg(w, FIXTURE.overlay.map((s) => ({ ...s })), { minBuild: 250 })); w.seedPrior(); const sc = w.screen('existing', { build: { number: n } }); return { build: n, core: sc.coreOk && ['home', 'appointments', 'passport', 'profile'].every((t) => sc.tabs.includes(t)), discoverEligible: sc.bookCta, history: Object.keys(w.db.appointments).length === 1 }; }); }

export function renderDocs(ev) {
  const stat = (x) => x;
  let r = `# V3 release rehearsal T01-T12 (generated by tools/passport-qualify/v3/run-all.mjs)\n\nEvidence label: **FIXTURE_TESTED on a reference model**. The model (\`tools/passport-qualify/v3/lib/\`) mirrors the V3 specification; it is not product code. Layers PRODUCT (owner groups' modules), NATIVE_BUILD, DEVICE and HOSTED are UNVERIFIED by this tool, so no test is VERIFIED_TEST. Fixture ${ev.fixture_version}, digest \`${ev.fixture_digest.slice(0, 16)}\`. Same synthetic people and immutable expected records for every build under test.\n\nTotals: ${ev.totals.tests} tests, ${ev.totals.steps} steps, ${ev.totals.assertions} assertions (${Object.entries(ev.totals.channels).map(([k, v]) => `${k} ${v}`).join(', ')}), failed ${ev.totals.failed_assertions}.\n\n| Test | Title | MODEL | PRODUCT | NATIVE_BUILD | DEVICE | HOSTED | Overall |\n|---|---|---|---|---|---|---|---|\n`;
  for (const t of ev.tests) r += `| ${t.id} | ${t.title} | ${t.layers.MODEL} | ${t.layers.PRODUCT} | ${t.layers.NATIVE_BUILD} | ${t.layers.DEVICE} | ${t.layers.HOSTED} | ${t.status} |\n`;
  r += `\n## Step detail\n\n`;
  for (const t of ev.tests) for (const s of t.steps) { r += `- ${s.id} ${s.status} (${s.assertions} assertions: ${Object.entries(s.by_channel).map(([k, v]) => `${k} ${v}`).join(', ')}): ${s.desc}\n`; for (const f of s.failed) r += `  - FAILED [${f.ch}${f.gate ? ' ' + f.gate : ''}] ${f.msg}\n`; for (const n of s.notRun) r += `  - NOT RUN: ${n.what}. Unblock: ${n.unblock}\n`; }
  r += `\n## T04 stage record (one binary, config versions)\n\n| Stage | Config version | Build | Reinstalls | Tabs | Home card | Fifth tab | Book | Waitlist |\n|---|---|---|---|---|---|---|---|---|\n${ev.t04.map((x) => `| ${x.label} | ${x.configVersion} | ${x.build} (${x.buildNumber}) | 0 | ${x.tabs} | ${x.card} | ${x.tab} | ${x.bookCta} | ${x.waitlistCta} |`).join('\n')}\n`;
  r += `\n## T06 agreement\n\n${ev.t06.combinations} combinations, ${ev.t06.disagreements} disagreements between UI, deep link and server.\n\n## Defect-injection self-check (do the assertions bite?)\n\n| Injected defect | Must fail | Failed | Detected |\n|---|---|---|---|\n${ev.mutation.map((m) => `| ${m.defect} | ${m.expected.join(',')} | ${m.detectedBy.join(',')} | ${m.detected ? 'yes' : '**NO**'} |`).join('\n')}\n`;
  let g = `# V3 delivery gates (generated)\n\n## Release-blocking conditions (V3 section 13), evaluated from rehearsal assertions\n\nMODEL_PASS means every tagged assertion passed on the reference model only. It never replaces a hosted or device check. Any FAIL blocks release acceptance: fix and retest.\n\n| Gate | Condition | Status | Tagged assertions | Failures |\n|---|---|---|---|---|\n${ev.gates.map((x) => `| ${x.id} | ${x.name} | ${x.status} | ${x.assertions} | ${x.failed.join('; ') || '-'} |`).join('\n')}\n\n## Delivery checks (not executed by this tool)\n\n| Check | State | Owner / next command |\n|---|---|---|\n`;
  const D = [['typecheck, unit, contracts, build on final revisions', 'UNVERIFIED', 'each group: CI run id of the final PR revision in deploy-table.json'], ['migration (additive, prefix 2027121900000+)', 'UNVERIFIED', 'owning group; `npm run test:integration -w apps/api`'], ['native build and native tests', 'BLOCKED', 'g1 + founder: approved mobile pipeline and test signing profile'], ['web + accessibility + localization', 'UNVERIFIED', 'g2/g5 via CI'], ['security (gitleaks, naming gate, flags)', 'UNVERIFIED', 'CI of each PR; no gate weakened'], ['cross-product journeys on AWS TEST', 'UNVERIFIED', '`node tools/passport-qualify/hosted-verify.mjs` then owner journeys'], ['AWS TEST deploy + build id + association files + smoke', 'UNVERIFIED', 'coordinator: Deploy to AWS / Deploy to kx-test, then read back build-id.json'], ['safe AWS TEST defaults restored after rehearsal', 'UNVERIFIED', 'g3 config + coordinator: Passport and direct care on, Egypt discovery teaser/waitlist only, others hidden'], ['status ladder', 'UNRELEASED', 'release-state.json; publicly released stays NOT_REACHED']];
  g += D.map(([a, b, c]) => `| ${a} | ${b} | ${c} |`).join('\n') + '\n';
  return { r, g };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const ev = await runAll(); mkdirSync(EV, { recursive: true });
  writeFileSync(resolve(EV, 'rehearsal.json'), JSON.stringify(ev, null, 1) + '\n');
  if (!process.argv.includes('--no-docs')) { const { r, g } = renderDocs(ev); writeFileSync(resolve(DOCS, 'REHEARSAL.md'), r); writeFileSync(resolve(DOCS, 'GATES.md'), g); build(); }
  const fails = ev.totals.failed_assertions + ev.mutation.filter((m) => !m.detected).length;
  console.log(`v3 rehearsal: ${ev.totals.tests} tests, ${ev.totals.assertions} assertions, failed ${ev.totals.failed_assertions}; mutation ${ev.mutation.filter((m) => m.detected).length}/${ev.mutation.length} detected; gates ${ev.gates.map((x) => `${x.id}:${x.status}`).join(' ')}`);
  process.exit(fails ? 1 : 0);
}
