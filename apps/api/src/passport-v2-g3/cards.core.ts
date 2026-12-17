/**
 * P14 cards inside the existing Health Vault. A card is a read projection with issuer, subject, status, expiry and last refresh.
 * A package or session card shows units, never stored monetary value. Nothing here distributes a pass to Apple or Google Wallet (P2 spec only).
 */
export const CARD_KINDS = ["PASSPORT", "INSURANCE", "MEMBERSHIP", "APPOINTMENT", "RECEIPT", "DOCUMENT", "PACKAGE", "SESSION", "PLAN", "PAYMENT_REFERENCE"] as const;
export type CardKind = (typeof CARD_KINDS)[number];
export type CardStatus = "ACTIVE" | "PENDING" | "EXPIRED" | "REVOKED" | "FROZEN" | "EXHAUSTED";
export type Card = {
  id: string; kind: CardKind; issuer: string; subjectRef: string; subjectLabel: string; status: CardStatus; expiresAt: string | null; refreshedAt: string;
  title: string; details: Record<string, string | number | null>;
  /** Present only when the card is rendered for a shared device. */
  redacted?: boolean; stale?: boolean;
};
/** Never a balance. These keys are refused outright so a card cannot become stored value. */
const MONEY_KEYS = /^(balance|credit|stored|wallet|cash|amountavailable|remainingvalue)/i;
export function assertNoStoredValue(details: Record<string, unknown>): void {
  for (const k of Object.keys(details)) if (MONEY_KEYS.test(k)) throw new RangeError(`CARD_STORED_VALUE_FORBIDDEN:${k}`);
}
export const STALE_AFTER_MS: Record<CardKind, number> = { PASSPORT: 24 * 3600e3, INSURANCE: 24 * 3600e3, MEMBERSHIP: 6 * 3600e3, APPOINTMENT: 3600e3, RECEIPT: 7 * 24 * 3600e3, DOCUMENT: 24 * 3600e3, PACKAGE: 15 * 60e3, SESSION: 15 * 60e3, PLAN: 6 * 3600e3, PAYMENT_REFERENCE: 24 * 3600e3 };
/** Status shown to the person: an expired date wins over a stored ACTIVE. A stale copy is labelled and offers no action until refreshed. */
export function present(c: Card, now: Date, opts: { sharedDevice?: boolean } = {}): Card {
  assertNoStoredValue(c.details);
  const expired = c.expiresAt ? new Date(c.expiresAt).getTime() <= now.getTime() : false;
  const status: CardStatus = c.status === "ACTIVE" && expired ? "EXPIRED" : c.status;
  const stale = now.getTime() - new Date(c.refreshedAt).getTime() > STALE_AFTER_MS[c.kind];
  const out: Card = { ...c, status, stale };
  return opts.sharedDevice ? redactForSharedDevice(out) : out;
}
const KEEP_SHARED = new Set(["unitsAvailable", "unitsTotal", "validUntil", "date", "branch"]);
/** On a shared device only the title, status and expiry survive. Names are initials, numbers are dropped. */
export function redactForSharedDevice(c: Card): Card {
  const details: Record<string, string | number | null> = {};
  for (const [k, v] of Object.entries(c.details)) if (KEEP_SHARED.has(k)) details[k] = v;
  const initials = c.subjectLabel.split(/\s+/).filter(Boolean).map((w) => [...w][0]).join(".");
  return { ...c, subjectLabel: initials, details, redacted: true };
}
/** An action (use, show QR, pay) is offered only on a fresh, active card. */
export const actionsAllowed = (c: Card): boolean => c.status === "ACTIVE" && !c.stale;

/** Wallet pass eligibility (P2, specification only, nothing is issued). */
export type WalletEligibility = { eligible: boolean; reason: string | null };
export function walletEligibility(c: Card): WalletEligibility {
  if (c.kind === "RECEIPT" || c.kind === "PAYMENT_REFERENCE" || c.kind === "DOCUMENT" || c.kind === "INSURANCE") return { eligible: false, reason: "SENSITIVE_KIND_NEVER_ON_LOCK_SCREEN" };
  if (c.status !== "ACTIVE") return { eligible: false, reason: "NOT_ACTIVE" };
  return { eligible: false, reason: "P2_DISTRIBUTION_NOT_ENABLED" };
}
