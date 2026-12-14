import assert from "node:assert/strict";
import { test } from "node:test";
import { OrgStructureNodeType } from "@prisma/client";
import { approvalExceedsThreshold, parseApprovalThresholdRules } from "./approval-thresholds.core";
import { ancestorScopeChain, resolveApprovalThresholds } from "./policy-resolution.core";
import { buildStructureTree, isValidOrgStructureParent } from "./org-structure.core";

test("parseApprovalThresholdRules rejects invalid numbers", () => {
  assert.equal(parseApprovalThresholdRules({ refundAmountMinor: -1 }), null);
  assert.deepEqual(parseApprovalThresholdRules({ discountPercentThreshold: 10 }), { discountPercentThreshold: 10 });
});

test("approvalExceedsThreshold compares kind-specific fields", () => {
  const rules = { discountPercentThreshold: 15, refundAmountMinor: 1000, purchaseOrderAmountMinor: 5000 };
  assert.equal(approvalExceedsThreshold("DISCOUNT", null, 16, rules), true);
  assert.equal(approvalExceedsThreshold("DISCOUNT", null, 15, rules), false);
  assert.equal(approvalExceedsThreshold("REFUND", 1001, null, rules), true);
  assert.equal(approvalExceedsThreshold("PURCHASE_ORDER", 5000, null, rules), false);
});

test("policy inheritance walks scope chain child-over-parent", () => {
  const nodes = new Map([
    ["b", { id: "b", parentId: "le" }],
    ["le", { id: "le", parentId: null }],
  ]);
  const chain = ancestorScopeChain("b", nodes);
  assert.deepEqual(chain, ["b", "le", null]);
  const at = new Date("2026-06-01T12:00:00Z");
  const versions = [
    { scopeNodeId: null, effectiveFrom: new Date("2026-01-01"), effectiveTo: null, rules: { refundAmountMinor: 2000 } },
    { scopeNodeId: "le", effectiveFrom: new Date("2026-01-01"), effectiveTo: null, rules: { refundAmountMinor: 1500 } },
    { scopeNodeId: "b", effectiveFrom: new Date("2026-01-01"), effectiveTo: null, rules: { discountPercentThreshold: 10 } },
  ];
  const merged = resolveApprovalThresholds(versions, chain, at);
  assert.deepEqual(merged, { refundAmountMinor: 1500, discountPercentThreshold: 10 });
});

test("org structure parent rules and tree build", () => {
  assert.equal(isValidOrgStructureParent(OrgStructureNodeType.HOLDING, null), true);
  assert.equal(isValidOrgStructureParent(OrgStructureNodeType.BRANCH, OrgStructureNodeType.LEGAL_ENTITY), true);
  assert.equal(isValidOrgStructureParent(OrgStructureNodeType.BRANCH, null), false);
  const tree = buildStructureTree([
    { id: "g", parentId: null, nodeType: OrgStructureNodeType.GROUP, nameEn: "G", nameAr: "", clinicId: null, sortOrder: 0, disabledAt: null },
    { id: "b", parentId: "g", nodeType: OrgStructureNodeType.BRANCH, nameEn: "B", nameAr: "", clinicId: "c1", sortOrder: 0, disabledAt: null },
  ]);
  assert.equal(tree.length, 1);
  assert.equal(tree[0]!.children.length, 1);
});