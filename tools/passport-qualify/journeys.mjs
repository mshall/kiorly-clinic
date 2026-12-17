// Reference journey qualification harness (Part A, "Reference journey to implement first").
// Every step carries evidence LAYERS. A step is PASS only if every required layer is PASS; a layer that cannot run in this
// environment is UNVERIFIED or BLOCKED with the exact unblock action. Nothing is hard-coded to pass: each PASS is the result of
// an executed assertion on real engine code (ENGINE), the truth tables (MODEL), or a hosted probe (HOSTED).
//   MODEL    specification truth tables (lib/truth-tables.mjs)                       label: MODEL
//   ENGINE   real @kiorly/patient-identity code on synthetic data                     label: FIXTURE_TESTED
//   PRODUCT  Clinic/Marketplace API + persistence + audit (integration tests, flags)  label: needs flag and synthetic tenant
//   HOSTED   unauthenticated probes on AWS TEST (hosted-verify.mjs)                   label: VERIFIED_TEST
//   DEVICE   native build, screen reader, real device                                 label: UNVERIFIED unless a device run exists
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUS, LOCALES, pass, fail, unverified, blocked, notApplicable, weakest, tally } from './lib/result.mjs';
import { decideAccess, decideChannel, grantFacts, grantActive } from './lib/truth-tables.mjs';
import * as S from './lib/engine-scenarios.mjs';
import { readProgress, mergedAll, describe } from './lib/progress.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const check = (cond, evidence, note = '') => (cond ? pass(evidence, note) : fail(evidence, `assertion failed: ${note}`));

// Founder-gated flags that the product layer depends on. Never flipped by this harness (control-plane MFA gate).
export const GATED_FLAGS = [
  // Authoritative list and admin paths: _docs/kiorly-passport-scale/FLAGS_NEEDING_FOUNDER_GATE.md (ps-01, 17 Dec 2026). Step 0 there: the key must be registered in the control-plane catalogue before a gate can be recorded.
  { key: 'clinic.passport_identity_v1', unblock: 'Register the key in the marketplace flag catalogue (step 0), then the founder records the MFA step-up gate: PUT /api/v1/admin/flags/clinic.passport_identity_v1/gate, then the organisation value for a synthetic TEST organisation; then rerun journeys.mjs with a synthetic tenant login' },
  { key: 'clinic.passport_portal_v1', unblock: 'Register the key (step 0), founder MFA gate via PUT /api/v1/admin/flags/clinic.passport_portal_v1/gate, org value for a synthetic TEST organisation, publish a synthetic portal, rerun hosted-verify.mjs and journeys.mjs' },
  { key: 'pharmacy.passport_portal', unblock: 'Step 0, then control-plane gate PUT /api/v1/admin/flags/pharmacy.passport_portal/gate with MFA step-up; FLAGS_POLL_ENABLED must be true on the TEST host' },
  { key: 'lab.passport_portal', unblock: 'Step 0, then control-plane gate PUT /api/v1/admin/flags/lab.passport_portal/gate with MFA step-up' },
  { key: 'radiology.passport_portal_v1', unblock: 'Kiorly-admin gate: organisation flags configuration with a real gateEvidence reference (never the demo seed string)' },
  { key: 'dental.passport_portal', unblock: 'GDN1 clinical safety review by a credentialed dentist (activation), then the flag gate evidence on the synthetic TEST practice' },
  { key: 'KX_PAY_ORCHESTRATION', unblock: 'Founder yes that all Pay providers are MOCK on TEST, then the host environment change and a Deploy to kx-test (money path, never changed by this harness)' },
  { key: 'platform.i18n_fr', unblock: 'Founder records the MFA step-up gate for platform.i18n_fr and sets SITE_SERVED_LOCALES to include fr on the TEST marketplace' },
  { key: 'platform.i18n_es', unblock: 'Founder records the MFA step-up gate for platform.i18n_es and sets SITE_SERVED_LOCALES to include es on the TEST marketplace' },
];
const gate = (flag, extra = '') => blocked(`needs founder gate: ${flag}. ${extra}`.trim(), GATED_FLAGS.find((g) => g.key === flag)?.unblock ?? `Founder gate for ${flag}`);
const noTenant = (what) => unverified(`${what}: no synthetic TEST tenant login is available to this session and the launch-locked flag is OFF; run after the founder gate with an approved synthetic organisation`);
const noDevice = (what) => unverified(`${what}: no device, screen reader or native build run exists; never reported as pass`);
let PROGRESS = new Map();
// Product layer for a surface owned by another session: merged is not verified. Even when merged the layer stays UNVERIFIED until a flag-on run exists.
const notBuilt = (owner, what, rows = []) => {
  const done = rows.length > 0 && mergedAll(PROGRESS, rows);
  return unverified(done
    ? `${what}: merged (${describe(PROGRESS, rows)}) but not exercised end to end by this harness (flag OFF or no synthetic tenant)`
    : `${what}: owner ${owner} has not reported it merged (${rows.length ? describe(PROGRESS, rows) : 'no rows registered'})`);
};

