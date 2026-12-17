// Executable engine scenarios on synthetic data, using the real @kiorly/patient-identity ClaimEngine. Evidence label: FIXTURE_TESTED.
import { loadEngine } from './engine.mjs';

const NOW = '2026-12-17T09:00:00Z';
import { createHash } from 'node:crypto';
/** Deterministic synthetic person reference in the engine's KUPID format. */
export const K = (label) => 'kupid_' + createHash('sha256').update('ps08|' + label).digest('base64url').slice(0, 22);
const later = (m) => new Date(new Date(NOW).getTime() + m * 60000).toISOString();

export async function makeWorld() {
  const { mod, source } = await loadEngine();
  let n = 0;
  const newId = (p) => `${p}${(++n).toString(36)}`;
  const ids = new mod.IdentifierRegistry(newId);
  const eng = new mod.ClaimEngine(ids, { blindKey: 'synthetic-only-passport-qualify-fixture', newId, maxAttempts: 5, windowSeconds: 3600 });
  return { mod, source, ids, eng };
}

// 12 synthetic historical records (clinic A). Numbers are synthetic and never real national ids.
export const SYNTH_ROWS = [
  { sourceRowId: 'r1', localNumber: 'A-0001', nationalId: '29001010100011', mobile: '+201000000001', dob: '1990-01-01', displayName: 'Synthetic Walkin One' },
  { sourceRowId: 'r2', localNumber: 'A-0002', nationalId: '29002020200022', mobile: '+201000000002', dob: '1990-02-02', displayName: 'Synthetic Walkin Two' },
  { sourceRowId: 'r3', localNumber: 'A-0003', mobile: '+201000000003', dob: '2015-03-03', displayName: 'Synthetic Child Three', sensitive: true },
];

export async function scenarioImportWalkIn() {
  const w = await makeWorld();
  const rep = w.eng.importHistoricalRecords('EG', 'orgA', SYNTH_ROWS, [{ attachmentId: 'att1', sourceRowId: 'r1' }, { attachmentId: 'att9', sourceRowId: 'rX' }]);
  const ok = rep.sourceRecords === 3 && rep.imported === 3 && rep.accountsActivated === 0 && rep.marketingAudiencesCreated === 0 && rep.personsLinked === 0 && rep.orphanAttachments === 1;
  return { ok, detail: rep, source: w.source };
}

export async function scenarioClaimLink() {
  const w = await makeWorld();
  w.eng.importHistoricalRecords('EG', 'orgA', SYNTH_ROWS);
  const base = { claimantPersonRef: K('perA'), claimantAssurance: 'IA3', method: 'VISIT_QR', market: 'EG', orgRef: 'orgA', possessionVerified: true, now: NOW };
  const r1 = w.eng.submitClaim({ ...base, claimId: 'c1', presented: { localNumber: 'A-0001', nationalId: '29001010100011', dob: '1990-01-01' } });
  const conf = w.eng.getConfirmation('c1', K('perA'));
  const notOwner = w.eng.getConfirmation('c1', K('perIntruder'));
  const linked = w.eng.confirmLink('c1', K('perA'), true, later(1));
  const again = w.eng.confirmLink('c1', K('perA'), true, later(2));
  const rec = w.ids.recordsForPerson(K('perA'));
  return { r1, conf, notOwner, linked, again, links: rec.length, status: w.eng.claims.get('c1').status };
}

export async function scenarioWrongIdentity() {
  const w = await makeWorld();
  w.eng.importHistoricalRecords('EG', 'orgA', SYNTH_ROWS);
  const base = { claimantPersonRef: K('perB'), claimantAssurance: 'IA3', method: 'VISIT_QR', market: 'EG', orgRef: 'orgA', possessionVerified: true, now: NOW };
  const wrong = w.eng.submitClaim({ ...base, claimId: 'w1', presented: { localNumber: 'A-0001', nationalId: '29009090900099', dob: '1991-05-05' } });
  const missing = w.eng.submitClaim({ ...base, claimId: 'w2', presented: { localNumber: 'A-9999', nationalId: '29001010100011' } });
  const phoneOnly = w.eng.submitClaim({ ...base, claimId: 'w3', presented: { mobile: '+201000000001' } });
  const same = JSON.stringify({ ...wrong, claimId: '' }) === JSON.stringify({ ...missing, claimId: '' }) && JSON.stringify({ ...wrong, claimId: '' }) === JSON.stringify({ ...phoneOnly, claimId: '' });
  const confs = ['w1', 'w2', 'w3'].map((c) => w.eng.getConfirmation(c, K('perB')));
  const links = w.ids.recordsForPerson(K('perB')).length;
  return { same, confsNull: confs.every((c) => c === null), links, statuses: ['w1', 'w2', 'w3'].map((c) => w.eng.claims.get(c).status) };
}

