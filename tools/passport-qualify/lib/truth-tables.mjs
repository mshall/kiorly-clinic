// Truth tables (Part A, delivery block). These are the SPECIFICATION the product must satisfy. They are tested for totality and
// invariants here, and cross-checked against real engine code where it exists (delegation scopes: patient-identity canActFor;
// booking source vs fee: marketplace calculateMarketplaceCommission, see kiorly-marketplace passport-source-fee spec).
// Evidence label for this file: MODEL (a specification model, not product enforcement).

// ---------- 1. viewer vs payer vs importer ----------
export const ACTORS = ['PATIENT_SELF', 'DELEGATE_VIEW', 'DELEGATE_PAY', 'IMPORTER', 'RECEPTION', 'TREATING_CLINICIAN', 'GRANTED_CLINICIAN', 'SECOND_CLINIC_STAFF', 'PLATFORM_OPERATOR'];
export const ACCESS_ACTIONS = ['VIEW_RELEASED_REPORT', 'VIEW_DEMOGRAPHICS', 'VIEW_INVOICE', 'PAY_INVOICE', 'IMPORT_LOCAL_RECORD', 'ACTIVATE_ACCOUNT', 'LINK_PERSON'];

// Cell: 'ALLOW' | 'DENY' | { when: [conditions] } . Conditions are evaluated by decideAccess().
const IF = (...when) => ({ when });
export const ACCESS_TABLE = {
  PATIENT_SELF:        { VIEW_RELEASED_REPORT: IF('released', 'authenticated'), VIEW_DEMOGRAPHICS: 'ALLOW', VIEW_INVOICE: 'ALLOW', PAY_INVOICE: 'ALLOW', IMPORT_LOCAL_RECORD: 'DENY', ACTIVATE_ACCOUNT: IF('own_consent'), LINK_PERSON: IF('own_consent', 'affirmative_confirmation') },
  DELEGATE_VIEW:       { VIEW_RELEASED_REPORT: IF('released', 'delegation:VIEW_RECORDS'), VIEW_DEMOGRAPHICS: IF('delegation:VIEW_RECORDS'), VIEW_INVOICE: 'DENY', PAY_INVOICE: 'DENY', IMPORT_LOCAL_RECORD: 'DENY', ACTIVATE_ACCOUNT: 'DENY', LINK_PERSON: 'DENY' },
  DELEGATE_PAY:        { VIEW_RELEASED_REPORT: 'DENY', VIEW_DEMOGRAPHICS: 'DENY', VIEW_INVOICE: IF('delegation:PAY'), PAY_INVOICE: IF('delegation:PAY'), IMPORT_LOCAL_RECORD: 'DENY', ACTIVATE_ACCOUNT: 'DENY', LINK_PERSON: 'DENY' },
  IMPORTER:            { VIEW_RELEASED_REPORT: 'DENY', VIEW_DEMOGRAPHICS: 'DENY', VIEW_INVOICE: 'DENY', PAY_INVOICE: 'DENY', IMPORT_LOCAL_RECORD: IF('same_tenant', 'import_permission'), ACTIVATE_ACCOUNT: 'DENY', LINK_PERSON: 'DENY' },
  RECEPTION:           { VIEW_RELEASED_REPORT: 'DENY', VIEW_DEMOGRAPHICS: IF('same_tenant', 'same_branch'), VIEW_INVOICE: IF('same_tenant', 'same_branch'), PAY_INVOICE: 'DENY', IMPORT_LOCAL_RECORD: 'DENY', ACTIVATE_ACCOUNT: 'DENY', LINK_PERSON: 'DENY' },
  TREATING_CLINICIAN:  { VIEW_RELEASED_REPORT: IF('same_tenant', 'treating_relationship'), VIEW_DEMOGRAPHICS: IF('same_tenant', 'treating_relationship'), VIEW_INVOICE: 'DENY', PAY_INVOICE: 'DENY', IMPORT_LOCAL_RECORD: 'DENY', ACTIVATE_ACCOUNT: 'DENY', LINK_PERSON: 'DENY' },
  GRANTED_CLINICIAN:   { VIEW_RELEASED_REPORT: IF('grant:REPORT', 'grant_active'), VIEW_DEMOGRAPHICS: IF('grant:DEMOGRAPHICS', 'grant_active'), VIEW_INVOICE: 'DENY', PAY_INVOICE: 'DENY', IMPORT_LOCAL_RECORD: 'DENY', ACTIVATE_ACCOUNT: 'DENY', LINK_PERSON: 'DENY' },
  SECOND_CLINIC_STAFF: { VIEW_RELEASED_REPORT: IF('grant:REPORT', 'grant_active', 'named_grantee'), VIEW_DEMOGRAPHICS: IF('grant:DEMOGRAPHICS', 'grant_active'), VIEW_INVOICE: 'DENY', PAY_INVOICE: 'DENY', IMPORT_LOCAL_RECORD: 'DENY', ACTIVATE_ACCOUNT: 'DENY', LINK_PERSON: 'DENY' },
  PLATFORM_OPERATOR:   { VIEW_RELEASED_REPORT: 'DENY', VIEW_DEMOGRAPHICS: 'DENY', VIEW_INVOICE: 'DENY', PAY_INVOICE: 'DENY', IMPORT_LOCAL_RECORD: 'DENY', ACTIVATE_ACCOUNT: 'DENY', LINK_PERSON: 'DENY' },
};

