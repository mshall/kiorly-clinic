// Deterministic, random-access synthetic data: every value is a pure function of (seed, index, salt). No Math.random, no clock.
import { createHash } from 'node:crypto';
export function mulberry32(a) {
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 32-bit seed derived from text, stable across runs and machines. */
export function seedOf(text) { return createHash('sha256').update(String(text)).digest().readUInt32BE(0); }
/** Fast integer mix (splitmix-like) for per-index randomness without allocating a generator. */
export function mix(seed, i, salt = 0) {
  let x = (seed ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); x ^= x >>> 16;
  return x >>> 0;
}
export const unit = (seed, i, salt) => mix(seed, i, salt) / 4294967296;
export function percentile(sortedAsc, p) {
  if (sortedAsc.length === 0) return null;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1));
  return sortedAsc[idx];
}