export async function scenarioRefusal() {
  const w = await makeWorld();
  w.eng.importHistoricalRecords('EG', 'orgA', SYNTH_ROWS);
  w.eng.submitClaim({ claimId: 'f1', claimantPersonRef: K('perC'), claimantAssurance: 'IA3', method: 'INVITATION', market: 'EG', orgRef: 'orgA', possessionVerified: true, presented: { localNumber: 'A-0002', nationalId: '29002020200022', dob: '1990-02-02' }, now: NOW });
  const refused = w.eng.confirmLink('f1', K('perC'), false, later(1));
  const wrongPerson = w.eng.confirmLink('f1', K('perOther'), true, later(2));
  return { refused, wrongPerson, links: w.ids.recordsForPerson(K('perC')).length, status: w.eng.claims.get('f1').status };
}

export async function scenarioRevoke() {
  const w = await makeWorld();
  w.eng.importHistoricalRecords('EG', 'orgA', SYNTH_ROWS);
  w.eng.submitClaim({ claimId: 'v1', claimantPersonRef: K('perD'), claimantAssurance: 'IA3', method: 'VISIT_QR', market: 'EG', orgRef: 'orgA', possessionVerified: true, presented: { localNumber: 'A-0001', nationalId: '29001010100011', dob: '1990-01-01' }, now: NOW });
  w.eng.confirmLink('v1', K('perD'), true, later(1));
  const before = w.ids.recordsForPerson(K('perD')).length;
  const order = w.eng.unlink('v1', later(5));
  const after = w.ids.recordsForPerson(K('perD')).length;
  const retry = (() => { try { return w.eng.unlink('v1', later(6)); } catch (e) { return { error: String(e.message ?? e) }; } })();
  return { before, after, order, retry, notes: w.eng.notifications.map((x) => x.template), phi: w.eng.notifications.some((x) => x.containsPhi) };
}

export async function scenarioDependent() {
  const w = await makeWorld();
  const rel = (scopes, extra = {}) => ({ type: 'LEGAL_GUARDIAN', patientId: 'child1', relatedPersonId: 'parent1', grants: scopes.map((s) => ({ scope: s })), ...extra });
  const c = w.mod.canActFor;
  return {
    bookOk: c(rel(['BOOK_APPOINTMENTS']), 'BOOK_APPOINTMENTS', NOW).allowed,
    viewDenied: c(rel(['BOOK_APPOINTMENTS']), 'VIEW_RECORDS', NOW).allowed,
    wrongPatientRel: c({ ...rel(['VIEW_RECORDS']), patientId: 'child2' }, 'VIEW_RECORDS', NOW).allowed, // caller must compare patientId; engine answers for the relationship passed
    revoked: c(rel(['VIEW_RECORDS'], { revokedAt: '2026-12-17T08:00:00Z' }), 'VIEW_RECORDS', NOW).code,
    expired: c({ ...rel([]), grants: [{ scope: 'VIEW_RECORDS', expiresAt: '2026-12-17T08:00:00Z' }] }, 'VIEW_RECORDS', NOW).code,
    minorAt: w.mod.isMinorForCountry('2015-03-03', NOW, 'EG'),
    adultAt: w.mod.isMinorForCountry('2005-03-03', NOW, 'EG'),
  };
}

export async function scenarioInterruptedRetry() {
  const w = await makeWorld();
  w.eng.importHistoricalRecords('EG', 'orgA', SYNTH_ROWS);
  const input = { claimId: 'i1', claimantPersonRef: K('perE'), claimantAssurance: 'IA3', method: 'PORTAL_REQUEST', market: 'EG', orgRef: 'orgA', possessionVerified: true, presented: { localNumber: 'A-0001', nationalId: '29001010100011', dob: '1990-01-01' }, now: NOW };
  const first = w.eng.submitClaim(input);
  const second = (() => { try { return w.eng.submitClaim(input); } catch (e) { return { error: String(e.message ?? e) }; } })();
  w.eng.confirmLink('i1', K('perE'), true, later(1));
  w.eng.confirmLink('i1', K('perE'), true, later(2)); // retry after a dropped response
  return { first, second, links: w.ids.recordsForPerson(K('perE')).length, claims: w.eng.counts().claims };
}

export async function scenarioScale20k() {
  const w = await makeWorld();
  const rows = [];
  for (let i = 0; i < 20000; i += 1) {
    const dup = i % 100 === 0 && i > 0; // 1% repeat the previous person's national id
    rows.push({ sourceRowId: `s${i}`, localNumber: `A-${100000 + i}`, nationalId: dup ? `29${String(i - 1).padStart(12, '0')}` : `29${String(i).padStart(12, '0')}`, mobile: `+2010${String(i % 9000).padStart(8, '0')}`, dob: '1980-01-01', displayName: `Synthetic ${i}` });
  }
  const before = w.eng.counts();
  const rep = w.eng.importHistoricalRecords('EG', 'orgA', rows);
  const after = w.eng.counts();
  return { before, after, rep };
}
