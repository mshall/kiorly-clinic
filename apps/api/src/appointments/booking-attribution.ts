import { AcquisitionOrigin, BookingSource } from "@prisma/client";

/** Kiorly / integration attribution payload (search id, campaign, landing page). */
export type BookingAttributionJson = {
  searchId?: string;
  campaign?: string;
  landingPage?: string;
  [key: string]: unknown;
};

const KIOREX_SOURCES = new Set<BookingSource>([
  BookingSource.KIOREX_MARKETPLACE,
  BookingSource.KIOREX_WHATSAPP,
]);

/**
 * Commission chargeability (CR-06): clinic-owned booking links are never chargeable.
 * GRW-P1-D2: an optional third parameter carries the Kiorly attribution origin. PROVIDER_LED is one more way to be non-chargeable; MARKETPLACE,
 * UNATTRIBUTED, null and undefined all keep today's rules, so evidence can only REMOVE a fee, never add one.
 */
export function isCommissionChargeableBooking(
  bookingSource: BookingSource,
  isNewPatientAtBooking: boolean | null | undefined,
  acquisitionOrigin?: AcquisitionOrigin | null,
): boolean {
  if (acquisitionOrigin === AcquisitionOrigin.PROVIDER_LED) return false;
  if (bookingSource === BookingSource.CLINIC_LINK) return false;
  if (!isNewPatientAtBooking) return false;
  return KIOREX_SOURCES.has(bookingSource) || bookingSource === BookingSource.INTEGRATION;
}

export function defaultBookingSourceForIntegration(input: {
  marketplaceConsentGranted?: boolean;
  kiorexChannel?: "marketplace" | "whatsapp";
}): BookingSource {
  if (input.marketplaceConsentGranted || input.kiorexChannel === "marketplace") {
    return BookingSource.KIOREX_MARKETPLACE;
  }
  if (input.kiorexChannel === "whatsapp") {
    return BookingSource.KIOREX_WHATSAPP;
  }
  return BookingSource.INTEGRATION;
}

/**
 * P0.15 / §03.15 — expand / compatible-read for booking source aliases.
 * Canonical persisted enum remains KIOREX_* until a separate cut-over retires aliases.
 * Accepts KIORLY_MARKETPLACE / KIORLY_WHATSAPP on read/filter/write input and maps to storage values.
 */
const BOOKING_SOURCE_ALIASES: Record<string, BookingSource> = {
  KIOREX_MARKETPLACE: BookingSource.KIOREX_MARKETPLACE,
  KIORLY_MARKETPLACE: BookingSource.KIOREX_MARKETPLACE,
  KIOREX_WHATSAPP: BookingSource.KIOREX_WHATSAPP,
  KIORLY_WHATSAPP: BookingSource.KIOREX_WHATSAPP,
  FRONT_DESK: BookingSource.FRONT_DESK,
  PHONE: BookingSource.PHONE,
  WALK_IN: BookingSource.WALK_IN,
  CLINIC_LINK: BookingSource.CLINIC_LINK,
  INTEGRATION: BookingSource.INTEGRATION,
  IMPORT: BookingSource.IMPORT,
};

export function parseBookingSourceInput(raw: string | null | undefined): BookingSource | null {
  if (raw == null) return null;
  const key = raw.trim().toUpperCase();
  if (!key) return null;
  return BOOKING_SOURCE_ALIASES[key] ?? null;
}

/** Prefer Kiorly-facing label for APIs/UI; storage enum unchanged. */
export function bookingSourcePublicLabel(source: BookingSource): string {
  switch (source) {
    case BookingSource.KIOREX_MARKETPLACE:
      return "KIORLY_MARKETPLACE";
    case BookingSource.KIOREX_WHATSAPP:
      return "KIORLY_WHATSAPP";
    default:
      return source;
  }
}