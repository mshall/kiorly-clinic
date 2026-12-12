import { Injectable, Logger } from "@nestjs/common";
import { providers } from "@kiorly/engines";
import { ClinicProviderHost } from "./provider-host.service";

/**
 * Maps for home visits: geocode a visit address (governorate, district, optional street) through the shared maps port. OFF by default (PROVIDER_MAPS_ENABLED).
 * Advisory and additive: returns null when the flag is off, the family is not configured or the provider fails; it never throws and no existing route-planning code calls it
 * yet (the route-matrix adapter in home-visits/maps is untouched). Results carry their provenance: the fixture says SIMULATED and its coordinates are not real locations.
 * The address text goes only to the port; the audit row has no address (the engine records family, operation, outcome, never the input).
 */
export type Geocoded = { found: boolean; lat?: number; lng?: number; accuracy?: "ADDRESS" | "DISTRICT"; provenance: providers.Provenance } | null;

@Injectable()
export class HomeVisitGeocodeService {
  private readonly log = new Logger(HomeVisitGeocodeService.name);
  constructor(private readonly host: ClinicProviderHost) {}

  async geocode(tenantId: string, address: { governorate: string; district: string; street?: string }): Promise<Geocoded> {
    if (!this.host.enabled("maps")) return null;
    try {
      const r = await this.host.host.call(providers.maps.mapsFamily, { orgId: tenantId }, "geocode", (p) => p.geocode(address), { readOnly: true });
      return { ...r.value, provenance: r.provenance };
    } catch (e) {
      this.log.warn(`geocode skipped: ${(e as Error).message}`);
      return null;
    }
  }
}
