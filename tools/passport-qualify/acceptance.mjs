#!/usr/bin/env node
// 15 acceptance rows (Part A section 28): 12 P0 + 3 P1. Each row is judged on seven cases: positive, refused, revoked, wrong_branch,
// wrong_person, retry, interrupted (not applicable cases carry a reason). A case is PASS only when evidence this tool EXECUTED passed:
//   node         a hermetic *.node.test.ts file run here with `node --import tsx --test`, matched by test title
//   journey      a journey layer from journeys.mjs
//   hosted       a hosted probe from hosted-verify.mjs
// Evidence kinds `integration` and `external` are pointers to tests that run in the owner's CI (real Postgres, other repos). They are
// shown, never counted as PASS here (add --integration to run Clinic integration tests against DATABASE_URL, private database only).
// Missing device or private SDK stays UNVERIFIED (section 28). Captures (UI, API, persisted state, audit, downstream) are judged the same way.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUS, pass, fail, unverified, blocked, notApplicable, weakest, tally } from './lib/result.mjs';
import { readProgress, mergedAll, describe } from './lib/progress.mjs';
import { runJourneys } from './journeys.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
export const CASES = ['positive', 'refused', 'revoked', 'wrong_branch', 'wrong_person', 'retry', 'interrupted'];

const PORTAL = { kind: 'node', cwd: 'apps/api', file: 'src/passport-portal/passport-portal.node.test.ts' };
const EXTRAS = { kind: 'node', cwd: 'apps/api', file: 'src/passport-portal/portal-extras.node.test.ts' };
const STRINGS = { kind: 'node', cwd: 'apps/web', file: 'src/features/passport-portal/portal-strings.node.test.ts' };
const node = (base, name) => ({ ...base, name });
const IPORTAL = (name) => ({ kind: 'integration', file: 'apps/api/src/passport-portal/passport-portal.integration.test.ts', name });
const IIDENT = (name) => ({ kind: 'integration', file: 'apps/api/src/passport-identity/passport-identity.integration.test.ts', name });
const J = (step, layer = 'ENGINE') => ({ kind: 'journey', step, layer });
const EXT = (repoName, ref, name) => ({ kind: 'external', repo: repoName, ref, name });
const NA = (reason) => ({ applicable: false, reason });
const C = (...evidence) => ({ applicable: true, evidence });

