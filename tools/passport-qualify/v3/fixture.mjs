// Synthetic, immutable rehearsal fixture for V3 (One Patient App). Same people and expected records for every build under test.
// Everything is invented: no real person, phone, clinic or payment. Deterministic (no clock, no Math.random).
import { createHash } from 'node:crypto';

export const FIXTURE_VERSION = 'v3-fixture-1';
export const NOW = '2026-12-18T09:00:00Z';
export const PRODUCTS = Object.freeze(['clinic', 'dental', 'pharmacy', 'lab', 'radiology', 'nursing']);
export const LOCALES = Object.freeze(['ar', 'en', 'fr', 'es']);
const deepFreeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };
export const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
export const digest = (o) => createHash('sha256').update(canon(o)).digest('hex');

const person = (id, name, extra = {}) => ({ id, name, phoneKey: `syn-phone-${id}`, country: 'EG', governorate: 'Cairo', district: 'D1', ...extra });

export const FIXTURE = deepFreeze({
  version: FIXTURE_VERSION,
  salt: 'v3-synthetic-salt',
  people: {
    // P-EXIST: prior supported install, active session, saved records, pending work (T01)
    existing: person('P-EXIST', 'Synthetic Existing', { savedRecords: ['REC-1', 'REC-2'], drafts: [{ id: 'DRAFT-1', kind: 'booking-note' }], pendingUploads: ['UP-1'], inflightBooking: 'BK-INFLIGHT', session: 'S-OLD', cohort: ['egypt-test'] }),
    independent: person('P-INDEP', 'Synthetic Independent'),
    guardian: person('P-GUARD', 'Synthetic Guardian', { dependents: ['P-DEP'] }),
    dependent: person('P-DEP', 'Synthetic Dependent', { guardian: 'P-GUARD' }),
    other: person('P-OTHER', 'Synthetic Other'),
    staff: person('P-STAFF', 'Synthetic Staff', { staffOf: 'FAC-CLINIC' }),
    uae: person('P-UAE', 'Synthetic Uae', { country: 'AE', governorate: 'Dubai', district: 'U1' }),
    d2: person('P-D2', 'Synthetic District Two', { district: 'D2' }),
  },
  facilities: { 'FAC-CLINIC': { product: 'clinic' }, 'FAC-DENTAL': { product: 'dental' }, 'FAC-PHARM': { product: 'pharmacy' }, 'FAC-LAB': { product: 'lab' }, 'FAC-RAD': { product: 'radiology' }, 'FAC-NURSE': { product: 'nursing' } },
  // immutable expected records: must be byte-identical after every operation that is not an explicit change
  expectedRecords: {
    'P-EXIST': { appointments: [{ id: 'APT-1', status: 'confirmed', facility: 'FAC-CLINIC' }], results: [{ id: 'RES-1', released: true }], invoices: [{ id: 'INV-1', status: 'paid', amount: 250 }] },
  },
  slots: { 'SLOT-LAST': { facility: 'FAC-CLINIC', capacity: 1 }, 'SLOT-DISC': { facility: 'FAC-CLINIC', capacity: 1 } },
  // Egyptian TEST overlay (section 08): doctors+dental active, lab invite-only, imaging/pharmacy/nursing coming soon, district D2 unavailable; UAE and Saudi hidden
  overlay: [
    { country: 'EG', district: 'D1', vertical: 'doctor', visibility: 'ACTIVE', mode: 'SOFT_LAUNCH' },
    { country: 'EG', district: 'D1', vertical: 'dental', visibility: 'ACTIVE', mode: 'SOFT_LAUNCH' },
    { country: 'EG', district: 'D1', vertical: 'lab', visibility: 'INVITE_ONLY', mode: 'INVITE_ONLY' },
    { country: 'EG', district: 'D1', vertical: 'radiology', visibility: 'COMING_SOON', mode: 'DISABLED' },
    { country: 'EG', district: 'D1', vertical: 'pharmacy', visibility: 'COMING_SOON', mode: 'DISABLED' },
    { country: 'EG', district: 'D1', vertical: 'nursing', visibility: 'COMING_SOON', mode: 'DISABLED' },
    { country: 'EG', district: 'D2', vertical: '*', visibility: 'HIDDEN', mode: 'DISABLED' },
    { country: 'AE', vertical: '*', visibility: 'HIDDEN', mode: 'DISABLED' },
    { country: 'SA', vertical: '*', visibility: 'HIDDEN', mode: 'DISABLED' },
  ],
});
export const FIXTURE_DIGEST = digest(FIXTURE);
export const expectedDigest = (id) => digest(FIXTURE.expectedRecords[id]);
