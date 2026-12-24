import { randomBytes } from "node:crypto";
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { generateClientSecret, hashIntegrationSecret } from "../integrations/integration-token.contract";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { DIRECT_SITE_CLIENT_KEY_PREFIX, DIRECT_SITE_ERROR, DIRECT_SITE_SCOPE } from "./direct-site.constants";

export type DirectSiteAllowlist = { clinicIds?: string[]; tenantIds?: string[] };

const clean = (ids: string[] | undefined): string[] => [...new Set((ids ?? []).map((x) => x.trim()).filter(Boolean))];

/**
 * Provisioning of DIRECT_SITE integration clients. Separate from MARKETPLACE: a direct client has exactly ONE scope, its own secret, and an allowlist;
 * the secret is shown once at creation or rotation and only its hash is stored. There is deliberately no HTTP provisioning route in this change
 * (a credential-issuing endpoint is its own security surface): operators and tests call this service.
 */
@Injectable()
export class DirectSiteClientService {
  constructor(private readonly prisma: PrismaService) {}

  async create(name: string, allow: DirectSiteAllowlist): Promise<{ id: string; clientKey: string; secret: string }> {
    const clinicIds = clean(allow.clinicIds);
    const tenantIds = clean(allow.tenantIds);
    if (!name?.trim()) throw new BadRequestException("name is required");
    if (!clinicIds.length && !tenantIds.length) throw new BadRequestException("a direct-site client needs at least one allowed clinic or organisation");
    const clientKey = `${DIRECT_SITE_CLIENT_KEY_PREFIX}${randomBytes(12).toString("base64url")}`;
    const secret = generateClientSecret();
    const row = await this.prisma.platformIntegrationClient.create({
      data: { name: name.trim(), clientKey, secretHash: await hashIntegrationSecret(secret), scopes: [DIRECT_SITE_SCOPE], allowedClinicIds: clinicIds, allowedTenantIds: tenantIds },
    });
    return { id: row.id, clientKey, secret };
  }

  /** New secret, same key; the old secret stops working at once (the verified-secret cache is keyed on the stored hash). Refuses any client that is not a pure DIRECT_SITE client. */
  async rotateSecret(clientId: string): Promise<{ clientKey: string; secret: string }> {
    const row = await this.requireDirectClient(clientId);
    const secret = generateClientSecret();
    await this.prisma.platformIntegrationClient.update({ where: { id: row.id }, data: { secretHash: await hashIntegrationSecret(secret) } });
    return { clientKey: row.clientKey, secret };
  }

  async setAllowlist(clientId: string, allow: DirectSiteAllowlist): Promise<void> {
    const row = await this.requireDirectClient(clientId);
    await this.prisma.platformIntegrationClient.update({ where: { id: row.id }, data: { allowedClinicIds: clean(allow.clinicIds), allowedTenantIds: clean(allow.tenantIds) } });
  }

  async deactivate(clientId: string): Promise<void> {
    const row = await this.requireDirectClient(clientId);
    await this.prisma.platformIntegrationClient.update({ where: { id: row.id }, data: { deactivatedAt: new Date() } });
  }

  private async requireDirectClient(clientId: string) {
    const row = await this.prisma.platformIntegrationClient.findUnique({ where: { id: clientId } });
    if (!row || row.scopes.length !== 1 || row.scopes[0] !== DIRECT_SITE_SCOPE) throw new NotFoundException("Direct-site client not found");
    return row;
  }

  /**
   * Server-side tenant/clinic allowlist. Unknown clinic and not-allowed clinic answer the SAME 403 (no existence oracle). Returns the clinic's tenant.
   * Both lists empty (or the clinic in neither) = refused.
   */
  async assertClinicAllowed(principal: PlatformIntegrationPrincipal, clinicId: string | undefined): Promise<string> {
    const deny = () => new ForbiddenException({ code: DIRECT_SITE_ERROR.CLINIC_NOT_ALLOWED, message: "This site is not allowed to act on that clinic" });
    const id = clinicId?.trim();
    if (!id) throw new BadRequestException("clinicId is required");
    const clinics = principal.allowedClinicIds ?? [];
    const tenants = principal.allowedTenantIds ?? [];
    if (!clinics.length && !tenants.length) throw deny();
    const clinic = await this.prisma.clinic.findUnique({ where: { id }, select: { id: true, tenantId: true } });
    if (!clinic) throw deny();
    if (!clinics.includes(clinic.id) && !tenants.includes(clinic.tenantId)) throw deny();
    return clinic.tenantId;
  }
}
