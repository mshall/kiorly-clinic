/**
 * Receipt-line discount from net receipt charge (`amountPaid`), minor units. Receipt-style invoice lines carry `unitPrice = null` and
 * `amountPaid` as the net charge after discount (`lineChargeMinor` in invoice-lifecycle uses that same net). Gross before discount is
 * `net / (1 - pct/100)`, rounded once to minor units, so discount = gross - net. Returns null when the discount cannot be derived safely.
 */
export function receiptDiscountMinor(netAmount: number, discountPercent: number): number | null {
  if (!Number.isFinite(netAmount) || !Number.isFinite(discountPercent)) return null;
  if (discountPercent === 0) return netAmount >= 0 ? 0 : null;
  if (discountPercent <= 0 || discountPercent >= 100 || netAmount <= 0) return null;
  const netMinor = Math.round(netAmount * 100);
  const grossMinor = Math.round((netMinor * 100) / (100 - discountPercent));
  return grossMinor - netMinor;
}
