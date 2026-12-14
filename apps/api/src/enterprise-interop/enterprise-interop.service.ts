import { Injectable } from "@nestjs/common";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { ENTERPRISE_INTEROP_FLAG } from "./enterprise-interop.constants";
import { INTEROP_MATURITY } from "./interop-maturity";
import { listIntegrationContracts, type IntegrationPartnerKind } from "./integration-contracts.core";
import { buildCustomerExportManifest } from "./customer-export-manifest.core";
import { buildAdtA04Message } from "./hl7-v2-synthetic.adapter";
import { toModalityWorklistItem } from "./dicom-mwl-synthetic.adapter";
import type { JwtUser } from "../auth/jwt-user";
import type { PatientRow } from "../fhir/fhir-r4.mapper";
@Injectable()
export class EnterpriseInteropService {
  constructor(private readonly flags: FeatureFlagsService) {}
  async status(user: JwtUser) { const tenantId = user.tenantId ?? ""; const enabled = tenantId ? await this.flags.isEnabled(tenantId, ENTERPRISE_INTEROP_FLAG) : false; return { flag: ENTERPRISE_INTEROP_FLAG, enabled, maturity: INTEROP_MATURITY }; }
  integrationContracts(kind?: IntegrationPartnerKind) { return { contracts: listIntegrationContracts(kind), partnerCertified: false as const }; }
  previewHl7Adt(patient: PatientRow) { return { maturity: INTEROP_MATURITY.HL7_V2, message: buildAdtA04Message(patient), partnerCertified: false as const }; }
  previewDicomMwl(body: Parameters<typeof toModalityWorklistItem>[0]) { return { maturity: INTEROP_MATURITY.DICOM_MWL, worklistItem: toModalityWorklistItem(body), partnerCertified: false as const }; }
  customerExportManifestPreview(user: JwtUser, residencyCell: string) { if (!user.tenantId) throw new Error("tenant required"); return buildCustomerExportManifest({ tenantId: user.tenantId, requestedByUserId: user.userId, residencyCell }); }
}
