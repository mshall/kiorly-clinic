/**
 * W104 (founder decision 5, 24 Dec 2026): the direct provider-site booking API. A provider website reads slots and holds/confirms bookings
 * with its OWN HMAC credential, never a Marketplace one. Everything here is additive: `/marketplace/v1` and `MarketplaceAuthGuard` are untouched.
 */
export const DIRECT_SITE_SCOPE = "DIRECT_SITE" as const;
export const DIRECT_SITE_FLAG_KEY = "clinic.direct_site_api_v1" as const;
/** Bookings through this API are always the clinic's own commission-free channel (BookingSource.CLINIC_LINK). */
export const DIRECT_SITE_CHANNEL = "CLINIC_LINK" as const;
export const DIRECT_SITE_CLIENT_KEY_PREFIX = "ic_dsite_";
/** Hold references are namespaced per client so two sites cannot collide on, or read, each other's hold (`SlotHold.externalRef` is globally unique). */
export const directHoldRef = (clientId: string, key: string): string => `ds:${clientId}:${key}`;
export const DIRECT_SITE_ERROR = {
  CLINIC_NOT_ALLOWED: "DIRECT_SITE_CLINIC_NOT_ALLOWED",
  IDEMPOTENCY_KEY_REQUIRED: "IDEMPOTENCY_KEY_REQUIRED",
  IDEMPOTENCY_KEY_REUSED: "IDEMPOTENCY_KEY_REUSED",
  SYSTEM_BUSY: "CLINIC_SYSTEM_BUSY",
  /** 503, retryable: the organisation switched the clinic off. Reads and cancellations stay open. Raised by `MarketplaceAccessService` (same literal). */
  CLINIC_PAUSED: "CLINIC_PAUSED",
} as const;
