export function buildCustomerExportManifest(input: { tenantId: string; requestedByUserId: string; residencyCell: string }) {
  return {
    schema: "kiorly.clinic.customer-export-manifest.v1",
    tenantId: input.tenantId,
    requestedAt: new Date().toISOString(),
    requestedByUserId: input.requestedByUserId,
    authorization: { kind: "GROUP_ADMIN_EXPORT", legalHoldRespected: true, residencyCell: input.residencyCell },
    sections: ["patients_demographics", "encounters_finalized", "documents_metadata", "billing_receipts", "audit_access"],
    excludesPhiFromWebhookPayloads: true,
    partnerCertified: false as const,
    note: "Manifest only — use admin data explorer for artifacts",
  };
}
