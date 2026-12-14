/** Pure helpers for the provider enterprise-organization UI (no React, no network) so they are unit-testable. */

export type OrgNodeType = "HOLDING" | "GROUP" | "LEGAL_ENTITY" | "BRANCH" | "DEPARTMENT";
export type ApprovalKind = "DISCOUNT" | "REFUND" | "PURCHASE_ORDER";
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";

export const ORG_NODE_TYPES: OrgNodeType[] = ["HOLDING", "GROUP", "LEGAL_ENTITY", "BRANCH", "DEPARTMENT"];
export const APPROVAL_KINDS: ApprovalKind[] = ["DISCOUNT", "REFUND", "PURCHASE_ORDER"];

export type EnterpriseOrgStatus = {
  flag: string;
  entitled: boolean;
  enabled: boolean;
  mode: "clinic_simple" | "enterprise_structure";
  structureNodeCount: number;
};

export type OrgTreeNode = {
  id: string;
  nodeType: OrgNodeType;
  nameEn: string;
  nameAr: string;
  clinicId: string | null;
  sortOrder: number;
  children: OrgTreeNode[];
};

export type LegacyClinic = { id: string; nameEn: string; parentClinicId: string | null };

export type OrgStructure = EnterpriseOrgStatus & { enterpriseTree: OrgTreeNode[]; legacyClinicTree: LegacyClinic[] };

export type PolicyVersion = {
  id: string;
  version: number;
  status: "DRAFT" | "PUBLISHED" | "SUPERSEDED" | string;
  effectiveFrom: string;
  effectiveTo: string | null;
  rules: Record<string, unknown>;
  publishedAt: string | null;
};

export type EnterprisePolicy = {
  id: string;
  kind: string;
  scopeNodeId: string | null;
  scopeNode: { id: string; nameEn: string; nodeType: OrgNodeType } | null;
  versions: PolicyVersion[];
};

export type ApprovalRequest = {
  id: string;
  kind: ApprovalKind;
  status: ApprovalStatus;
  subjectRef: string;
  amountMinor: number | null;
  currency: string | null;
  clinicId: string | null;
  requesterUserId: string;
  approverUserId: string | null;
  createdAt: string;
  resolvedAt: string | null;
  metadata?: { needsApproval?: boolean; discountPercent?: number | null } | null;
};

export type GateState = "ready" | "upgrade" | "disabled";

/** What the page should render. 402 PLAN_UPGRADE_REQUIRED => upgrade; flag OFF (status or 403 FEATURE_DISABLED) => disabled. */
export function classifyGate(input: { status?: EnterpriseOrgStatus | null; errorStatus?: number | null; errorCode?: string | null }): GateState {
  if (input.errorStatus === 402 || input.errorCode === "PLAN_UPGRADE_REQUIRED") return "upgrade";
  if (input.errorCode === "FEATURE_DISABLED") return "disabled";
  if (input.status) {
    if (!input.status.entitled) return "upgrade";
    if (!input.status.enabled) return "disabled";
    return "ready";
  }
  return "ready";
}

export type OrgPermissions = { canWriteStructure: boolean; canPublishPolicy: boolean; canResolveApprovals: boolean; canRequestApproval: boolean };

/** Mirrors the API role rules (the API remains the authority); UI only hides actions that would be refused. */
export function enterpriseOrgPermissions(roles: string[], isTenantOwner: boolean): OrgPermissions {
  const has = (...r: string[]) => roles.some((x) => r.includes(x));
  return {
    canWriteStructure: isTenantOwner || has("group_admin", "group_supervisor"),
    canPublishPolicy: isTenantOwner || has("group_admin"),
    canResolveApprovals: isTenantOwner || has("group_admin", "branch_manager", "finance_officer"),
    canRequestApproval: true,
  };
}

/** Valid parent types per child type (same table as the API `org-structure.core`). `null` parent = root. */
const ALLOWED_PARENT: Record<OrgNodeType, (OrgNodeType | null)[]> = {
  HOLDING: [null],
  GROUP: ["HOLDING", "GROUP"],
  LEGAL_ENTITY: ["HOLDING", "GROUP"],
  BRANCH: ["LEGAL_ENTITY", "BRANCH"],
  DEPARTMENT: ["BRANCH", "LEGAL_ENTITY", "DEPARTMENT"],
};

export function isValidParent(child: OrgNodeType, parent: OrgNodeType | null): boolean {
  return ALLOWED_PARENT[child].includes(parent);
}

export type FlatNode = { node: OrgTreeNode; depth: number; parentType: OrgNodeType | null };

export function flattenTree(tree: OrgTreeNode[]): FlatNode[] {
  const out: FlatNode[] = [];
  const walk = (nodes: OrgTreeNode[], depth: number, parentType: OrgNodeType | null) => {
    for (const node of nodes) {
      out.push({ node, depth, parentType });
      walk(node.children, depth + 1, node.nodeType);
    }
  };
  walk(tree, 0, null);
  return out;
}

/** Nodes that may be chosen as a parent for `child` (root-only types return an empty list: parent is none). */
export function parentOptions(tree: OrgTreeNode[], child: OrgNodeType): OrgTreeNode[] {
  return flattenTree(tree)
    .map((f) => f.node)
    .filter((n) => isValidParent(child, n.nodeType));
}

export type ThresholdForm = { discountPercentThreshold: string; refundAmountMinor: string; purchaseOrderAmountMinor: string };

export type ThresholdParse = { ok: true; rules: Record<string, number> } | { ok: false; error: "empty" | "invalid" | "percentRange" };

/** Mirrors `parseApprovalThresholdRules`: blank fields are omitted; negatives/non-numbers are invalid; a policy needs at least one rule. */
export function parseThresholdForm(f: ThresholdForm): ThresholdParse {
  const rules: Record<string, number> = {};
  for (const key of ["discountPercentThreshold", "refundAmountMinor", "purchaseOrderAmountMinor"] as const) {
    const raw = f[key].trim();
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return { ok: false, error: "invalid" };
    if (key !== "discountPercentThreshold" && !Number.isInteger(n)) return { ok: false, error: "invalid" };
    if (key === "discountPercentThreshold" && n > 100) return { ok: false, error: "percentRange" };
    rules[key] = n;
  }
  if (Object.keys(rules).length === 0) return { ok: false, error: "empty" };
  return { ok: true, rules };
}

export function activeVersion(policy: EnterprisePolicy, at: Date = new Date()): PolicyVersion | null {
  const live = policy.versions
    .filter((v) => v.status === "PUBLISHED" && new Date(v.effectiveFrom) <= at && (!v.effectiveTo || new Date(v.effectiveTo) > at))
    .sort((a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime());
  return live[0] ?? null;
}

export function newIdempotencyKey(): string {
  const rnd = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `ui-${rnd}`;
}
