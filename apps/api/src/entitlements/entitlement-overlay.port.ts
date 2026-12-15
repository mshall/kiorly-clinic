import type { EntitlementValue } from "./entitlement-value";

/** A plan overlay applied to the base plan map BEFORE tenant overrides (late-bound to avoid a module cycle with feature flags). */
export type EntitlementOverlayResult = {
  entitlements: Record<string, EntitlementValue>;
  /** Modules the previous plan had that the overlay switched off: reads keep working, writes need an upgrade. Data is never hidden. */
  readOnlyKeys?: string[];
  tag: string;
};

export interface EntitlementOverlay {
  apply(tenantId: string, base: Record<string, EntitlementValue>): Promise<EntitlementOverlayResult | null>;
}
