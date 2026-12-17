#!/usr/bin/env node
/**
 * Personas for the clinic guides. Business labels are authored; every permission fact comes from the API source:
 * default sidebar tabs per UserRole (nav-tab-keys.ts), tab access levels (view/edit/full), mutate role sets, money visibility defaults.
 * Output: Docs/guides/clinic/personas.json
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const imp = (p) => import(pathToFileURL(path.join(root, "apps/api/src", p)).href);
const keys = await imp("user-nav-tabs/nav-tab-keys.ts");
const mod = await imp("user-nav-tabs/nav-tab-module-roles.ts");
const roleTabs = (r) => keys.defaultNavTabsForRole(r);
const setOf = (s) => [...s].sort();
const personas = [
  { id: "owner", business: { en: "Owner / group admin", ar: "المالك / مدير المجموعة", fr: "Propriétaire / administrateur du groupe", es: "Propietario / administrador del grupo" }, roles: ["GROUP_ADMIN"], note: "isTenantOwner flag; owner does NOT automatically hold every clinical permission: clinical sign-off needs a verified clinician role." },
  { id: "branchManager", business: { en: "Branch or group manager", ar: "مدير الفرع أو المجموعة", fr: "Responsable de site ou de groupe", es: "Responsable de sede o de grupo" }, roles: ["BRANCH_MANAGER", "GROUP_SUPERVISOR", "CLINIC_ADMIN"] },
  { id: "receptionist", business: { en: "Receptionist (front desk)", ar: "موظف الاستقبال", fr: "Réceptionniste", es: "Recepcionista" }, roles: ["RECEPTIONIST", "CLINIC_ASSISTANT"] },
  { id: "callCenter", business: { en: "Call center agent", ar: "موظف مركز الاتصال", fr: "Agent du centre d'appels", es: "Agente del centro de llamadas" }, roles: ["CALL_CENTER"] },
  { id: "physician", business: { en: "Physician", ar: "الطبيب", fr: "Médecin", es: "Médico" }, roles: ["PHYSICIAN"], note: "Also the sign-in role of a solo Nurse-edition nurse (nurse profession); scope of practice is enforced by the server." },
  { id: "nurse", business: { en: "Nurse (clinic or home care)", ar: "الممرضة / الممرض", fr: "Infirmier(ère)", es: "Enfermero/a" }, roles: ["NURSE", "PHYSICIAN"], note: "Facility nurse = UserRole NURSE. Nurse-edition field nurses sign in as PHYSICIAN with nurse profession." },
  { id: "homeCareCoordinator", business: { en: "Home-care coordinator (dispatcher)", ar: "منسّق الرعاية المنزلية", fr: "Coordinateur(trice) des soins à domicile", es: "Coordinador/a de atención domiciliaria" }, roles: ["RECEPTIONIST", "CLINIC_ADMIN"], edition: "NURSE", note: "Nurse agency: dispatcher signs in as RECEPTIONIST; agency owner is CLINIC_ADMIN. Needs plan entitlement nurse_agency." },
  { id: "cashier", business: { en: "Cashier (front-desk payments)", ar: "أمين الصندوق (مدفوعات الاستقبال)", fr: "Caissier(ère)", es: "Cajero/a" }, roles: ["RECEPTIONIST", "CLINIC_ASSISTANT", "BRANCH_MANAGER"], note: "No separate cashier role exists: front-desk roles see visit fees by default (encounterFinancialsVisibleByRole); the cash drawer sits under the Appointments tab." },
  { id: "accountant", business: { en: "Accountant / billing", ar: "المحاسب / الفوترة", fr: "Comptable / facturation", es: "Contable / facturación" }, roles: ["FINANCE_OFFICER"] },
  { id: "auditor", business: { en: "Auditor (read-only oversight)", ar: "المراجع (إشراف للقراءة فقط)", fr: "Auditeur (supervision en lecture seule)", es: "Auditor (supervisión de solo lectura)" }, roles: ["GROUP_SUPERVISOR"], note: "There is no dedicated Auditor role. Closest real configuration: GROUP_SUPERVISOR (org-wide oversight) or any user whose tabs are set to View Access. The audit log is under Admin." },
  { id: "restricted", business: { en: "Restricted or custom staff", ar: "موظف بصلاحيات مخصصة", fr: "Personnel à droits restreints ou personnalisés", es: "Personal con permisos restringidos o personalizados" }, roles: ["ANY"], note: "Per-user tab grants and access levels (View / Edit / Full) and money-visibility overrides narrow or extend the role defaults." },
];
const out = {
  schema: "kfb-clinic-personas/1",
  accessLevels: { view: "read only", edit: "view and edit, no delete", full: "view, edit and delete" },
  roleDefaultTabs: Object.fromEntries(["GROUP_ADMIN", "GROUP_SUPERVISOR", "BRANCH_MANAGER", "CLINIC_ADMIN", "CLINIC_ASSISTANT", "RECEPTIONIST", "CALL_CENTER", "PHYSICIAN", "NURSE", "FINANCE_OFFICER", "HR_OFFICER"].map((r) => [r, roleTabs(r)])),
  mutateRoleSets: { patients: setOf(mod.PATIENT_MUTATE_ROLES), appointments: setOf(mod.APPOINTMENTS_MUTATE_ROLES), encounters: setOf(mod.ENCOUNTERS_MUTATE_ROLES), revenue: setOf(mod.REVENUE_MUTATE_ROLES), selfRegistration: setOf(mod.PATIENT_SELF_REGISTRATION_ROLES), support: setOf(mod.SUPPORT_MUTATE_ROLES) },
  personas,
};
writeFileSync(path.join(root, "Docs/guides/clinic/personas.json"), JSON.stringify(out, null, 1));
console.log("personas", personas.length);
