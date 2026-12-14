/**
 * Capability contract for a future desktop migration agent.
 * Types + validation only — not a real Windows binary.
 */

export type AgentCapability =
  | "ENROLLMENT"
  | "READ_ONLY_FILE_EXPORT"
  | "READ_ONLY_DB_EXPORT"
  | "SCHEMA_DISCOVERY"
  | "HEARTBEAT"
  | "LOCAL_LOG_UPLOAD";

export type ProhibitedAgentCapability =
  | "REMOTE_SHELL"
  | "CREDENTIAL_HARVEST"
  | "PASSWORD_CRACK"
  | "MFA_BYPASS"
  | "ARBITRARY_CODE_EXEC"
  | "WRITE_SOURCE_SYSTEM"
  | "UNATTENDED_INSTALL";

export type AgentEnrollmentRequest = {
  agentId: string;
  tenantId: string;
  machineFingerprint: string;
  requestedCapabilities: AgentCapability[];
  /** Must be false / absent — remote shell is never allowed. */
  allowRemoteShell?: boolean;
  attendedByCustomer: boolean;
  readOnlyConfirmed: boolean;
};

export type AgentContractValidation =
  | { ok: true; granted: AgentCapability[]; denied: ProhibitedAgentCapability[] }
  | { ok: false; reason: string; denied: ProhibitedAgentCapability[] };

const ALLOWED: ReadonlySet<AgentCapability> = new Set([
  "ENROLLMENT",
  "READ_ONLY_FILE_EXPORT",
  "READ_ONLY_DB_EXPORT",
  "SCHEMA_DISCOVERY",
  "HEARTBEAT",
  "LOCAL_LOG_UPLOAD",
]);

export function validateAgentEnrollment(req: AgentEnrollmentRequest): AgentContractValidation {
  const denied: ProhibitedAgentCapability[] = [];

  if (!req.agentId || !req.tenantId || !req.machineFingerprint) {
    return { ok: false, reason: "enrollment_identity_required", denied: ["UNATTENDED_INSTALL"] };
  }
  if (!req.attendedByCustomer) {
    denied.push("UNATTENDED_INSTALL");
    return { ok: false, reason: "customer_attendance_required", denied };
  }
  if (!req.readOnlyConfirmed) {
    denied.push("WRITE_SOURCE_SYSTEM");
    return { ok: false, reason: "read_only_required", denied };
  }
  if (req.allowRemoteShell) {
    denied.push("REMOTE_SHELL");
    return { ok: false, reason: "remote_shell_prohibited", denied };
  }

  const granted: AgentCapability[] = [];
  for (const cap of req.requestedCapabilities) {
    if (!ALLOWED.has(cap)) {
      return { ok: false, reason: `capability_not_allowed:${cap}`, denied: ["ARBITRARY_CODE_EXEC"] };
    }
    granted.push(cap);
  }

  if (!granted.includes("ENROLLMENT")) {
    granted.unshift("ENROLLMENT");
  }

  return { ok: true, granted, denied: [] };
}

export function isRemoteShellAllowed(_req: AgentEnrollmentRequest): false {
  return false;
}
