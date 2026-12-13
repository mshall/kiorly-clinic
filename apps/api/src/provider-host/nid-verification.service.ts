import { Injectable, Logger, Optional } from "@nestjs/common";
import { providers } from "@kiorly/engines";
import { AuditService } from "../audit/audit.service";
import { IdentityEventsService } from "../patient-identity/identity-events.service";
import { ClinicProviderHost } from "./provider-host.service";

/**
 * E10 Patient Identity: national-ID check at patient registration through the shared identity_nid port. ADVISORY and OFF by default (PROVIDER_NID_ENABLED).
 *  - It never blocks or changes a registration: the Clinic's own format check (guardNationalId) stays the only gate; a failing or unreachable provider is swallowed.
 *  - The number goes only to the port; the audit row stores the patient id, the result and the provenance, never the number.
 *  - A MATCH from the fixture is stamped SIMULATED and means nothing about the real person. Even a LIVE MATCH is "the partner confirmed", not legal identity proof.
 */
export type NidCheck = { result: providers.nid.NidResult; provenance: providers.Provenance } | null;

@Injectable()
export class NidVerificationService {
  private readonly log = new Logger(NidVerificationService.name);
  constructor(private readonly host: ClinicProviderHost, private readonly audit: AuditService, @Optional() private readonly events?: IdentityEventsService) {}

  async checkAtRegistration(tenantId: string, patientId: string, actorId: string | null, nationalId: string, extra: { fullNameAr?: string; dateOfBirth?: string } = {}): Promise<NidCheck> {
    if (!this.host.enabled("nid")) return null;
    try {
      const key = `nid-reg-${patientId}`;
      const r = await this.host.host.call(providers.nid.identityNidFamily, { orgId: tenantId, actor: actorId ?? undefined }, "verifyNid", (p) => p.verifyNid({ idempotencyKey: key, nationalId, ...extra }), { idempotencyKey: key });
      await this.audit.recordEvent({ tenantId, actorId, clinicId: null, action: "PATIENT_NID_CHECKED", resource: "Patient", resourceId: patientId, metadata: { result: r.value.result, provenance: r.provenance, adapter: r.adapterId } });
      // G-P1-02: PatientIdentityVerified only for a LIVE partner MATCH. A SIMULATED (fixture) or SANDBOX match proves nothing about the person and is never
      // announced as a verification. The level is the identity engine's L2 ("partner-confirmed"), not legal identity proof.
      if (r.value.result === "MATCH" && r.provenance === "LIVE") {
        await this.events?.emit("PatientIdentityVerified", { tenantId, actorId, resourceId: patientId }, { patientId, method: "NATIONAL_ID_PARTNER_CHECK", identityLevel: "L2" });
      }
      return { result: r.value.result, provenance: r.provenance };
    } catch (e) {
      this.log.warn(`NID check skipped for patient ${patientId}: ${(e as Error).message}`);
      return null;
    }
  }
}