export const ROWS = [
  { id: 'A01', level: 'P0', title: 'Identity', owner: 'ps-02', manifest: ['P02-R001', 'P03-R001', 'P04-R001'], flag: 'clinic.passport_identity_v1',
    cases: { positive: C(J('J02.claim'), IIDENT('masked confirmation only for the claimant')), refused: C(J('J10.refusal'), J('J09.wrong')), revoked: C(J('J05.revoke')), wrong_branch: C(IIDENT('tenant isolation')),
      wrong_person: C(J('J09.wrong'), J('J10.refusal')), retry: C(J('J11.retry')), interrupted: C(IIDENT('recovery: a reassigned SIM')) },
    captures: { ui: [], api: [IIDENT('masked confirmation')], state: [IIDENT('never stores raw factors')], audit: [], downstream: [J('J05.revoke')] } },
  { id: 'A02', level: 'P0', title: 'Branded portal', owner: 'ps-03/ps-09', manifest: ['P08-R001', 'P08-R002', 'P08-R004'], flag: 'clinic.passport_portal_v1',
    cases: { positive: C(node(PORTAL, /public projection is an allow-list/), node(STRINGS, /every locale has every key/)), refused: C(node(PORTAL, /slugs: format, reserved/), { kind: 'hosted', probe: 'H03.clinic.portal-unknown-slug' }), revoked: C(IPORTAL('unpublish hides it')),
      wrong_branch: C(IPORTAL('nothing from another organisation')), wrong_person: NA('a public page names no person'), retry: NA('publishing is idempotent state, no retry semantics specified'), interrupted: NA('no multi-step transaction in the public read path') },
    captures: { ui: [], api: [{ kind: 'hosted', probe: 'H03.clinic.portal-unknown-slug' }], state: [IPORTAL('draft has no public face')], audit: [], downstream: [] } },
  { id: 'A03', level: 'P0', title: 'Historic claim', owner: 'ps-02', manifest: ['P03-R001', 'P03-R008'], flag: 'clinic.passport_identity_v1',
    cases: { positive: C(J('J01.import'), J('J02.claim')), refused: C(J('J10.refusal')), revoked: C(J('J05.revoke')), wrong_branch: C(IIDENT('tenant isolation')), wrong_person: C(J('J09.wrong')), retry: C(J('J11.retry')), interrupted: C(IIDENT('throttles the sixth attempt')) },
    captures: { ui: [], api: [], state: [J('J01.walkin')], audit: [], downstream: [J('J05.revoke')] } },
  { id: 'A04', level: 'P0', title: 'QR registration and sharing', owner: 'ps-03/ps-04', manifest: ['P05-R006', 'P20-R004'], flag: 'clinic.passport_portal_v1',
    cases: { positive: C(node(PORTAL, /personal code verdicts/)), refused: C(IPORTAL('an expired code is refused')), revoked: C(IPORTAL('re-issuing revokes the previous code')), wrong_branch: C(node(PORTAL, /wrong branch/), IPORTAL('wrong branch and another organisation')), wrong_person: C(IPORTAL('another organisation')),
      retry: C(IPORTAL('two concurrent scans give exactly one success')), interrupted: NA('QR sharing (ps-04) not merged; scanning is a single request') },
    captures: { ui: [], api: [], state: [IPORTAL('raw code is never stored')], audit: [], downstream: [] } },
  { id: 'A05', level: 'P0', title: 'Granular consent', owner: 'ps-04', manifest: ['P20-R001', 'P20-R002', 'P20-R003'], flag: 'not registered yet',
    cases: { positive: C(J('J04.partial', 'MODEL')), refused: C(J('J04.partial', 'MODEL')), revoked: C(J('J05.revoke', 'MODEL')), wrong_branch: C(J('J04.reception', 'MODEL')), wrong_person: C(J('J04.temp', 'MODEL')), retry: C(), interrupted: C() },
    captures: { ui: [], api: [], state: [], audit: [], downstream: [] }, note: 'only the specification model is executed; the consent module is not merged' },
  { id: 'A06', level: 'P0', title: 'Provider relationships', owner: 'ps-05', manifest: ['P14-R001', 'P18-R001'], flag: 'not registered yet',
    cases: { positive: C(), refused: C(), revoked: C(), wrong_branch: C(), wrong_person: C(), retry: C(), interrupted: C() }, captures: { ui: [], api: [], state: [], audit: [], downstream: [] } },
  { id: 'A07', level: 'P0', title: 'Shared booking', owner: 'ps-05', manifest: ['P10-R001', 'P10-R002'], flag: 'not registered yet',
    cases: { positive: C(J('J03.book', 'MODEL')), refused: C(J('J07.pause', 'MODEL')), revoked: C(), wrong_branch: C(), wrong_person: C(), retry: C(), interrupted: C() }, captures: { ui: [], api: [], state: [], audit: [], downstream: [] } },
  { id: 'A08', level: 'P0', title: 'Service catalog', owner: 'ps-05', manifest: ['P09-R001'], flag: 'not registered yet',
    cases: { positive: C(), refused: C(), revoked: C(), wrong_branch: C(), wrong_person: NA('catalogue is not person-scoped'), retry: C(), interrupted: C() }, captures: { ui: [], api: [], state: [], audit: [], downstream: [] } },
  { id: 'A09', level: 'P0', title: 'Listing drafts', owner: 'ps-05', manifest: ['P09-R002', 'P09-R003'], flag: 'not registered yet',
    cases: { positive: C(), refused: C(), revoked: C(), wrong_branch: C(), wrong_person: NA('drafts are provider-scoped'), retry: C(), interrupted: C() }, captures: { ui: [], api: [], state: [], audit: [], downstream: [] } },
  { id: 'A10', level: 'P0', title: 'Vault', owner: 'ps-04', manifest: ['P19-R001', 'P19-R002'], flag: 'not registered yet',
    cases: { positive: C(J('J02.view', 'MODEL')), refused: C(J('J04.reception', 'MODEL')), revoked: C(J('J05.revoke', 'MODEL')), wrong_branch: C(), wrong_person: C(), retry: C(), interrupted: C() }, captures: { ui: [], api: [], state: [], audit: [], downstream: [] } },
  { id: 'A11', level: 'P0', title: 'Financial history', owner: 'ps-06', manifest: ['P15-R001', 'P15-R002', 'P15-R004'], flag: 'KX_PAY_ORCHESTRATION (existing)',
    cases: { positive: C(EXT('kiorly-marketplace', 'PR 331 6c97e55f', 'plan paid 85000 refunded 10000 net 75000'), J('J03.invoice', 'MODEL')), refused: C(J('J03.invoice', 'MODEL')), revoked: C(EXT('kiorly-marketplace', 'PR 331', 'refund after discovery pause')), wrong_branch: C(), wrong_person: C(EXT('kiorly-marketplace', 'PR 331', 'family payer no clinical access'), J('J03.invoice', 'MODEL')),
      retry: C(EXT('kiorly-marketplace', 'PR 331', 'duplicate row')), interrupted: C(EXT('kiorly-marketplace', 'PR 331', 'delayed charge, pending')) },
    captures: { ui: [], api: [], state: [EXT('kiorly-marketplace', 'PR 331', '9 integration tests on real Postgres 16')], audit: [], downstream: [] }, note: 'NearPay adapter BLOCKED (P15-R003): no approved SDK or sandbox' },
  { id: 'A12', level: 'P0', title: 'Recovery', owner: 'ps-02', manifest: ['P21-R001', 'P21-R003', 'P21-R004'], flag: 'clinic.passport_identity_v1',
    cases: { positive: C(IIDENT('frozen account refuses sharing')), refused: C(IIDENT('a reassigned SIM cannot take over')), revoked: C(IIDENT('dispute, freeze and unlink record a revocation order')), wrong_branch: C(IIDENT('tenant isolation')), wrong_person: C(IIDENT('a reassigned SIM cannot take over')), retry: C(), interrupted: C(IIDENT('72 hours')) },
    captures: { ui: [], api: [], state: [], audit: [], downstream: [IIDENT('revocation order for every surface')] } },
  { id: 'A13', level: 'P1', title: 'Family', owner: 'ps-04', manifest: ['P17-R001'], flag: 'not registered yet',
    cases: { positive: C(J('J08.dependent')), refused: C(J('J08.dependent')), revoked: C(J('J08.dependent')), wrong_branch: C(), wrong_person: C(J('J08.dependent', 'MODEL')), retry: C(), interrupted: C() }, captures: { ui: [], api: [], state: [], audit: [], downstream: [] } },
  { id: 'A14', level: 'P1', title: 'Cross-provider requests', owner: 'ps-05', manifest: ['P13-R001'], flag: 'not registered yet',
    cases: { positive: C(J('J04.partial', 'MODEL')), refused: C(J('J04.partial', 'MODEL')), revoked: C(), wrong_branch: C(), wrong_person: C(), retry: C(), interrupted: C() }, captures: { ui: [], api: [], state: [], audit: [], downstream: [] } },
  { id: 'A15', level: 'P1', title: 'Activation and readiness', owner: 'ps-05/ps-07', manifest: ['P25-R001', 'P23-R001'], flag: 'not registered yet',
    cases: { positive: C(J('J06.district', 'MODEL')), refused: C(J('J06.district', 'MODEL')), revoked: C(J('J07.pause', 'MODEL')), wrong_branch: C(), wrong_person: C(), retry: C(), interrupted: C() }, captures: { ui: [], api: [], state: [], audit: [], downstream: [] } },
];