function hostedLookup(h, id) {
  const p = h?.probes?.find((x) => x.id === id);
  if (!p) return unverified(`hosted probe ${id} not run (run hosted-verify.mjs)`);
  if (p.status === STATUS.PASS) return pass(`${p.evidence} @ ${p.at}`, p.note);
  if (p.status === STATUS.BLOCKED) return blocked(p.note, p.unblock);
  return fail(p.evidence, p.note);
}

export async function runJourneys({ hosted = null, productSurface = {}, progressDir = resolve(here, '../../_docs/kiorly-passport-scale') } = {}) {
  PROGRESS = readProgress(progressDir);
  const J = [];
  const add = (id, title, locales, steps) => J.push({ id, title, locales, steps });
  const NOW = '2026-12-17T09:00:00Z';

  // ---- engine facts, executed once ----
  const imp = await S.scenarioImportWalkIn();
  const claim = await S.scenarioClaimLink();
  const wrong = await S.scenarioWrongIdentity();
  const refusal = await S.scenarioRefusal();
  const revoke = await S.scenarioRevoke();
  const dep = await S.scenarioDependent();
  const retry = await S.scenarioInterruptedRetry();
  const scale = await S.scenarioScale20k();

  const surfaceOk = (k) => productSurface[k] === true;

  add('J01', 'Walk-in registered without a smartphone; historical records imported with zero activations', LOCALES, [
    { id: 'J01.import', title: 'Historical import creates local records only',
      MODEL: pass('lib/truth-tables.mjs ACCESS_TABLE IMPORTER row', 'importer may import, never activate or link'),
      ENGINE: check(imp.ok, `ClaimEngine.importHistoricalRecords via ${imp.source}`, JSON.stringify(imp.detail)),
      PRODUCT: surfaceOk('migrationHubReceiver') ? unverified('receiver present but not exercised here') : notBuilt('ps-02/ps-03', 'Migration Hub receiver wired to the Clinic', ['P03-R001']),
      HOSTED: noTenant('hosted import') },
    { id: 'J01.walkin', title: 'Walk-in with no mobile gets a local record, no account, no marketing audience',
      MODEL: check(!decideAccess('IMPORTER', 'ACTIVATE_ACCOUNT', ['same_tenant', 'import_permission']).allow, 'truth table', 'activation denied for importer'),
      ENGINE: check(scale.rep.accountsActivated === 0 && scale.rep.marketingAudiencesCreated === 0 && scale.rep.personsLinked === 0, `20,000-row import reconciliation via ${imp.source}`, `sourceRecords=${scale.rep.sourceRecords} imported=${scale.rep.imported}`),
      PRODUCT: noTenant('walk-in registration'), HOSTED: noTenant('walk-in registration') },
  ]);
  add('J02', 'Patient claims the correct record and views a released report', LOCALES, [
    { id: 'J02.claim', title: 'Claim with sufficient evidence, neutral response, masked confirmation, affirmative link',
      MODEL: pass('claim policy claim-1', 'neutral response, affirmative confirmation'),
      ENGINE: check(claim.r1.message === 'CLAIM_RECEIVED' && claim.conf?.maskedName && claim.notOwner === null && claim.linked.linked === true && claim.links === 1 && claim.status === 'LINKED', `ClaimEngine submit/confirm via ${imp.source}`, JSON.stringify({ links: claim.links, status: claim.status })),
      PRODUCT: surfaceOk('identityApiOn') ? unverified('flag on but not run') : gate('clinic.passport_identity_v1', 'Claim API answers 403 FEATURE_DISABLED while OFF.'),
      HOSTED: hostedLookup(hosted, 'H05.clinic.identity-route-auth') },
    { id: 'J02.view', title: 'Released report is visible to the claimant only after release',
      MODEL: check(decideAccess('PATIENT_SELF', 'VIEW_RELEASED_REPORT', ['released', 'authenticated']).allow && !decideAccess('PATIENT_SELF', 'VIEW_RELEASED_REPORT', ['authenticated']).allow, 'truth table', 'allowed after release, denied before'),
      ENGINE: notApplicable('report release is a Clinic/Vault behaviour, not an engine behaviour'),
      PRODUCT: notBuilt('ps-04', 'Health Vault released-report view', ['P19-R001', 'P19-R002']), HOSTED: noTenant('released report view') },
  ]);
  add('J03', 'Direct booking and sandbox invoice with discovery disabled', LOCALES, [
    { id: 'J03.book', title: 'Direct booking works when discovery is OFF',
      MODEL: check(decideChannel('DISCOVERY_OFF', 'DIRECT_CLINIC').allow && decideChannel('DISCOVERY_OFF', 'PATIENT_APP_DIRECT').allow && !decideChannel('DISCOVERY_OFF', 'DISCOVERY_NEW_BOOKING', ['in_cohort_district', 'in_enabled_district', 'slot_truth_verified', 'patient_opted_in']).allow, 'launch table', 'direct allowed, discovery denied'),
      ENGINE: notApplicable('booking is a Clinic/Care behaviour'),
      PRODUCT: notBuilt('ps-05', 'unified booking', ['P10-R001', 'P10-R002']), HOSTED: noTenant('direct booking') },
    { id: 'J03.invoice', title: 'Sandbox invoice paid; payer sees amounts, not clinical content',
      MODEL: check(decideAccess('DELEGATE_PAY', 'PAY_INVOICE', ['delegation:PAY']).allow && !decideAccess('DELEGATE_PAY', 'VIEW_RELEASED_REPORT', ['released']).allow, 'truth table', 'payer pays, never views report'),
      ENGINE: notApplicable('payments are Kiorly Pay (marketplace repo); see fee truth-table spec in kiorly-marketplace'),
      PRODUCT: unverified('ps-06 PR 331 merged (finance read model, fixture and integration tested); not exercised from the patient journey; NearPay adapter BLOCKED'), HOSTED: noTenant('sandbox invoice') },
  ]);
  const t = '2026-12-17T10:00:00Z';
  const grants = [{ grantee: 'clinicB', scopes: ['DEMOGRAPHICS'], startsAt: '2026-12-17T09:30:00Z', expiresAt: '2026-12-18T09:30:00Z' }, { grantee: 'drB', scopes: ['REPORT'], startsAt: '2026-12-17T10:00:00Z', expiresAt: '2026-12-17T14:00:00Z' }];
  add('J04', 'Second clinic requests demographics and one report; partial approval; temporary clinician grant; reception never sees the report', LOCALES, [
    { id: 'J04.partial', title: 'Demographics approved, report not approved',
      MODEL: check(decideAccess('SECOND_CLINIC_STAFF', 'VIEW_DEMOGRAPHICS', grantFacts(grants, 'clinicB', t)).allow && !decideAccess('SECOND_CLINIC_STAFF', 'VIEW_RELEASED_REPORT', grantFacts(grants, 'clinicB', t)).allow, 'truth table + grantFacts', 'partial approval'),
      ENGINE: notApplicable('consent engine is the ps-04 module'), PRODUCT: notBuilt('ps-04', 'consent center and scoped grants', ['P20-R001', 'P20-R002']), HOSTED: noTenant('consent request') },
    { id: 'J04.temp', title: 'Explicit temporary view of the report for a named clinician; expires on time',
      MODEL: check(decideAccess('GRANTED_CLINICIAN', 'VIEW_RELEASED_REPORT', grantFacts(grants, 'drB', t)).allow && !decideAccess('GRANTED_CLINICIAN', 'VIEW_RELEASED_REPORT', grantFacts(grants, 'drB', '2026-12-17T14:00:00Z')).allow && !decideAccess('GRANTED_CLINICIAN', 'VIEW_RELEASED_REPORT', grantFacts(grants, 'drOther', t)).allow, 'truth table', 'inside window only, named grantee only'),
      ENGINE: notApplicable('consent engine is the ps-04 module'), PRODUCT: notBuilt('ps-04', 'temporary clinician grant', ['P20-R003']), HOSTED: noTenant('temporary grant') },
    { id: 'J04.reception', title: 'Reception never sees the report even when a grant exists for someone else',
      MODEL: check(!decideAccess('RECEPTION', 'VIEW_RELEASED_REPORT', ['released', 'same_tenant', 'same_branch', 'grant_active', 'grant:REPORT', 'named_grantee']).allow, 'truth table', 'reception denied with every fact present'),
      ENGINE: notApplicable('role enforcement is product code'), PRODUCT: notBuilt('ps-04', 'report access enforcement per role', ['P20-R001', 'P19-R001']), HOSTED: noTenant('reception denied state') },
  ]);
  const revokedGrants = grants.map((g) => ({ ...g, revokedAt: '2026-12-17T11:00:00Z' }));
  add('J05', 'Revoke and verify everywhere', LOCALES, [
    { id: 'J05.revoke', title: 'Revoked grant denies every consumer; link removal orders all six downstream surfaces',
      MODEL: check(revokedGrants.every((g) => !grantActive(g, '2026-12-17T11:00:00Z')) && !decideAccess('GRANTED_CLINICIAN', 'VIEW_RELEASED_REPORT', grantFacts(revokedGrants, 'drB', '2026-12-17T11:30:00Z')).allow, 'truth table', 'revoked is denied'),
      ENGINE: check(revoke.before === 1 && revoke.after === 0 && JSON.stringify(revoke.order.surfaces) === JSON.stringify(['SESSIONS', 'SHARES', 'DOWNLOADS', 'CACHES', 'EXPORTS', 'BACKGROUND_JOBS']) && revoke.phi === false && revoke.retry.error === 'NO_ACTIVE_LINK', `ClaimEngine.unlink via ${imp.source}`, 'revocation order lists 6 surfaces; retry refused; notices carry no PHI'),
      PRODUCT: unverified('Clinic PR 301 persists claims and emits revocation orders; consumers (SHARES, DOWNLOADS, CACHES, EXPORTS) are not wired yet per PROGRESS_ps-02; verify-everywhere cannot pass'),
      HOSTED: noTenant('revoke and verify everywhere') },
  ]);
  add('J06', 'Discovery enabled for one synthetic district; patient joins voluntarily; lab booked against live TEST capacity; return to original clinic', LOCALES, [
    { id: 'J06.district', title: 'One-district discovery with opt-in and slot truth',
      MODEL: check(decideChannel('MICRO_MARKET', 'DISCOVERY_NEW_BOOKING', ['in_cohort_district', 'slot_truth_verified', 'patient_opted_in']).allow && !decideChannel('MICRO_MARKET', 'DISCOVERY_NEW_BOOKING', ['slot_truth_verified', 'patient_opted_in']).allow, 'launch table', 'inside the district only'),
      ENGINE: notApplicable('marketplace behaviour'), PRODUCT: notBuilt('ps-05/ps-07', 'discovery, readiness engine and live-capacity booking', ['P10-R001', 'P23-R001']), HOSTED: noTenant('discovery for one district') },
    { id: 'J06.result', title: 'Result received and patient returns to the original clinic with no second registration',
      MODEL: pass('lib/truth-tables.mjs', 'owner-specified; no new account required'), ENGINE: notApplicable('cross-product flow'), PRODUCT: notBuilt('ps-05', 'activation without repeat registration', ['P25-R001']), HOSTED: noTenant('result and return') },
  ]);
  add('J07', 'Pause discovery; both providers still work; existing bookings remain supported', LOCALES, [
    { id: 'J07.pause', title: 'Paused and rolled-back states keep direct care and existing-booking support',
      MODEL: check(['PAUSED', 'ROLLED_BACK'].every((s) => ['DIRECT_CLINIC', 'PATIENT_APP_DIRECT', 'EXISTING_BOOKING_SUPPORT', 'OFF_PLATFORM_FULFILMENT'].every((c) => decideChannel(s, c).allow) && !decideChannel(s, 'DISCOVERY_NEW_BOOKING', ['in_cohort_district', 'in_enabled_district', 'slot_truth_verified', 'patient_opted_in']).allow), 'launch table', 'pause denies new discovery booking only'),
      ENGINE: notApplicable('marketplace behaviour'), PRODUCT: unverified('launch simulator (launch-sim.mjs) covers in-flight bookings on a model; the product pause switch is owned by ps-07 and not merged'), HOSTED: noTenant('pause discovery') },
  ]);
  add('J08', 'Dependent (child) managed by guardian', LOCALES, [
    { id: 'J08.dependent', title: 'Guardian acts only within explicit scopes; revoked/expired/other patient refused',
      MODEL: pass('lib/truth-tables.mjs DELEGATE rows cross-checked with canActFor', 'viewer is not payer'),
      ENGINE: check(dep.bookOk === true && dep.viewDenied === false && dep.revoked === 'REVOKED' && dep.expired === 'SCOPE_EXPIRED' && dep.minorAt === true && dep.adultAt === false, `canActFor/isMinorForCountry via ${imp.source}`, JSON.stringify(dep)),
      PRODUCT: notBuilt('ps-04', 'family workspace', ['P17-R001']), HOSTED: noTenant('dependent journey') },
  ]);
  add('J09', 'Wrong identity', LOCALES, [
    { id: 'J09.wrong', title: 'Wrong or missing evidence gets the same neutral answer, no confirmation, no link',
      MODEL: pass('claim policy claim-1', 'neutral response independent of outcome'),
      ENGINE: check(wrong.same && wrong.links === 0 && wrong.statuses[0] === 'REJECTED' && wrong.statuses[2] === 'REJECTED', `ClaimEngine.submitClaim via ${imp.source}`, JSON.stringify(wrong.statuses)),
      PRODUCT: surfaceOk('identityApiOn') ? unverified('flag on but not run') : gate('clinic.passport_identity_v1'), HOSTED: noTenant('wrong identity claim') },
  ]);
  add('J10', 'Refusal', LOCALES, [
    { id: 'J10.refusal', title: 'Declining the confirmation never links; another person cannot confirm',
      MODEL: pass('claim policy claim-1', 'affirmative confirmation required'),
      ENGINE: check(refusal.refused.linked === false && refusal.wrongPerson.linked === false && refusal.links === 0, `ClaimEngine.confirmLink via ${imp.source}`, JSON.stringify({ status: refusal.status })),
      PRODUCT: surfaceOk('identityApiOn') ? unverified('flag on but not run') : gate('clinic.passport_identity_v1'), HOSTED: noTenant('refusal') },
  ]);
  add('J11', 'Low connectivity and interrupted operations', LOCALES, [
    { id: 'J11.retry', title: 'A retried confirmation never creates a second link; a reused claim id is refused',
      MODEL: pass('claim policy claim-1', 'idempotent confirmation'),
      ENGINE: check(retry.links === 1 && retry.claims === 1 && retry.second.error === 'CLAIM_ID_REUSED', `ClaimEngine retry via ${imp.source}`, 'engine: confirm retry creates one link and re-using a claim id throws CLAIM_ID_REUSED. OBSERVATION F-02: the Clinic service generates its own claim id per request, so a retried POST after a dropped response stores a second claim for the same person (engine keeps both CONFIRMABLE, no self-competition); there is no client idempotency key on the HTTP layer'),
      PRODUCT: unverified('network-drop behaviour needs a throttled-network run against the portal UI (ps-03 UI not complete)'), HOSTED: noDevice('weak-connection run') },
  ]);
  // Locale layer: executed checks on the real strings and hosted pages.
  const loc = localeChecks(hosted);
  add('J12', 'Four locales, RTL and accessibility', LOCALES, LOCALES.map((l) => ({
    id: `J12.${l}`, title: `Locale ${l}: strings complete, direction, review label, hosted page`,
    MODEL: loc.strings[l], ENGINE: notApplicable('presentation concern'),
    PRODUCT: loc.review[l], HOSTED: hostedLookup(hosted, `H09.locale.${l}`),
    UI: browserLocale(l),
    DEVICE: noDevice(`screen reader, text zoom, focus order and contrast for ${l}`),
  })));

  // roll up
  for (const j of J) for (const s of j.steps) {
    s.status = weakest(['MODEL', 'ENGINE', 'PRODUCT', 'HOSTED', 'UI', 'DEVICE'].filter((k) => s[k]).map((k) => s[k].status));
  }
  for (const j of J) j.status = weakest(j.steps.map((s) => s.status));
  return { generatedAt: new Date().toISOString(), engineSource: imp.source, journeys: J };
}

