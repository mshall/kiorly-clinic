import type { ApprovalThresholdRules } from "./approval-thresholds.core";
import { parseApprovalThresholdRules } from "./approval-thresholds.core";

export type PolicyNodeScope = { id: string; parentId: string | null };

export type PublishedPolicyVersion = {
  scopeNodeId: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  rules: unknown;
};

function isEffective(v: PublishedPolicyVersion, at: Date): boolean {
  if (v.effectiveFrom > at) return false;
  if (v.effectiveTo && v.effectiveTo <= at) return false;
  return true;
}

export function ancestorScopeChain(nodeId: string | null, nodes: Map<string, PolicyNodeScope>): (string | null)[] {
  const chain: (string | null)[] = [nodeId];
  let cur = nodeId;
  const seen = new Set<string>();
  while (cur) {
    if (seen.has(cur)) break;
    seen.add(cur);
    const row = nodes.get(cur);
    if (!row?.parentId) break;
    chain.push(row.parentId);
    cur = row.parentId;
  }
  chain.push(null);
  return chain;
}

export function resolveApprovalThresholds(
  versions: PublishedPolicyVersion[],
  scopeChain: (string | null)[],
  at: Date,
): ApprovalThresholdRules {
  const merged: ApprovalThresholdRules = {};
  const ordered = [...scopeChain].reverse();
  for (const scope of ordered) {
    const candidates = versions
      .filter((v) => v.scopeNodeId === scope && isEffective(v, at))
      .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
    const hit = candidates[0];
    if (!hit) continue;
    const parsed = parseApprovalThresholdRules(hit.rules);
    if (!parsed) continue;
    Object.assign(merged, parsed);
  }
  return merged;
}