// ps-04 (consent, family, Vault, export, QR): the module is in PR 310 at the time of writing. Node evidence is executed only if the file is present on this
// checkout (otherwise UNVERIFIED "file missing"); integration evidence is a pointer to the owner's CI. Titles come from the ps-04 test files.
const CONS = { kind: 'node', cwd: 'apps/api', file: 'src/passport-consent/passport-consent.node.test.ts' };
const ICONS = (name) => ({ kind: 'integration', file: 'apps/api/src/passport-consent/passport-consent.integration.test.ts', name });
const setCases = (id, cases) => Object.assign(ROWS.find((r) => r.id === id).cases, cases);
setCases('A05', { positive: C(node(CONS, /allows exactly the granted resource, action, purpose/), ICONS('reference journey: demographics approved')), refused: C(node(CONS, /reception is never granted a clinical report/), ICONS('partial approval, denial, widening attempts')), revoked: C(node(CONS, /another organisation, a revoked, an expired and a consumed grant all deny/), ICONS('reference journey')),
  wrong_branch: C(ICONS('staff transfer: a grant tied to a facility does not follow the clinician')), wrong_person: C(ICONS('tenant isolation: another organisation can never use a grant'), node(CONS, /sibling isolation/)), retry: C(ICONS('ONE_TIME grant: two concurrent uses give exactly one allow')), interrupted: C(ICONS('consent changes during an export')) });
