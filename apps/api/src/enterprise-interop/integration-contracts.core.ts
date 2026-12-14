export const INTEGRATION_CONTRACT_VERSION = "1.1.0";
/** OPS-02 catalogue kinds — partnerCertified stays false until legal packets land. */
export type IntegrationPartnerKind =
  | "ACCOUNTING"
  | "LIS"
  | "PACS"
  | "RIS"
  | "PHARMACY_POS"
  | "HIS"
  | "MARKETPLACE";
export type IntegrationWebhookContract = {
  kind: IntegrationPartnerKind;
  version: string;
  schemaId: string;
  partnerCertified: false;
  transport: "HTTPS_JSON" | "HL7_MLLP" | "DICOM" | "FHIR_R4";
  description: string;
};
export const INTEGRATION_WEBHOOK_CONTRACTS: readonly IntegrationWebhookContract[] = [
  { kind: "ACCOUNTING", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.accounting-ledger-event.v1", partnerCertified: false, transport: "HTTPS_JSON", description: "Ledger export events" },
  { kind: "LIS", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.lis-oru-observation.v1", partnerCertified: false, transport: "HL7_MLLP", description: "ORU observation profile" },
  { kind: "PACS", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.pacs-study-status.v1", partnerCertified: false, transport: "HTTPS_JSON", description: "Imaging study callbacks" },
  { kind: "RIS", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.ris-order-status.v1", partnerCertified: false, transport: "HTTPS_JSON", description: "Radiology order lifecycle (scaffold)" },
  { kind: "PHARMACY_POS", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.pharmacy-pos-sale.v1", partnerCertified: false, transport: "HTTPS_JSON", description: "POS sale / void events (scaffold)" },
  { kind: "HIS", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.his-adt.v1", partnerCertified: false, transport: "HL7_MLLP", description: "HIS ADT inbound scaffold" },
  { kind: "MARKETPLACE", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.marketplace-booking.v1", partnerCertified: false, transport: "HTTPS_JSON", description: "Marketplace booking HMAC contract (scaffold)" },
];
export function listIntegrationContracts(kind?: IntegrationPartnerKind) {
  return kind ? INTEGRATION_WEBHOOK_CONTRACTS.filter((c) => c.kind === kind) : [...INTEGRATION_WEBHOOK_CONTRACTS];
}
