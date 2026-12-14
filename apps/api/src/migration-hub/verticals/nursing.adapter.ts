import type { VerticalAdapterStub } from "./vertical-adapter.types";

/** NURSING / home care vertical adapter — SCAFFOLD. */
export const nursingVerticalAdapter: VerticalAdapterStub = {
  vertical: "NURSING",
  status: "SCAFFOLD",
  requiredEntities: [
    "patients",
    "care_plans",
    "visit_schedules",
    "visit_history",
    "assignments",
    "observations",
    "contracts",
    "billing",
    "staff",
  ],
  sampleMappingHints: [
    { sourceAlias: "care_plan_id", targetField: "carePlanRef" },
    { sourceAlias: "visit_at", targetField: "scheduledAt" },
    { sourceAlias: "nurse_id", targetField: "assigneeStaffRef" },
    { sourceAlias: "obs_code", targetField: "observationCode" },
  ],
  importJobEntityHints: ["PATIENTS", "APPOINTMENTS", "STAFF"],
};