setCases('A10', { positive: C(node(CONS, /accepts a clean pdf, png and jpeg/), ICONS('uploads: clean accepted')), refused: C(node(CONS, /rejects executables, wrong types, empty, oversize/), node(CONS, /quarantines active content/)), revoked: C(ICONS('consent changes during an export')), wrong_branch: C(ICONS('staff read goes through consent on every channel and a tenant boundary')),
  wrong_person: C(ICONS('provider-issued evidence versus patient upload')), retry: C(ICONS('interrupted download resumes from an offset')), interrupted: C(ICONS('interrupted download resumes from an offset')) });
setCases('A13', { positive: C(node(CONS, /book, pay, view, upload, share and manage are separate/), J('J08.dependent')), refused: C(node(CONS, /relationship alone grants nothing and unverified authority is refused/), J('J08.dependent')), revoked: C(node(CONS, /suspended, revoked and withdrawn delegations never allow/), J('J08.dependent')),
  wrong_branch: C(ICONS('tenant isolation: another organisation can never use a grant')), wrong_person: C(node(CONS, /sibling isolation: a delegation for one person gives nothing for another/), J('J08.dependent', 'MODEL')), retry: C(ICONS('age transition: guardian authority stops at majority')), interrupted: C(node(CONS, /an expired proxy is refused at the next check/)) });
setCases('A04', { refused: C(IPORTAL('an expired code is refused'), node(CONS, /redemption checks status, expiry, recipient and version/)), wrong_person: C(IPORTAL('another organisation'), ICONS('forwarded to someone else, expired, issuer session ended')), retry: C(IPORTAL('two concurrent scans give exactly one success'), ICONS('concurrent redemption gives exactly one grant')), interrupted: C(ICONS('forwarded to someone else, expired, issuer session ended')) });

// ---- execution of node evidence ----
const nodeCache = new Map();
function runNodeFile(ev) {
  const key = `${ev.cwd}|${ev.file}`;
  if (nodeCache.has(key)) return nodeCache.get(key);
  const abs = resolve(repo, ev.cwd, ev.file);
  let res;
  if (!existsSync(abs)) res = { ran: false, reason: `file missing: ${ev.cwd}/${ev.file}`, pass: [], fail: [] };
  else {
    const r = spawnSync('node', ['--import', 'tsx', '--test', ev.file], { cwd: resolve(repo, ev.cwd), encoding: 'utf8', timeout: 180000 });
    const lines = `${r.stdout}\n${r.stderr}`.split('\n');
    const okT = [], badT = [];
    for (const l of lines) { const m = /^\s*(✔|✖)\s+(.*?)(?:\s+\([\d.]+ms\))?$/.exec(l); if (m) (m[1] === '✔' ? okT : badT).push(m[2]); }
    res = { ran: true, pass: okT, fail: badT, exit: r.status };
  }
  nodeCache.set(key, res);
  return res;
}

export function judgeEvidence(ev, ctx) {
  switch (ev.kind) {
    case 'node': {
      const r = runNodeFile(ev);
      if (!r.ran) return unverified(r.reason);
      const hitFail = r.fail.find((t) => ev.name.test(t));
      if (hitFail) return fail(`${ev.cwd}/${ev.file}`, `failing test: ${hitFail}`);
      const hit = r.pass.find((t) => ev.name.test(t));
      return hit ? pass(`${ev.cwd}/${ev.file} :: ${hit}`, 'executed by acceptance.mjs') : unverified(`no passing test title matches ${ev.name} in ${ev.file}`);
    }
    case 'journey': {
      const step = ctx.journeys.journeys.flatMap((j) => j.steps).find((s) => s.id === ev.step);
      const l = step?.[ev.layer];
      // A specification model is not product enforcement: it never turns an acceptance case into PASS.
      if (ev.layer === 'MODEL') return l?.status === STATUS.PASS ? unverified(`MODEL only (${ev.step}): the specification table passes, but no product enforcement evidence exists for this case`) : (l ?? unverified(`journey step ${ev.step} absent`));
      return l ? { ...l, evidence: l.evidence ? `${ev.step}/${ev.layer}: ${l.evidence}` : null } : unverified(`journey step ${ev.step} layer ${ev.layer} absent`);
    }
    case 'hosted': {
      const p = ctx.hosted?.probes?.find((x) => x.id === ev.probe);
      return !p ? unverified(`hosted probe ${ev.probe} not run`) : p.status === 'PASS' ? pass(`${p.evidence} @ ${p.at}`, p.note) : p.status === 'BLOCKED' ? blocked(p.note, p.unblock) : fail(p.evidence, p.note);
    }
    case 'integration':
      return unverified(`pointer only: ${ev.file} :: ${ev.name} runs in owner CI on a private Postgres; not executed by this invocation`);
    case 'external':
      return unverified(`pointer only: ${ev.repo} ${ev.ref} :: ${ev.name}; runs in the owner repository CI`);
    default: return unverified('unknown evidence kind');
  }
}

