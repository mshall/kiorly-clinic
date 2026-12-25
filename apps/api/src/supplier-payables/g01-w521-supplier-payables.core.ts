/**
 * G01 S15 FG-04 (W521): supplier payables, pure rules. No database, no clock.
 *
 * A supplier bill is a record of money the organisation owes a supplier. It is an internal management record: it creates no revenue, moves no cash and
 * is not a statutory ledger entry. Amounts are integer minor units (two decimals, the same storage as every other money column in this product);
 * a bill and its payments are always one currency and are never converted or added across currencies.
 */

export type SupplierBillStatus = "OPEN" | "PARTLY_PAID" | "PAID" | "VOID";

export type SupplierPayableErrorCode =
  | "AMOUNT_INVALID"
  | "SUPPLIER_INVALID"
  | "DATE_INVALID"
  | "DUE_BEFORE_BILL"
  | "OVERPAYMENT"
  | "BILL_ALREADY_PAID"
  | "BILL_VOID"
  | "BILL_HAS_PAYMENTS"
  | "PAYMENT_ALREADY_REVERSED";

export class SupplierPayableError extends Error {
  constructor(readonly code: SupplierPayableErrorCode, message: string) {
    super(message);
  }
}

/** Stricter than Decimal(14,2): at most 99,999,999,999.99, so a minor-unit integer is always exact. */
export const MAX_AMOUNT_MINOR = 99_999_999_999_99;
export const MAX_SUPPLIER_NAME_LENGTH = 200;

/** Strict decimal parsing: a number or a plain decimal string, positive, at most two decimals, no exponent, no separators. Never rounds. */
export function parseMoneyMinor(raw: unknown): number {
  const bad = () => new SupplierPayableError("AMOUNT_INVALID", "amount must be a positive number with at most two decimals");
  let text: string;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) throw bad();
    text = String(raw);
  } else if (typeof raw === "string") {
    text = raw.trim();
  } else {
    throw bad();
  }
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) throw bad();
  const minor = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > MAX_AMOUNT_MINOR) throw bad();
  return minor;
}

