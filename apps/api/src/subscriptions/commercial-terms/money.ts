/**
 * D-Y commercial terms: exact money arithmetic in integer MINOR units (piastres for EGP). No floating point touches an amount.
 * Rounding rule (documented once, used everywhere in this folder): a derived amount is rounded HALF UP to a whole minor unit, once, on the derived side
 * only (a discount, a proration credit, a proration charge). The other side is computed by subtraction, so the parts always add up to the whole.
 */

export const MAX_MINOR = Number.MAX_SAFE_INTEGER;

/** True for a non-negative safe integer. */
export const isMinor = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

export function assertMinor(v: unknown, label = "amount"): asserts v is number {
  if (!isMinor(v)) throw new Error(`${label} must be a non-negative whole number of minor units`);
}

/** "699" or "699.5" or "699.50" to minor units. Strict: digits, an optional dot and at most `exponent` decimals; nothing else. */
export function parseDecimalToMinor(text: string, exponent = 2): number {
  const m = new RegExp(`^(\\d+)(?:\\.(\\d{1,${exponent}}))?$`).exec(text);
  if (!m) throw new Error(`"${text}" is not a decimal amount with at most ${exponent} decimals`);
  const whole = BigInt(m[1]!); const frac = (m[2] ?? "").padEnd(exponent, "0");
  const minor = whole * 10n ** BigInt(exponent) + BigInt(frac || "0");
  if (minor > BigInt(MAX_MINOR)) throw new Error("amount is too large");
  return Number(minor);
}

export function formatMinor(minor: number, exponent = 2): string {
  assertMinor(minor);
  const s = String(minor).padStart(exponent + 1, "0");
  return exponent === 0 ? s : `${s.slice(0, -exponent)}.${s.slice(-exponent)}`;
}

/** round-half-up of a x b / d for non-negative a, b and positive d, exact for any size. */
export function mulDivRoundHalfUp(a: bigint, b: bigint, d: bigint): bigint {
  if (a < 0n || b < 0n) throw new Error("mulDivRoundHalfUp needs non-negative operands");
  if (d <= 0n) throw new Error("mulDivRoundHalfUp needs a positive divisor");
  return (a * b * 2n + d) / (2n * d);
}

export function toSafeNumber(v: bigint): number {
  if (v > BigInt(MAX_MINOR) || v < BigInt(-MAX_MINOR)) throw new Error("amount is too large");
  return Number(v);
}
