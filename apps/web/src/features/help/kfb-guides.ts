import type { DemoRole } from "@/lib/roles";

/**
 * Clinic side of the KFB guide viewer. The viewer and its model live in `@kiorly/ui-components/guides` (shared-components rule);
 * only the role-to-persona map and the bundled guide data stay here. Source: `Docs/guides/clinic/guides/*.json`.
 */
export {
  GUIDE_LOCALES as KFB_LOCALES,
  guideBlockFor as blockFor,
  inlineSegments,
  isGuideUnreviewed as isUnreviewed,
  isRtlGuideLocale as isRtlLocale,
  safeDeepLink,
  searchGuides,
  toGuideLocale as toKfbLocale,
  type Guide as KfbGuide,
  type GuideLocale as KfbLocale,
} from "@kiorly/ui-components/guides";
import { guidesForPersonas, type Guide } from "@kiorly/ui-components/guides";

const ALL = null;
/** Which guide personas a signed-in role may see; null = every guide (admins). */
export const ROLE_PERSONAS: Record<DemoRole, string[] | null> = {
  platform_super_admin: ALL,
  group_admin: ALL,
  group_supervisor: ALL,
  clinic_admin: ALL,
  branch_manager: ["branchManager", "owner", "receptionist", "cashier", "callCenter"],
  physician: ["physician", "nurse", "homeCareCoordinator"],
  nurse: ["nurse", "homeCareCoordinator"],
  receptionist: ["receptionist", "callCenter", "cashier"],
  call_center: ["callCenter", "receptionist"],
  clinic_assistant: ["receptionist", "cashier"],
  finance_officer: ["cashier", "accountant", "auditor"],
  hr_officer: ["owner"],
  sales_rep: [],
};

export function guidesForRole(guides: Guide[], role: DemoRole | undefined): Guide[] {
  return guidesForPersonas(guides, role ? ROLE_PERSONAS[role] : ALL);
}
