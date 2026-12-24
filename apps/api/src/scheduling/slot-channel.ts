export const SLOT_CHANNEL = {
  INTERNAL: "INTERNAL",
  MARKETPLACE: "MARKETPLACE",
  /** AH-C2.c G-02: a provider's own site (`/direct/v1`). Notice and horizon of the visit type apply; the Marketplace bookable flag and daily cap do not. */
  DIRECT: "DIRECT",
} as const;

export type SlotChannel = (typeof SLOT_CHANNEL)[keyof typeof SLOT_CHANNEL];

export const SLOTS_CHANGED_TOPIC = "SLOTS_CHANGED";