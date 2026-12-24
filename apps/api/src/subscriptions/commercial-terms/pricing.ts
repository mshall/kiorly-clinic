/**
 * D-Y commercial terms: price computation. Pure, exact, integer minor units. No tax is computed here (tax is a separate, unapproved topic) and no payment
 * is attempted: this module only says what a period costs under the configured terms.
 *
 * Rules (documented, tested):
 *  - Discount: applies to the LIST price of the billed interval (monthly list for a monthly period, annual list for an annual period; the annual list is
 *    12 x the monthly list unless the plan carries its own annual price). It is the whole period amount, seats included.
 *  - discountMinor = round-half-up(list x basisPoints / 10000), once per period. netMinor = list - discountMinor, so the parts always add to the list.
 *  - Free months are CALENDAR months in UTC from the start instant, with the day clamped to the last day of a shorter target month
 *    (31 Jan + 3 months = 30 Apr). They are not a day count (the existing engine's `standardDays` is a day count and stays as it is).
 *  - Proration of an immediate package change is on NET amounts: credit = round-half-up(currentNet x remaining / period), charge likewise for the new
 *    package; netDue = charge - credit (negative is a credit, never a refund). `remaining` is measured in milliseconds, clamped to the period.
 */
import { assertMinor, mulDivRoundHalfUp, toSafeNumber } from "./money";
import { discountBpsOf, type BillingIntervalName, type CommercialTerms } from "./terms-config";

export interface PriceQuote {
  interval: BillingIntervalName;
  listMinor: number;
  discountBps: number;
  discountMinor: number;
  netMinor: number;
  /** False when no discount was applied (terms disabled or 0 percent). */
  applied: boolean;
}

export const annualListFromMonthly = (monthlyListMinor: number): number => {
  assertMinor(monthlyListMinor, "monthly list amount");
  const v = monthlyListMinor * 12; assertMinor(v, "annual list amount"); return v;
};

export function quotePeriod(input: { terms: CommercialTerms; interval: BillingIntervalName; listMinor: number }): PriceQuote {
  assertMinor(input.listMinor, "list amount (minor units)");
  const bps = input.terms.enabled ? discountBpsOf(input.terms, input.interval) : 0;
  const discountMinor = toSafeNumber(mulDivRoundHalfUp(BigInt(input.listMinor), BigInt(bps), 10000n));
  return { interval: input.interval, listMinor: input.listMinor, discountBps: bps, discountMinor, netMinor: input.listMinor - discountMinor, applied: bps > 0 };
}

export function addMonthsClamped(start: Date, months: number): Date {
  if (!Number.isInteger(months) || months < 0) throw new Error("months must be a non-negative whole number");
  const y = start.getUTCFullYear(); const m = start.getUTCMonth() + months; const targetY = y + Math.floor(m / 12); const targetM = ((m % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetY, targetM + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetY, targetM, Math.min(start.getUTCDate(), lastDay), start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds()));
}

export const trialEndsAt = (start: Date, freeMonths: number): Date => addMonthsClamped(start, freeMonths);
export const addBillingInterval = (start: Date, interval: BillingIntervalName): Date => addMonthsClamped(start, interval === "ANNUAL" ? 12 : 1);

export interface Proration { creditMinor: number; chargeMinor: number; netDueMinor: number; remainingMs: number; periodMs: number }

export function prorateChange(input: { periodStart: Date; periodEnd: Date; at: Date; currentNetMinor: number; nextNetMinor: number }): Proration {
  assertMinor(input.currentNetMinor, "current net amount"); assertMinor(input.nextNetMinor, "next net amount");
  const periodMs = input.periodEnd.getTime() - input.periodStart.getTime();
  if (!(periodMs > 0)) throw new Error("the period must have a positive length");
  const remainingMs = Math.min(periodMs, Math.max(0, input.periodEnd.getTime() - input.at.getTime()));
  const creditMinor = toSafeNumber(mulDivRoundHalfUp(BigInt(input.currentNetMinor), BigInt(remainingMs), BigInt(periodMs)));
  const chargeMinor = toSafeNumber(mulDivRoundHalfUp(BigInt(input.nextNetMinor), BigInt(remainingMs), BigInt(periodMs)));
  return { creditMinor, chargeMinor, netDueMinor: chargeMinor - creditMinor, remainingMs, periodMs };
}