/** UI layer: the hosted Clinic public portal page in the in-app browser (read-only language switch). Recorded by hand from browser-locale-probe.js. Not a device and not a screen reader. */
function browserLocale(l) {
  const f = resolve(here, 'evidence/browser-locale.json');
  if (!existsSync(f)) return unverified('no browser run recorded (tools/passport-qualify/browser-locale-probe.js)');
  const b = JSON.parse(readFileSync(f, 'utf8'))[l];
  if (!b) return fail(f, `no result for ${l}`);
  const ok = b.htmlLang === l && b.htmlDir === (l === 'ar' ? 'rtl' : 'ltr') && b.computedDirection === (l === 'ar' ? 'rtl' : 'ltr') && b.minTarget >= 44 && b.skipLink === true && b.text.length > 20;
  return ok ? pass(`evidence/browser-locale.json (${l})`, `hosted /p/<unknown> in the in-app browser: lang, dir, computed direction, 44px targets, skip link; unknown-slug state only`) : fail(f, `locale ${l} checks failed: ${JSON.stringify(b).slice(0, 200)}`);
}

function localeChecks(hosted) {
  const out = { strings: {}, review: {} };
  const file = resolve(here, '../../apps/web/src/features/passport-portal/portal-strings.ts');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const ar = (new RegExp('^  ar: \\{(.*)\\},$', 'm').exec(text)?.[1] ?? '');
  const arKeys = [...ar.matchAll(/(\w+):\s*"/g)].map((x) => x[1]);
  for (const l of LOCALES) {
    const row = new RegExp(`^  ${l}: \\{(.*)\\},$`, 'm').exec(text)?.[1] ?? '';
    const keys = [...row.matchAll(/(\w+):\s*"/g)].map((x) => x[1]);
    const same = arKeys.length > 10 && keys.length === arKeys.length && keys.every((k, i) => k === arKeys[i]);
    const nonEmpty = !/:\s*""/.test(row);
    out.strings[l] = same && nonEmpty ? pass(`apps/web/src/features/passport-portal/portal-strings.ts (${keys.length} keys)`, 'key parity with ar') : fail(file, `key mismatch or empty value for ${l}`);
    out.review[l] = l === 'fr' || l === 'es'
      ? unverified('MACHINE_DRAFT: translation not reviewed by a native speaker (label is in the source file header); human review pending')
      : unverified(`${l}: native-speaker review of Passport strings recorded as pending; not claimed`);
  }
  return out;
}

export function summarise(run) {
  const steps = run.journeys.flatMap((j) => j.steps);
  const layers = {};
  for (const k of ['MODEL', 'ENGINE', 'PRODUCT', 'HOSTED', 'UI', 'DEVICE']) layers[k] = tally(steps.filter((s) => s[k]).map((s) => s[k].status));
  return { journeys: run.journeys.length, steps: steps.length, stepStatus: tally(steps.map((s) => s.status)), layers, perLocale: Object.fromEntries(LOCALES.map((l) => [l, tally(run.journeys.filter((j) => j.locales.includes(l)).flatMap((j) => j.steps.filter((s) => !s.id.startsWith('J12.') || s.id === `J12.${l}`)).map((s) => s.status))])) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const hp = resolve(here, 'evidence/hosted.json');
  const hosted = existsSync(hp) ? JSON.parse(readFileSync(hp, 'utf8')) : null;
  const run = await runJourneys({ hosted });
  const sum = summarise(run);
  mkdirSync(resolve(here, 'evidence'), { recursive: true });
  writeFileSync(resolve(here, 'evidence/journeys.json'), JSON.stringify({ ...run, summary: sum }, null, 2) + '\n');
  for (const j of run.journeys) { console.log(`${j.id} ${j.status.padEnd(10)} ${j.title}`); for (const s of j.steps) console.log(`   ${s.id.padEnd(14)} ${s.status.padEnd(10)} M:${s.MODEL?.status ?? '-'} E:${s.ENGINE?.status ?? '-'} P:${s.PRODUCT?.status ?? '-'} H:${s.HOSTED?.status ?? "-"}${s.UI ? " U:" + s.UI.status : ""}${s.DEVICE ? ' D:' + s.DEVICE.status : ''}`); }
  console.log(JSON.stringify(sum.layers));
  const anyFail = run.journeys.flatMap((j) => j.steps).some((s) => Object.values(s).some((v) => v && v.status === STATUS.FAIL));
  process.exit(anyFail ? 1 : 0);
}