/**
 * ctx.facts is a set of true condition names. Anything not listed is false (deny by default).
 * A revoked or expired grant removes grant_active; revocation is evaluated by the caller via grantActive().
 */
export function decideAccess(actor, action, facts = []) {
  const row = ACCESS_TABLE[actor];
  if (!row || !(action in row)) return { allow: false, reason: 'UNKNOWN_CELL' };
  const cell = row[action];
  if (cell === 'ALLOW') return { allow: true, reason: 'TABLE_ALLOW' };
  if (cell === 'DENY') return { allow: false, reason: 'TABLE_DENY' };
  const have = new Set(facts);
  const missing = cell.when.filter((c) => !have.has(c));
  return missing.length === 0 ? { allow: true, reason: 'CONDITIONS_MET' } : { allow: false, reason: `MISSING:${missing.join(',')}` };
}

/** A grant is active only while started, not expired and not revoked. */
export function grantActive(g, now) {
  const t = new Date(now).getTime();
  if (g.revokedAt && new Date(g.revokedAt).getTime() <= t) return false;
  if (g.startsAt && new Date(g.startsAt).getTime() > t) return false;
  if (g.expiresAt && new Date(g.expiresAt).getTime() <= t) return false;
  return true;
}
/** Facts for a grantee derived from grants given to that person. Partial approval = only the approved scopes appear. */
export function grantFacts(grants, grantee, now) {
  const facts = [];
  const live = grants.filter((g) => g.grantee === grantee && grantActive(g, now));
  if (live.length) facts.push('grant_active', 'named_grantee');
  for (const g of live) for (const s of g.scopes) facts.push(`grant:${s}`);
  return facts;
}

