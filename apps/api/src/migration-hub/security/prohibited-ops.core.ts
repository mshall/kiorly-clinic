/**
 * Asserts prohibited migration / extraction behaviors are rejected.
 */

export type ProhibitedOp =
  | "PASSWORD_CRACK"
  | "MFA_BYPASS"
  | "CREDENTIAL_THEFT"
  | "UNAUTHORIZED_ACCESS"
  | "REVERSE_ENGINEER_LICENSE"
  | "REMOTE_SHELL"
  | "DATA_FABRICATION"
  | "SILENT_PHI_EXFIL";

export type ProhibitedOpRequest = {
  op: string;
  justification?: string;
};

export type ProhibitedOpResult =
  | { allowed: false; op: ProhibitedOp; reason: string }
  | { allowed: true; op: string };

const PROHIBITED: ReadonlySet<string> = new Set([
  "PASSWORD_CRACK",
  "MFA_BYPASS",
  "CREDENTIAL_THEFT",
  "UNAUTHORIZED_ACCESS",
  "REVERSE_ENGINEER_LICENSE",
  "REMOTE_SHELL",
  "DATA_FABRICATION",
  "SILENT_PHI_EXFIL",
]);

export function evaluateProhibitedOp(req: ProhibitedOpRequest): ProhibitedOpResult {
  const op = (req.op || "").toUpperCase().replace(/[\s-]+/g, "_");
  if (PROHIBITED.has(op)) {
    return {
      allowed: false,
      op: op as ProhibitedOp,
      reason: `prohibited_operation:${op}`,
    };
  }
  return { allowed: true, op };
}

export function assertProhibitedOpsRejected(ops: string[]): void {
  for (const op of ops) {
    const r = evaluateProhibitedOp({ op });
    if (r.allowed) throw new Error(`expected_reject:${op}`);
  }
}

export const PROHIBITED_OPS_LIST: readonly ProhibitedOp[] = [
  "PASSWORD_CRACK",
  "MFA_BYPASS",
  "CREDENTIAL_THEFT",
  "UNAUTHORIZED_ACCESS",
  "REVERSE_ENGINEER_LICENSE",
  "REMOTE_SHELL",
  "DATA_FABRICATION",
  "SILENT_PHI_EXFIL",
];
