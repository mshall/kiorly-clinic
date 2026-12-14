/**
 * P1.28 — marketing opt-out must never erase ledger; stop queued marketing delivery.
 */

export type ContactChannel = "EMAIL" | "SMS" | "PUSH" | "WHATSAPP";

export type MarketingConsent = {
  patientId: string;
  marketingOptIn: boolean;
  channels: readonly ContactChannel[];
};

export type QueuedMessage = {
  id: string;
  patientId: string;
  channel: ContactChannel;
  kind: "MARKETING" | "OPERATIONAL";
  status: "QUEUED" | "CANCELLED" | "SENT";
};

export type LedgerEntry = { id: string; patientId: string; amountMinor: number };

export function applyMarketingOptOut(
  consent: MarketingConsent,
  queue: QueuedMessage[],
  ledger: LedgerEntry[],
): { consent: MarketingConsent; queue: QueuedMessage[]; ledger: LedgerEntry[] } {
  const nextConsent = { ...consent, marketingOptIn: false, channels: [] as ContactChannel[] };
  const nextQueue = queue.map((m) => {
    if (m.patientId !== consent.patientId) return m;
    if (m.kind === "MARKETING" && m.status === "QUEUED") return { ...m, status: "CANCELLED" as const };
    return m;
  });
  // Ledger untouched
  return { consent: nextConsent, queue: nextQueue, ledger: [...ledger] };
}
