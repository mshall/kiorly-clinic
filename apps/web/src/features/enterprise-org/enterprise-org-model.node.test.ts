import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activeVersion,
  classifyGate,
  enterpriseOrgPermissions,
  flattenTree,
  isValidParent,
  parentOptions,
  parseThresholdForm,
  type EnterpriseOrgStatus,
  type EnterprisePolicy,
  type OrgTreeNode,
} from "./enterprise-org-model";

const status = (over: Partial<EnterpriseOrgStatus>): EnterpriseOrgStatus => ({
  flag: "clinic.enterprise_org",
  entitled: true,
  enabled: true,
  mode: "clinic_simple",
  structureNodeCount: 0,
  ...over,
});

const node = (id: string, nodeType: OrgTreeNode["nodeType"], children: OrgTreeNode[] = []): OrgTreeNode => ({
  id,
  nodeType,
  nameEn: id,
  nameAr: "",
  clinicId: null,
  sortOrder: 0,
  children,
});

describe("enterprise org gate state", () => {
  it("402 / not entitled => upgrade; flag OFF => disabled; both on => ready", () => {
    assert.equal(classifyGate({ errorStatus: 402 }), "upgrade");
    assert.equal(classifyGate({ errorCode: "PLAN_UPGRADE_REQUIRED" }), "upgrade");
    assert.equal(classifyGate({ errorStatus: 403, errorCode: "FEATURE_DISABLED" }), "disabled");
    assert.equal(classifyGate({ status: status({ entitled: false, enabled: false }) }), "upgrade");
    assert.equal(classifyGate({ status: status({ enabled: false }) }), "disabled");
    assert.equal(classifyGate({ status: status({}) }), "ready");
  });
});

describe("enterprise org permissions", () => {
  it("mirrors API role rules", () => {
    assert.deepEqual(enterpriseOrgPermissions(["group_admin"], false), {
      canWriteStructure: true,
      canPublishPolicy: true,
      canResolveApprovals: true,
      canRequestApproval: true,
    });
    const fin = enterpriseOrgPermissions(["finance_officer"], false);
    assert.equal(fin.canWriteStructure, false);
    assert.equal(fin.canPublishPolicy, false);
    assert.equal(fin.canResolveApprovals, true);
    const sup = enterpriseOrgPermissions(["group_supervisor"], false);
    assert.equal(sup.canWriteStructure, true);
    assert.equal(sup.canPublishPolicy, false);
    assert.equal(enterpriseOrgPermissions(["receptionist"], true).canPublishPolicy, true);
  });
});

describe("enterprise org structure helpers", () => {
  const tree = [node("h", "HOLDING", [node("le", "LEGAL_ENTITY", [node("b1", "BRANCH", [node("d1", "DEPARTMENT")])])])];

  it("parent rules match the API", () => {
    assert.equal(isValidParent("HOLDING", null), true);
    assert.equal(isValidParent("BRANCH", null), false);
    assert.equal(isValidParent("BRANCH", "LEGAL_ENTITY"), true);
    assert.equal(isValidParent("DEPARTMENT", "HOLDING"), false);
  });

  it("flattenTree preserves depth and parent type", () => {
    const flat = flattenTree(tree);
    assert.deepEqual(flat.map((f) => [f.node.id, f.depth, f.parentType]), [
      ["h", 0, null],
      ["le", 1, "HOLDING"],
      ["b1", 2, "LEGAL_ENTITY"],
      ["d1", 3, "BRANCH"],
    ]);
  });

  it("parentOptions only lists valid parents for the child type", () => {
    assert.deepEqual(parentOptions(tree, "BRANCH").map((n) => n.id), ["le", "b1"]);
    assert.deepEqual(parentOptions(tree, "DEPARTMENT").map((n) => n.id), ["le", "b1", "d1"]);
    assert.deepEqual(parentOptions(tree, "HOLDING"), []);
  });
});

describe("threshold form", () => {
  it("omits blanks, rejects negatives, fractions of minor units and >100%", () => {
    assert.deepEqual(parseThresholdForm({ discountPercentThreshold: "15", refundAmountMinor: "", purchaseOrderAmountMinor: " 500000 " }), {
      ok: true,
      rules: { discountPercentThreshold: 15, purchaseOrderAmountMinor: 500000 },
    });
    assert.deepEqual(parseThresholdForm({ discountPercentThreshold: "", refundAmountMinor: "", purchaseOrderAmountMinor: "" }), { ok: false, error: "empty" });
    assert.deepEqual(parseThresholdForm({ discountPercentThreshold: "", refundAmountMinor: "-1", purchaseOrderAmountMinor: "" }), { ok: false, error: "invalid" });
    assert.deepEqual(parseThresholdForm({ discountPercentThreshold: "", refundAmountMinor: "10.5", purchaseOrderAmountMinor: "" }), { ok: false, error: "invalid" });
    assert.deepEqual(parseThresholdForm({ discountPercentThreshold: "101", refundAmountMinor: "", purchaseOrderAmountMinor: "" }), { ok: false, error: "percentRange" });
    assert.deepEqual(parseThresholdForm({ discountPercentThreshold: "abc", refundAmountMinor: "", purchaseOrderAmountMinor: "" }), { ok: false, error: "invalid" });
  });

  it("activeVersion picks the newest effective published version", () => {
    const p: EnterprisePolicy = {
      id: "p",
      kind: "APPROVAL_THRESHOLDS",
      scopeNodeId: null,
      scopeNode: null,
      versions: [
        { id: "v1", version: 1, status: "SUPERSEDED", effectiveFrom: "2026-01-01T00:00:00Z", effectiveTo: "2026-06-01T00:00:00Z", rules: {}, publishedAt: null },
        { id: "v2", version: 2, status: "PUBLISHED", effectiveFrom: "2026-06-01T00:00:00Z", effectiveTo: null, rules: {}, publishedAt: null },
        { id: "v3", version: 3, status: "PUBLISHED", effectiveFrom: "2099-01-01T00:00:00Z", effectiveTo: null, rules: {}, publishedAt: null },
      ],
    };
    assert.equal(activeVersion(p, new Date("2026-12-14T00:00:00Z"))?.id, "v2");
    assert.equal(activeVersion(p, new Date("2025-01-01T00:00:00Z")), null);
  });
});
