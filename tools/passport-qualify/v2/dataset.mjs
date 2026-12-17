// Deterministic synthetic dataset: 10k/100 providers, 100k/1k, 1m/10k, 10m/100k. Random access, streaming, never written to disk by default.
// Every person, number and identifier is synthetic (national id prefix 29 + zero padded index, phone +2010 + index, never a real value).
import { createHash } from 'node:crypto';
import { unit, mix, seedOf } from './lib/prng.mjs';
import { TIERS } from './lib/preflight.mjs';

export const DATASET_VERSION = 'v2-ds-1';
export const PRODUCTS = Object.freeze(['clinic', 'pharmacy', 'lab', 'dental', 'radiology', 'nursing']);
export const RATES = Object.freeze({ plannedDuplicateNid: 0.01, sharedFamilyPhone: 0.08, guest: 0.15, secondLink: 0.2 });
const pad = (n, w) => String(n).padStart(w, '0');

export function seedFor(tier, seed = 'passport-v2') { return seedOf(`${DATASET_VERSION}|${seed}|${tier}`); }

/** Pure function of (tier, seed, i). */
export function record(tier, i, seed = 'passport-v2') {
  const T = TIERS[tier]; const s = seedFor(tier, seed);
  const org = mix(s, i, 1) % T.providers;
  const product = PRODUCTS[org % PRODUCTS.length];
  // a planned duplicate copies the previous record's own national id, so the previous record must not itself be a duplicate (keeps random access exact)
  const flag = (k) => k > 0 && unit(s, k, 2) < RATES.plannedDuplicateNid;
  const dupNid = flag(i) && !flag(i - 1);
  const nidIdx = dupNid ? i - 1 : i;
  const shared = unit(s, i, 3) < RATES.sharedFamilyPhone;
  const phoneIdx = shared ? Math.floor(i / 4) * 4 : i;
  const second = unit(s, i, 4) < RATES.secondLink ? (org + 1 + (mix(s, i, 5) % (T.providers - 1))) % T.providers : null;
  return {
    pid: i, org, product,
    localNo: `${product.slice(0, 3).toUpperCase()}-${pad(i, 8)}`,
    nid: `29${pad(nidIdx, 12)}`,
    phone: `+2010${pad(phoneIdx, 8)}`,
    guest: unit(s, i, 6) < RATES.guest,
    plannedDupNid: dupNid, sharedPhone: shared, secondOrg: second,
  };
}
export const line = (r) => `${r.pid}|${r.org}|${r.localNo}|${r.nid}|${r.phone}|${r.guest ? 1 : 0}|${r.secondOrg ?? ''}\n`;
export const orgKey = (org, localNo) => `${org}|${localNo}`;

/** Stream records [0,N) with an optional stride (sampling). Yields synthetic records only. */
export function* stream(tier, { stride = 1, limit = TIERS[tier].patients, seed = 'passport-v2' } = {}) {
  for (let i = 0; i < limit; i += stride) yield record(tier, i, seed);
}
/** Streaming digest of the serialized dataset; two runs on any machine must be identical. */
export function digest(tier, opts = {}, onRecord = null) {
  const h = createHash('sha256'); let n = 0; let planned = 0; let bytes = 0;
  for (const r of stream(tier, opts)) { const l = line(r); h.update(l); bytes += l.length; n += 1; if (r.plannedDupNid) planned += 1; if (onRecord) onRecord(r, n); }
  return { digest: h.digest('hex'), records: n, plannedDuplicateNids: planned, bytes };
}
/** Fixed provider list for a tier (id, product). */
export const providerOf = (tier, org) => ({ org, product: PRODUCTS[org % PRODUCTS.length] });
