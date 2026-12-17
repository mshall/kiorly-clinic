/** Portal entitlement matrix (P08-R006), PREPARED ONLY: nothing here charges, meters or changes a price. Core Passport, the basic portal, sharing and record access stay free for the patient. */
export const PORTAL_FEATURES = [
  "basic_page", "services_prices", "hours_directions", "print_qr", "digital_card", "booking_button", "locations", "physicians",
  "whatsapp_social", "availability_preview", "embedded_widget", "advanced_branding", "remove_powered_by", "custom_domain", "engagement_campaigns", "integrations",
] as const;
export type PortalFeature = (typeof PORTAL_FEATURES)[number];
export type PortalTier = "FREE" | "CONFIGURABLE";

/** FREE: always on for any organisation with the portal flag. CONFIGURABLE: advanced branding, domain, engagement and integrations; the founder or the plan decides, default OFF, no live repricing. */
export const PORTAL_TIERS: Record<PortalFeature, PortalTier> = {
  basic_page: "FREE", services_prices: "FREE", hours_directions: "FREE", print_qr: "FREE", digital_card: "FREE", booking_button: "FREE", locations: "FREE", physicians: "FREE",
  whatsapp_social: "FREE", availability_preview: "FREE", embedded_widget: "CONFIGURABLE", advanced_branding: "CONFIGURABLE", remove_powered_by: "CONFIGURABLE", custom_domain: "CONFIGURABLE",
  engagement_campaigns: "CONFIGURABLE", integrations: "CONFIGURABLE",
};
/** Metered items are shown to the clinic before use; the portal itself meters nothing. */
export const METERED_COMMUNICATION = ["sms", "whatsapp_template", "email_bulk"] as const;

export const isEntitled = (feature: PortalFeature, granted: readonly PortalFeature[] = []): boolean => PORTAL_TIERS[feature] === "FREE" || granted.includes(feature);
export const entitlementMatrix = (granted: readonly PortalFeature[] = []) => PORTAL_FEATURES.map((f) => ({ feature: f, tier: PORTAL_TIERS[f], entitled: isEntitled(f, granted), meteredCommunication: false }));
