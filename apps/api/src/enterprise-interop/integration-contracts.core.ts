export const INTEGRATION_CONTRACT_VERSION = "1.0.0";
export type IntegrationPartnerKind = "ACCOUNTING" | "LIS" | "PACS";
export type IntegrationWebhookContract = { kind: IntegrationPartnerKind; version: string; schemaId: string; partnerCertified: false; transport: "HTTPS_JSON" | "HL7_MLLP" | "DICOM"; description: string };
export const INTEGRATION_WEBHOOK_CONTRACTS: readonly IntegrationWebhookContract[] = [
  { kind: "ACCOUNTING", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.accounting-ledger-event.v1", partnerCertified: false, transport: "HTTPS_JSON", description: "Ledger export events" },
  { kind: "LIS", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.lis-oru-observation.v1", partnerCertified: false, transport: "HL7_MLLP", description: "ORU observation profile" },
  { kind: "PACS", version: INTEGRATION_CONTRACT_VERSION, schemaId: "kiorly.clinic.integration.pacs-study-status.v1", partnerCertified: false, transport: "HTTPS_JSON", description: "Imaging study callbacks" },
];
export function listIntegrationContracts(kind?: IntegrationPartnerKind) { return kind ? INTEGRATION_WEBHOOK_CONTRACTS.filter((c) => c.kind === kind) : INTEGRATION_WEBHOOK_CONTRACTS; }