function judgeCase(c, ctx) {
  if (!c.applicable) return { status: STATUS.NOT_APPLICABLE, note: c.reason, evidence: [] };
  if (c.evidence.length === 0) return { status: STATUS.UNVERIFIED, note: 'no evidence registered: the owning surface is not merged or has no test for this case', evidence: [] };
  const judged = c.evidence.map((e) => ({ ev: e, ...judgeEvidence(e, ctx) }));
  const anyFail = judged.find((j) => j.status === STATUS.FAIL);
  const anyPass = judged.find((j) => j.status === STATUS.PASS);
  // PASS needs an executed passing evidence; a failing evidence always wins; blocked beats unverified.
  const status = anyFail ? STATUS.FAIL : anyPass ? STATUS.PASS : judged.some((j) => j.status === STATUS.BLOCKED) ? STATUS.BLOCKED : STATUS.UNVERIFIED;
  return { status, note: (anyPass ?? judged[0]).note ?? '', evidence: judged.map((j) => ({ kind: j.ev.kind, status: j.status, ref: j.evidence ?? j.note })) };
}

export async function evaluate({ hosted, journeys, progress }) {
  const ctx = { hosted, journeys };
  const rows = ROWS.map((r) => {
    const cases = Object.fromEntries(CASES.map((k) => [k, judgeCase(r.cases[k], ctx)]));
    const caps = Object.fromEntries(Object.entries(r.captures).map(([k, ev]) => [k, ev.length ? judgeCase({ applicable: true, evidence: ev }, ctx) : { status: STATUS.UNVERIFIED, note: 'no capture registered', evidence: [] }]));
    const surface = r.manifest.length && progress ? (mergedAll(progress, r.manifest) ? 'MERGED' : `NOT MERGED (${describe(progress, r.manifest)})`) : 'unknown';
    const status = weakest([...Object.values(cases).map((c) => c.status), ...Object.values(caps).map((c) => c.status)]);
    return { id: r.id, level: r.level, title: r.title, owner: r.owner, flag: r.flag, surface, status, cases, captures: caps, note: r.note ?? '' };
  });
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const hp = resolve(here, 'evidence/hosted.json');
  const hosted = existsSync(hp) ? JSON.parse(readFileSync(hp, 'utf8')) : null;
  const progress = readProgress(resolve(repo, '_docs/kiorly-passport-scale'));
  const journeys = await runJourneys({ hosted });
  const rows = await evaluate({ hosted, journeys, progress });
  mkdirSync(resolve(here, 'evidence'), { recursive: true });
  writeFileSync(resolve(here, 'evidence/acceptance.json'), JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2) + '\n');
  const sym = { PASS: 'P', FAIL: 'F', UNVERIFIED: 'u', BLOCKED: 'B', NOT_APPLICABLE: '-' };
  console.log('row   lvl status      ' + CASES.map((c) => c.slice(0, 5).padEnd(5)).join(' ') + '  surface');
  for (const r of rows) console.log(`${r.id}  ${r.level}  ${r.status.padEnd(11)} ${CASES.map((c) => sym[r.cases[c].status].padEnd(5)).join(' ')}  ${r.surface.slice(0, 60)}`);
  const t = tally(rows.map((r) => r.status));
  const cs = tally(rows.flatMap((r) => CASES.map((c) => r.cases[c].status)));
  console.log(`rows: ${JSON.stringify(t)}\ncases: ${JSON.stringify(cs)}`);
  process.exit(rows.some((r) => r.status === STATUS.FAIL) ? 1 : 0);
}