// ---------- 2. launch state vs channel ----------
export const LAUNCH_STATES = ['DISCOVERY_OFF', 'MARKET_UNVERIFIED', 'MICRO_MARKET', 'DISTRICT_ENABLED', 'PAUSED', 'ROLLED_BACK'];
export const CHANNELS = ['DIRECT_CLINIC', 'PATIENT_APP_DIRECT', 'INVITE_LINK', 'DISCOVERY_NEW_BOOKING', 'EXISTING_BOOKING_SUPPORT', 'OFF_PLATFORM_FULFILMENT'];
const D = 'DENY', A = 'ALLOW';
// Direct care, existing-booking support and off-platform fulfilment never depend on Marketplace availability (Part A section 01, 30 Wave C).
export const LAUNCH_TABLE = {
  DISCOVERY_OFF:     { DIRECT_CLINIC: A, PATIENT_APP_DIRECT: A, INVITE_LINK: A, DISCOVERY_NEW_BOOKING: D, EXISTING_BOOKING_SUPPORT: A, OFF_PLATFORM_FULFILMENT: A },
  MARKET_UNVERIFIED: { DIRECT_CLINIC: A, PATIENT_APP_DIRECT: A, INVITE_LINK: A, DISCOVERY_NEW_BOOKING: D, EXISTING_BOOKING_SUPPORT: A, OFF_PLATFORM_FULFILMENT: A },
  MICRO_MARKET:      { DIRECT_CLINIC: A, PATIENT_APP_DIRECT: A, INVITE_LINK: A, DISCOVERY_NEW_BOOKING: { when: ['in_cohort_district', 'slot_truth_verified', 'patient_opted_in'] }, EXISTING_BOOKING_SUPPORT: A, OFF_PLATFORM_FULFILMENT: A },
  DISTRICT_ENABLED:  { DIRECT_CLINIC: A, PATIENT_APP_DIRECT: A, INVITE_LINK: A, DISCOVERY_NEW_BOOKING: { when: ['in_enabled_district', 'slot_truth_verified', 'patient_opted_in'] }, EXISTING_BOOKING_SUPPORT: A, OFF_PLATFORM_FULFILMENT: A },
  PAUSED:            { DIRECT_CLINIC: A, PATIENT_APP_DIRECT: A, INVITE_LINK: A, DISCOVERY_NEW_BOOKING: D, EXISTING_BOOKING_SUPPORT: A, OFF_PLATFORM_FULFILMENT: A },
  ROLLED_BACK:       { DIRECT_CLINIC: A, PATIENT_APP_DIRECT: A, INVITE_LINK: A, DISCOVERY_NEW_BOOKING: D, EXISTING_BOOKING_SUPPORT: A, OFF_PLATFORM_FULFILMENT: A },
};
export function decideChannel(state, channel, facts = []) {
  const cell = LAUNCH_TABLE[state]?.[channel];
  if (cell === undefined) return { allow: false, reason: 'UNKNOWN_CELL' };
  if (cell === A) return { allow: true, reason: 'TABLE_ALLOW' };
  if (cell === D) return { allow: false, reason: 'TABLE_DENY' };
  const have = new Set(facts);
  const missing = cell.when.filter((c) => !have.has(c));
  return missing.length ? { allow: false, reason: `MISSING:${missing.join(',')}` } : { allow: true, reason: 'CONDITIONS_MET' };
}

// ---------- 3. booking source vs fee (policy statement; real calculation is tested in kiorly-marketplace) ----------
// Mirrors apps/api/src/commissions/marketplace-commission.ts: KIORLY_DIRECT is always 0; MARKETPLACE commission only on
// COMPLETED_PAID for a patient not yet known to the facility; cancellations and no-shows 0; refunds reverse proportionally.
export const FEE_SOURCES = ['KIORLY_DIRECT', 'MARKETPLACE'];
export const FEE_EVENTS = ['COMPLETED_PAID', 'CANCELLED', 'NO_SHOW', 'REFUND_FULL'];
export function expectedFeeClass(source, knownToFacility, event) {
  if (event === 'CANCELLED' || event === 'NO_SHOW') return 'ZERO';
  if (event === 'REFUND_FULL') return 'REVERSE_PRIOR';
  if (source === 'KIORLY_DIRECT') return 'ZERO';
  return knownToFacility ? 'ZERO' : 'COMMISSION';
}
export function feeTableRows() {
  const rows = [];
  for (const s of FEE_SOURCES) for (const known of [false, true]) for (const e of FEE_EVENTS) rows.push({ source: s, knownToFacility: known, event: e, expected: expectedFeeClass(s, known, e) });
  return rows;
}
