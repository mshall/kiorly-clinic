import { AcquisitionOrigin, BookingSource } from "@prisma/client";

/** Kiorly / integration attribution payload (search id, campaign, landing page). */
export type BookingAttributionJson = {
  searchId?: string;
  campaign?: string;
  landingPage?: string;
  [key: string]: unknown;
};

const KIORLY_SOURCES = new Set<BookingSource>([
  BookingSource.KIORLY_MARKETPLACE,
  BookingSource.KIORLY_WHATSAPP,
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
  return KIORLY_SOURCES.has(bookingSource) || bookingSource === BookingSource.INTEGRATION;
}

export function defaultBookingSourceForIntegration(input: {
  marketplaceConsentGranted?: boolean;
  kiorlyChannel?: "marketplace" | "whatsapp";
}): BookingSource {
  if (input.marketplaceConsentGranted || input.kiorlyChannel === "marketplace") {
    return BookingSource.KIORLY_MARKETPLACE;
  }
  if (input.kiorlyChannel === "whatsapp") {
    return BookingSource.KIORLY_WHATSAPP;
  }
  return BookingSource.INTEGRATION;
}

/**
 * Booking source filter/write input: case-insensitive parse of the BookingSource names (the stored labels are unchanged in the DB via @map).
 */
const BOOKING_SOURCE_ALIASES: Record<string, BookingSource> = {
  KIORLY_MARKETPLACE: BookingSource.KIORLY_MARKETPLACE,
  KIORLY_WHATSAPP: BookingSource.KIORLY_WHATSAPP,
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

/** Kiorly-facing label for APIs/UI (the enum member name). */
export function bookingSourcePublicLabel(source: BookingSource): string {
  return source;
}