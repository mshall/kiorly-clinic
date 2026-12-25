/**
 * G01 S15 gap 3 (W432): pure helpers for the cash movements drill-down behind the owner finance summary cash figures.
 * Money is integer minor units end to end (the database stores two decimals); no floating point arithmetic on amounts.
 */
export const CASH_MOVEMENT_DEFAULT_LIMIT = 50;
export const CASH_MOVEMENT_MAX_LIMIT = 200;
export const CASH_DIRECTIONS = ["IN", "OUT"] as const;
export type CashDirection = (typeof CASH_DIRECTIONS)[number];

export function clampLimit(raw: string | number | undefined): number {
  if (raw === undefined || raw === "") return CASH_MOVEMENT_DEFAULT_LIMIT;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return CASH_MOVEMENT_DEFAULT_LIMIT;
  return Math.min(n, CASH_MOVEMENT_MAX_LIMIT);
}

export interface CashCursor {
  at: Date;
  id: string;
}

export function encodeCursor(c: CashCursor): string {
  return Buffer.from(`${c.at.toISOString()}|${c.id}`, "utf8").toString("base64url");
}

/** Returns null for anything that is not a cursor this module issued (the caller answers 400, never guesses). */
export function decodeCursor(raw: string): CashCursor | null {
  try {
    const text = Buffer.from(raw, "base64url").toString("utf8");
    const bar = text.indexOf("|");
    if (bar < 1) return null;
    const at = new Date(text.slice(0, bar));
    const id = text.slice(bar + 1);
    if (Number.isNaN(at.getTime()) || !id || id.length > 64) return null;
    return { at, id };
  } catch {
    return null;
  }
}

/** A Decimal(14,2) as integer minor units without going through a float. */
export function decimalToMinor(value: { toFixed(digits: number): string } | null | undefined): number {
  if (value == null) return 0;
  const [whole, frac = ""] = value.toFixed(2).split(".");
  const negative = whole.startsWith("-");
  const minor = Math.abs(Number(whole)) * 100 + Number(frac.padEnd(2, "0").slice(0, 2));
  return negative ? -minor : minor;
}

export function minorToText(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export interface CashMovementItem {
  id: string;
  createdAt: string;
  clinicId: string;
  direction: string;
  method: string;
  amountMinor: number;
  amount: string;
  currency: string;
  sourceType: string;
  sourceId: string;
}

/** Whitelist mapping: the patient, the cashier and any other column never reach the response. */
export function toItem(r: { id: string; createdAt: Date; clinicId: string; direction: string; method: string; amount: { toFixed(d: number): string }; currency: string; sourceType: string; sourceId: string }): CashMovementItem {
  const amountMinor = decimalToMinor(r.amount);
  return { id: r.id, createdAt: r.createdAt.toISOString(), clinicId: r.clinicId, direction: r.direction, method: r.method, amountMinor, amount: minorToText(amountMinor), currency: r.currency, sourceType: r.sourceType, sourceId: r.sourceId };
}
