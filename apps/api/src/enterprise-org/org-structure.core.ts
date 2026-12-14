import { OrgStructureNodeType } from "@prisma/client";

const ALLOWED_PARENT: Record<OrgStructureNodeType, OrgStructureNodeType[] | "root"> = {
  HOLDING: "root",
  GROUP: [OrgStructureNodeType.HOLDING, OrgStructureNodeType.GROUP],
  LEGAL_ENTITY: [OrgStructureNodeType.HOLDING, OrgStructureNodeType.GROUP],
  BRANCH: [OrgStructureNodeType.LEGAL_ENTITY, OrgStructureNodeType.BRANCH],
  DEPARTMENT: [OrgStructureNodeType.BRANCH, OrgStructureNodeType.LEGAL_ENTITY, OrgStructureNodeType.DEPARTMENT],
};

export function isValidOrgStructureParent(nodeType: OrgStructureNodeType, parentType: OrgStructureNodeType | null): boolean {
  const rule = ALLOWED_PARENT[nodeType];
  if (rule === "root") return parentType === null;
  if (parentType === null) return false;
  return rule.includes(parentType);
}

export type StructureTreeNode = {
  id: string;
  nodeType: OrgStructureNodeType;
  nameEn: string;
  nameAr: string;
  clinicId: string | null;
  sortOrder: number;
  children: StructureTreeNode[];
};

export function buildStructureTree(
  rows: Array<{
    id: string;
    parentId: string | null;
    nodeType: OrgStructureNodeType;
    nameEn: string;
    nameAr: string;
    clinicId: string | null;
    sortOrder: number;
    disabledAt: Date | null;
  }>,
): StructureTreeNode[] {
  const active = rows.filter((r) => !r.disabledAt);
  const byParent = new Map<string | null, typeof active>();
  for (const r of active) {
    const list = byParent.get(r.parentId) ?? [];
    list.push(r);
    byParent.set(r.parentId, list);
  }
  function walk(parentId: string | null): StructureTreeNode[] {
    const kids = (byParent.get(parentId) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.nameEn.localeCompare(b.nameEn));
    return kids.map((r) => ({
      id: r.id,
      nodeType: r.nodeType,
      nameEn: r.nameEn,
      nameAr: r.nameAr,
      clinicId: r.clinicId,
      sortOrder: r.sortOrder,
      children: walk(r.id),
    }));
  }
  return walk(null);
}
