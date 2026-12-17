#!/usr/bin/env node
// Country configuration packs (Part A, Wave E). Policy lives in JSON (_docs/kiorly-passport-scale/ps-08/packs/*.json), not in code.
// A pack can be VALIDATED (shape, completeness, decisions labelled) and EMULATED (a market context on AWS TEST with synthetic data).
// It can never be ACTIVATED here: activation needs every dimension decided VERIFIED_LOCAL by a named human with a source.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const PACK_DIR = resolve(here, '../../_docs/kiorly-passport-scale/ps-08/packs');
export const DIMENSIONS = ['language', 'currency', 'minorUnits', 'timeZones', 'holidays', 'weekend', 'localIdentifiers', 'guardianRules', 'insurance', 'providerLicensing', 'consentRetention', 'accessibility', 'invoiceTax', 'paymentAdapters', 'communicationChannels', 'domain', 'dataLocation', 'backups', 'supportHours'];
export const DECISION = ['PROPOSED', 'VERIFIED_LOCAL', 'NOT_APPLICABLE'];
const CODE_LITERALS = /(\bfunction\b|=>|require\(|\bimport\s|\beval\()/;

export function loadPacks(dir = PACK_DIR) {
  return readdirSync(dir).filter((f) => /^[a-z]{2}\.json$/.test(f)).sort().map((f) => ({ file: f, pack: JSON.parse(readFileSync(resolve(dir, f), 'utf8')) }));
}

export function validatePack(pack) {
  const errors = [];
  const e = (m) => errors.push(`${pack.country ?? '??'}: ${m}`);
  if (!/^[A-Z]{2}$/.test(pack.country ?? '')) e('country must be an ISO-3166 alpha-2 code');
  if (!pack.engineConfigRef?.configVersion) e('engineConfigRef (patient-identity COUNTRY_CONFIG) missing');
  if (!pack.hosting || !['PLAN_ONLY', 'PENDING', 'TEST_EMULATION_ONLY'].includes(pack.hosting.mode)) e('hosting.mode must be PLAN_ONLY, PENDING or TEST_EMULATION_ONLY: no foreign cloud deployment from this programme');
  if (pack.hosting?.testEmulation && pack.hosting.testEmulation.syntheticOnly !== true) e('testEmulation must be syntheticOnly');
  for (const d of DIMENSIONS) {
    const x = pack.policy?.[d];
    if (!x) { e(`dimension ${d} missing`); continue; }
    if (!('value' in x)) e(`${d}: value missing`);
    if (!DECISION.includes(x.decision?.status)) e(`${d}: decision.status must be one of ${DECISION.join(', ')}`);
    if (x.decision?.status === 'VERIFIED_LOCAL' && !(x.decision.verifiedBy && x.decision.source && x.decision.date)) e(`${d}: VERIFIED_LOCAL needs verifiedBy, source and date`);
    if (x.decision?.status === 'PROPOSED' && !x.decision.needs) e(`${d}: PROPOSED must say which human decision is needed`);
    if (CODE_LITERALS.test(JSON.stringify(x))) e(`${d}: policy must be data, not code`);
  }
  const extra = Object.keys(pack.policy ?? {}).filter((k) => !DIMENSIONS.includes(k));
  if (extra.length) e(`unknown policy dimensions: ${extra.join(', ')}`);
  return errors;
}

/** Activation is refused unless every dimension is VERIFIED_LOCAL or NOT_APPLICABLE and the hosting mode is not PLAN_ONLY/PENDING. */
export function activationDecision(pack) {
  const open = DIMENSIONS.filter((d) => !['VERIFIED_LOCAL', 'NOT_APPLICABLE'].includes(pack.policy?.[d]?.decision?.status));
  const reasons = open.map((d) => `${d} is ${pack.policy?.[d]?.decision?.status ?? 'missing'}`);
  if (['PLAN_ONLY', 'PENDING'].includes(pack.hosting?.mode)) reasons.push(`hosting is ${pack.hosting.mode}`);
  return { allowed: reasons.length === 0, reasons };
}

/** Emulated market context: pure formatting and calendar behaviour driven only by the pack. Used on synthetic data. */
export function marketContext(pack) {
  const tz = pack.policy.timeZones.value[0];
  const loc = pack.policy.language.value.default;
  const cur = pack.policy.currency.value;
  const minor = pack.policy.minorUnits.value;
  return {
    country: pack.country, locale: loc, currency: cur, minorUnits: minor, timeZone: tz, weekend: pack.policy.weekend.value,
    formatMoney: (amountMinor) => new Intl.NumberFormat(loc, { style: 'currency', currency: cur, minimumFractionDigits: minor, maximumFractionDigits: minor }).format(amountMinor / 10 ** minor),
    localTime: (iso) => new Intl.DateTimeFormat(loc, { timeZone: tz, dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }).format(new Date(iso)),
    localHour: (iso) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso))),
    isWeekend: (iso) => pack.policy.weekend.value.includes(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' }).format(new Date(iso))),
    isRtl: pack.policy.language.value.default.startsWith('ar'),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const { file, pack } of loadPacks()) {
    const errs = validatePack(pack); const act = activationDecision(pack);
    console.log(`${file}: ${errs.length ? 'INVALID' : 'valid'}; hosting ${pack.hosting.provider} ${pack.hosting.mode}; activation ${act.allowed ? 'ALLOWED' : 'REFUSED'} (${act.reasons.length} open)`);
    for (const x of errs) { console.error('  - ' + x); bad += 1; }
  }
  process.exit(bad ? 1 : 0);
}
