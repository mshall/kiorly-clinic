/**
 * W2-CL-API: language-neutral classification of a ledger row. The web used to decide "operation down payment" by searching the free-text
 * description for English and Arabic phrases (`locale-display.ts`), which breaks when text is shown in another language. The code is derived
 * here, in one tested place, from the marker that the API itself writes at post time (`Operation down payment · ...`); older rows written
 * before that wording keep their historical Arabic markers. The description text is never rewritten (historical records do not change).
 */
export type RevenuePaymentKind = "OPERATION_DOWN_PAYMENT";

/** Prefix written by operations.service when it posts a down payment. */
export const OPERATION_DOWN_PAYMENT_PREFIX = "Operation down payment";

const HISTORICAL_MARKERS = ["down payment", "دفعة مقدمة", "مقدم العملية", "عربون"];

export function revenuePaymentKind(category: string, description: string | null | undefined): RevenuePaymentKind | null {
  const cat = category.trim().toUpperCase();
  if (cat !== "OPERATION" && cat !== "OPERATION_PAYMENT") return null;
  const d = (description ?? "").toLowerCase();
  if (d.startsWith(OPERATION_DOWN_PAYMENT_PREFIX.toLowerCase())) return "OPERATION_DOWN_PAYMENT";
  return HISTORICAL_MARKERS.some((m) => d.includes(m)) ? "OPERATION_DOWN_PAYMENT" : null;
}
