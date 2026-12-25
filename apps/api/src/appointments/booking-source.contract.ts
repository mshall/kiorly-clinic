import { BookingSource } from "@prisma/client";

/** Bookings the patient made through Kiorly (marketplace, WhatsApp, clinic link) — patient sees clinic cancellations. */
const MARKETPLACE_PATIENT_SOURCES = new Set<BookingSource>([
  BookingSource.KIORLY_MARKETPLACE,
  BookingSource.KIORLY_WHATSAPP,
  BookingSource.CLINIC_LINK,
]);

/** Public surface of the appointments module (pure, no I/O): other modules import this, never `kiorly-clinic-cancel`. */
export function isMarketplacePatientBooking(source: BookingSource): boolean {
  return MARKETPLACE_PATIENT_SOURCES.has(source);
}
