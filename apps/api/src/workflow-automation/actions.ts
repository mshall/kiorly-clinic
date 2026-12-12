import type { automationPolicy } from "@kiorex/engines";
type DomainAction = automationPolicy.DomainAction;

/** First executable Clinic action: an internal front-desk follow-up TASK (a short staff-written title). It contacts nobody, sends no message and holds no patient data. R2, approval required, retry-safe by key, undo = cancel the task. */
export const TASK_CREATE_ACTION: DomainAction = {
  id: "clinic.frontdesk.followup_create", domain: "CLINIC", product: "clinic", title: "Create an internal front-desk follow-up task",
  input: { title: { type: "string", required: true, max: 120 } },
  output: { taskId: { type: "id", required: true } },
  requiredPermission: "frontdesk.manage", risk: "R2", maxAuthority: "A3", requiresApproval: true, tenantScope: "ORG", idempotency: "KEY", sideEffect: "INTERNAL_WRITE", externalDependency: null,
  compensation: { actionId: "clinic.frontdesk.followup_cancel" },
};
export const TASK_CANCEL_ACTION: DomainAction = {
  id: "clinic.frontdesk.followup_cancel", domain: "CLINIC", product: "clinic", title: "Cancel a front-desk follow-up task (compensation)",
  input: { taskId: { type: "id", required: true } }, output: { ok: { type: "boolean", required: true } },
  requiredPermission: "frontdesk.manage", risk: "R1", maxAuthority: "A3", requiresApproval: false, tenantScope: "ORG", idempotency: "NATURAL", sideEffect: "INTERNAL_WRITE", externalDependency: null, compensation: null,
};
export const ACTIONS: DomainAction[] = [TASK_CREATE_ACTION, TASK_CANCEL_ACTION];

export const FOLLOWUP_WORKFLOW = {
  id: "clinic.frontdesk_followup", version: 1, domain: "CLINIC", product: "clinic", title: "Front-desk follow-up task after approval", trigger: { eventType: "frontdesk.followup_needed" }, riskTier: "R2" as const, level: "A3" as const,
  start: "ap", maxSteps: 10, maxDurationMs: 3 * 86_400_000, maxCausationDepth: 2, cooldownMs: 0, lifecycle: "ACTIVE" as const,
  steps: {
    ap: { id: "ap", kind: "wait_approval" as const, actionStepId: "task", ttlMs: 24 * 3_600_000, next: "task" },
    task: { id: "task", kind: "action" as const, actionId: "clinic.frontdesk.followup_create", params: { title: "$data.title" }, next: "end" },
    end: { id: "end", kind: "end" as const },
  },
};
