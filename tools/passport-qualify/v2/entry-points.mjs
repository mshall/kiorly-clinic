// Six entry points run separately (V2 section 27): Clinic, Pharmacy, Lab, Dental, Radiology, Nursing x six cases.
// Each product gets its OWN world, org namespace and identifier kind. Layers: ENGINE (real engine, local), PRODUCT (owner rows, never executed here),
// POSTED (hosted AWS TEST run) = UNVERIFIED unless a hosted result file exists. Local and simulator results are never labelled posted.
import { makeWorld, K } from '../lib/engine-scenarios.mjs';
import { pass, fail, unverified, weakest } from '../lib/result.mjs';
import { AuthorityModel } from './lib/authority-model.mjs';
import { productLayer, readV2Progress } from './suite.mjs';

export const PRODUCTS = [
  { id: 'clinic', idKind: 'MRN', org: 'org-clinic', ns: 'MRN', sdkRows: ['P01-V2-R008'] },
  { id: 'pharmacy', idKind: 'receipt number (guest allowed)', org: 'org-pharmacy', ns: 'RX', sdkRows: ['P01-V2-R007'] },
  { id: 'lab', idKind: 'specimen/order number', org: 'org-lab', ns: 'LAB', sdkRows: ['P01-V2-R007'] },
  { id: 'dental', idKind: 'chart number + plan', org: 'org-dental', ns: 'DEN', sdkRows: ['P01-V2-R008'] },
  { id: 'radiology', idKind: 'accession/study id', org: 'org-radiology', ns: 'RAD', sdkRows: ['P01-V2-R008'] },
  { id: 'nursing', idKind: 'visit number (service location)', org: 'org-nursing', ns: 'NUR', sdkRows: ['P01-V2-R008'] },
];
export const CASES = ['first registration', 'existing reuse', 'guest/manual path', 'refusal', 'authorized release', 'isolation'];
const NOW = '2026-12-18T09:00:00Z';
const later = (m) => new Date(new Date(NOW).getTime() + m * 60000).toISOString();
const row = (prod, n) => ({ sourceRowId: `${prod.ns}${n}`, localNumber: `${prod.ns}-${n}`, nationalId: `29${String(n).padStart(12, '0')}`, mobile: `+2010${String(n).padStart(8, '0')}`, dob: '1990-01-01' });
const base = (prod, ref) => ({ claimantPersonRef: ref, claimantAssurance: 'IA3', method: 'VISIT_QR', market: 'EG', orgRef: prod.org, possessionVerified: true, now: NOW });
const ok = (c, ev, note) => (c ? pass(ev, note) : fail(ev, `assertion failed: ${note}`));

