/**
 * V5.1 workflow definitions for enterprise discount / refund / PO approvals.
 * Registered when both clinic.workflow_automation and clinic.enterprise_org are ON.
 * Side effects run through EnterpriseOrgService.createApproval (idempotent by trigger key).
 */
export const ENTERPRISE_REFUND_APPROVAL_WORKFLOW = {
  id: "clinic.enterprise_refund_approval",
  version: 1,
  domain: "CLINIC",
  product: "clinic",
  title: "Refund above enterprise policy threshold",
  trigger: { eventType: "billing.refund_needs_approval" },
  riskTier: "R3" as const,
  level: "A4" as const,
  start: "ap",
  maxSteps: 6,
  maxDurationMs: 7 * 86_400_000,
  maxCausationDepth: 2,
  cooldownMs: 0,
  lifecycle: "ACTIVE" as const,
  steps: {
    ap: { id: "ap", kind: "wait_approval" as const, actionStepId: "record", ttlMs: 72 * 3_600_000, next: "record" },
    record: { id: "record", kind: "action" as const, actionId: "clinic.enterprise.approval_record", params: { kind: "REFUND" }, next: "end" },
    end: { id: "end", kind: "end" as const },
  },
};

export const ENTERPRISE_DISCOUNT_APPROVAL_WORKFLOW = {
  id: "clinic.enterprise_discount_approval",
  version: 1,
  domain: "CLINIC",
  product: "clinic",
  title: "Invoice discount above enterprise policy threshold",
  trigger: { eventType: "billing.discount_needs_approval" },
  riskTier: "R2" as const,
  level: "A3" as const,
  start: "ap",
  maxSteps: 6,
  maxDurationMs: 7 * 86_400_000,
  maxCausationDepth: 2,
  cooldownMs: 0,
  lifecycle: "ACTIVE" as const,
  steps: {
    ap: { id: "ap", kind: "wait_approval" as const, actionStepId: "record", ttlMs: 72 * 3_600_000, next: "record" },
    record: { id: "record", kind: "action" as const, actionId: "clinic.enterprise.approval_record", params: { kind: "DISCOUNT" }, next: "end" },
    end: { id: "end", kind: "end" as const },
  },
};

export const ENTERPRISE_PO_APPROVAL_WORKFLOW = {
  id: "clinic.enterprise_po_approval",
  version: 1,
  domain: "CLINIC",
  product: "clinic",
  title: "Purchase order above enterprise policy threshold",
  trigger: { eventType: "procurement.po_needs_approval" },
  riskTier: "R3" as const,
  level: "A4" as const,
  start: "ap",
  maxSteps: 6,
  maxDurationMs: 14 * 86_400_000,
  maxCausationDepth: 2,
  cooldownMs: 0,
  lifecycle: "ACTIVE" as const,
  steps: {
    ap: { id: "ap", kind: "wait_approval" as const, actionStepId: "record", ttlMs: 168 * 3_600_000, next: "record" },
    record: { id: "record", kind: "action" as const, actionId: "clinic.enterprise.approval_record", params: { kind: "PURCHASE_ORDER" }, next: "end" },
    end: { id: "end", kind: "end" as const },
  },
};

export const ENTERPRISE_APPROVAL_WORKFLOWS = [
  ENTERPRISE_REFUND_APPROVAL_WORKFLOW,
  ENTERPRISE_DISCOUNT_APPROVAL_WORKFLOW,
  ENTERPRISE_PO_APPROVAL_WORKFLOW,
] as const;