export function minorToText(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Whole-number minor units from a Prisma Decimal (or anything with `toFixed`). Reads the stored two decimals exactly. */
export function decimalMinor(value: { toFixed(digits: number): string } | null | undefined): number {
  if (value == null) return 0;
  const [whole, frac = ""] = value.toFixed(2).split(".");
  const negative = whole.startsWith("-");
  const minor = Math.abs(Number(whole)) * 100 + Number(frac.padEnd(2, "0").slice(0, 2));
  return negative ? -minor : minor;
}

/** The same supplier typed twice (case, spacing) is one key; used with the bill number to stop a bill being entered twice. */
export function supplierKeyOf(name: string): string {
  const key = name.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
  if (!key || key.length > MAX_SUPPLIER_NAME_LENGTH) throw new SupplierPayableError("SUPPLIER_INVALID", `supplierName must be 1 to ${MAX_SUPPLIER_NAME_LENGTH} characters`);
  return key;
}

/** A calendar day as UTC midnight. Accepts `YYYY-MM-DD` or a full ISO timestamp (the day written in it is kept, never shifted by a zone). */
export function parseDay(raw: string, field: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(typeof raw === "string" ? raw.trim() : "");
  if (!m) throw new SupplierPayableError("DATE_INVALID", `${field} must be an ISO date (YYYY-MM-DD)`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) {
    throw new SupplierPayableError("DATE_INVALID", `${field} is not a real calendar date`);
  }
  return d;
}

export function billStatusFor(totalMinor: number, paidMinor: number): Exclude<SupplierBillStatus, "VOID"> {
  if (paidMinor <= 0) return "OPEN";
  return paidMinor >= totalMinor ? "PAID" : "PARTLY_PAID";
}

export interface BillState {
  status: SupplierBillStatus;
  totalMinor: number;
  paidMinor: number;
}

/** What is still owed. A void bill owes nothing. */
export function openMinorOf(b: BillState): number {
  if (b.status === "VOID") return 0;
  return Math.max(b.totalMinor - b.paidMinor, 0);
}

export function planPayment(b: BillState, amountMinor: number): { paidMinor: number; status: Exclude<SupplierBillStatus, "VOID">; openMinor: number } {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new SupplierPayableError("AMOUNT_INVALID", "amount must be a positive whole number of minor units");
  if (b.status === "VOID") throw new SupplierPayableError("BILL_VOID", "a void bill cannot be paid");
  if (b.status === "PAID" || b.paidMinor >= b.totalMinor) throw new SupplierPayableError("BILL_ALREADY_PAID", "this bill is already paid in full");
  const paidMinor = b.paidMinor + amountMinor;
  if (paidMinor > b.totalMinor) throw new SupplierPayableError("OVERPAYMENT", "the payment is more than the open balance of the bill");
  return { paidMinor, status: billStatusFor(b.totalMinor, paidMinor), openMinor: b.totalMinor - paidMinor };
}

export function planVoid(b: { status: SupplierBillStatus; paidMinor: number }): void {
  if (b.status === "VOID") throw new SupplierPayableError("BILL_VOID", "this bill is already void");
  if (b.paidMinor > 0) throw new SupplierPayableError("BILL_HAS_PAYMENTS", "a bill with payments cannot be voided");
}

export const REVERSAL_REASON_CODES = ["ENTERED_IN_ERROR", "DUPLICATE_PAYMENT", "WRONG_BILL", "AMOUNT_ERROR"] as const;

/** Full reversal of one payment in integer minor units: negative effect = -paymentAmountMinor. Never mutates the payment row. */
export function planPaymentReversal(
  b: BillState,
  paymentAmountMinor: number,
  alreadyReversed: boolean,
): { paidMinor: number; status: Exclude<SupplierBillStatus, "VOID">; openMinor: number; reversalAmountMinor: number } {
  if (!Number.isSafeInteger(paymentAmountMinor) || paymentAmountMinor <= 0) throw new SupplierPayableError("AMOUNT_INVALID", "payment amount must be a positive whole number of minor units");
  if (b.status === "VOID") throw new SupplierPayableError("BILL_VOID", "a payment on a void bill cannot be reversed");
  if (alreadyReversed) throw new SupplierPayableError("PAYMENT_ALREADY_REVERSED", "this payment has already been reversed");
  const paidMinor = b.paidMinor - paymentAmountMinor;
  if (paidMinor < 0) throw new SupplierPayableError("AMOUNT_INVALID", "reversal would make the paid total negative");
  return { paidMinor, status: billStatusFor(b.totalMinor, paidMinor), openMinor: b.totalMinor - paidMinor, reversalAmountMinor: -paymentAmountMinor };
}

export type AgingBucket = "0-30" | "31-60" | "61-90" | "90+";
export const AGING_BUCKETS: readonly AgingBucket[] = ["0-30", "31-60", "61-90", "90+"];

/** The date a bill ages from: its due date when it has one, otherwise its bill date. The row says which. */
export function agingBasisOf(b: { billDate: Date; dueDate?: Date | null }): { date: Date; basis: "DUE_DATE" | "BILL_DATE" } {
  return b.dueDate ? { date: b.dueDate, basis: "DUE_DATE" } : { date: b.billDate, basis: "BILL_DATE" };
}

/** Whole days since the basis date at the as-of day (never negative); a basis date after the as-of day is not yet due. */
export function ageBucketOf(basis: Date, asOf: Date): { ageDays: number; bucket: AgingBucket; notYetDue: boolean } {
  const raw = Math.floor((asOf.getTime() - basis.getTime()) / 86_400_000);
  const ageDays = Math.max(raw, 0);
  const bucket: AgingBucket = ageDays <= 30 ? "0-30" : ageDays <= 60 ? "31-60" : ageDays <= 90 ? "61-90" : "90+";
  return { ageDays, bucket, notYetDue: raw < 0 };
}

const VIEW_ROLES = ["GROUP_ADMIN", "GROUP_SUPERVISOR", "FINANCE_OFFICER", "CLINIC_ADMIN", "BRANCH_MANAGER"] as const;
const MUTATE_ROLES = ["GROUP_ADMIN", "FINANCE_OFFICER", "CLINIC_ADMIN", "BRANCH_MANAGER"] as const;

type RoleLike = { role: string; additionalRoles?: readonly string[]; isTenantOwner?: boolean };
const holds = (u: RoleLike, roles: readonly string[]): boolean => roles.includes(u.role) || (u.additionalRoles ?? []).some((r) => roles.includes(r));

/** Same viewers as the owner finance summary (the liability figure is read there too). */
export const canViewSupplierBills = (u: RoleLike): boolean => u.isTenantOwner === true || holds(u, VIEW_ROLES);
/** Recording, paying and voiding: owners, group admins, finance, clinic admins and branch managers. Supervisors read only. */
export const canMutateSupplierBills = (u: RoleLike): boolean => u.isTenantOwner === true || holds(u, MUTATE_ROLES);

export const PAYMENT_METHODS = ["CASH", "CARD", "TRANSFER", "WALLET", "OTHER"] as const;
export const VOID_REASON_CODES = ["ENTERED_IN_ERROR", "DUPLICATE_BILL", "CANCELLED_BY_SUPPLIER", "OTHER"] as const;