async function runProduct(prod, progress) {
  const w = await makeWorld(); const me = K(`${prod.id}-p1`); const out = {};
  w.eng.importHistoricalRecords('EG', prod.org, [row(prod, 1), row(prod, 2), row(prod, 3)]);
  // 1 first registration
  const r1 = w.eng.submitClaim({ ...base(prod, me), claimId: 'c1', presented: { localNumber: `${prod.ns}-1`, nationalId: row(prod, 1).nationalId, dob: '1990-01-01' } });
  const l1 = w.eng.confirmLink('c1', me, true, later(1));
  out[0] = ok(r1.received && l1.linked && w.ids.recordsForPerson(me).length === 1 && w.eng.counts().byStatus.ACTIVATED === undefined, 'engine:claim+confirm', 'one affirmative link, no account activation');
  // 2 existing reuse: same person registers at another product namespace, no second person
  const other = PRODUCTS.find((p) => p.id !== prod.id);
  const rec = w.ids.registerLocalRecord({ market: 'EG', orgRef: other.org, localNumber: `${other.ns}-9`, origin: 'REGISTRATION' }); w.ids.linkLocalRecord(rec.mappingRef, me, 1, later(2));
  const recs = w.ids.recordsForPerson(me);
  out[1] = ok(recs.length === 2 && new Set(recs.map((r) => r.orgRef)).size === 2, 'engine:registerLocalRecord+link', 'same person, two namespaces, nothing copied');
  // 3 guest/manual: weak evidence (phone only) is neutral and links nothing; manual review needs two different reviewers
  const guest = K(`${prod.id}-guest`);
  w.eng.submitClaim({ ...base(prod, guest), claimId: 'g1', presented: { mobile: row(prod, 2).mobile } });
  const confNull = w.eng.getConfirmation('g1', guest) === null && w.ids.recordsForPerson(guest).length === 0;
  w.eng.submitClaim({ ...base(prod, guest), method: 'MANUAL_REVIEW', claimId: 'm1', presented: { localNumber: `${prod.ns}-3`, nationalId: row(prod, 3).nationalId, dob: '1990-01-01' } });
  let sameReviewer = 'no-throw'; try { w.eng.resolveReview('m1', 'rev1', 'rev1', true, later(3)); } catch (e) { sameReviewer = e.code || 'throw'; }
  const linkedBeforeConfirm = w.ids.recordsForPerson(guest).length;
  out[2] = ok(confNull && sameReviewer !== 'no-throw' && linkedBeforeConfirm === 0, 'engine:manual review', `phone-only neutral; maker=checker refused (${sameReviewer}); approval never auto-links`);
  // 4 refusal
  const refuser = K(`${prod.id}-ref`);
  w.eng.submitClaim({ ...base(prod, refuser), claimId: 'f1', presented: { localNumber: `${prod.ns}-2`, nationalId: row(prod, 2).nationalId, dob: '1990-01-01' } });
  const refused = w.eng.confirmLink('f1', refuser, false, later(4));
  out[3] = ok(refused.linked === false && w.ids.recordsForPerson(refuser).length === 0, 'engine:confirmLink false', 'refusal links nothing');
  // 5 authorized release: clinician with patient grant reads, reception/cashier never
  const m = new AuthorityModel(); const doc = { id: 'doc', role: 'CLINICIAN', org: 'x' }; const res = { id: `${prod.id}-result`, org: prod.org };
  m.grant({ id: 'g', subject: me, grantee: 'doc', resource: res.id });
  const allow = m.can(doc, res); const recep = m.can({ id: 'r', role: 'RECEPTION', org: prod.org }, res); m.revoke('g');
  out[4] = ok(allow && !recep && !m.can(doc, res), 'model:AuthorityModel', 'grant needed; reception denied; revocation effective');
  // 6 isolation: another product's tenant cannot resolve this product's local number, claim in the wrong tenant is neutral
  const foreign = other.org; const found = w.ids.findLocalRecord('EG', foreign, `${prod.ns}-1`);
  const xr = w.eng.submitClaim({ ...base({ ...prod, org: foreign }, K('intruder')), claimId: 'x1', presented: { localNumber: `${prod.ns}-1`, nationalId: row(prod, 1).nationalId, dob: '1990-01-01' } });
  out[5] = ok(found === null && w.ids.recordsForPerson(K('intruder')).length === 0 && xr.received === true, 'engine:findLocalRecord cross-tenant', 'no cross-tenant resolution; neutral claim response');
  return out;
}

export async function runEntryMatrix() {
  const progress = readV2Progress(); const cells = [];
  for (const prod of PRODUCTS) {
    const engine = await runProduct(prod, progress);
    CASES.forEach((c, i) => {
      const product = productLayer(prod.sdkRows, progress);
      const layers = { ENGINE: engine[i], PRODUCT: product, POSTED: unverified('no hosted AWS TEST run of this entry point by this tool; local engine results are not posted evidence') };
      cells.push({ product: prod.id, case: c, layers, status: weakest(Object.values(layers).map((l) => l.status)), engine: engine[i].status, evidence_layer: 'LOCAL_ENGINE_FIXTURE' });
    });
  }
  return cells;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const cells = await runEntryMatrix(); const bad = cells.filter((c) => c.engine === 'FAIL');
  console.log(`entry matrix: ${cells.length} cells, engine PASS ${cells.filter((c) => c.engine === 'PASS').length}, FAIL ${bad.length}`);
  for (const b of bad) console.log(`FAIL ${b.product}/${b.case}: ${b.layers.ENGINE.note}`);
  process.exit(bad.length ? 1 : 0);
}
