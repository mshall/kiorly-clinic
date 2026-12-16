import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { labOrdersAr, labOrdersEn } from "./lab-orders-strings";

let registered = false;
export function registerLabOrdersI18n(): void {
  if (registered) return;
  registered = true;
  i18n.addResourceBundle("en", "translation", { labOrders: labOrdersEn }, true, true);
  i18n.addResourceBundle("ar", "translation", { labOrders: labOrdersAr }, true, true);
}
registerLabOrdersI18n();

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("labOrders", { fr: () => import("./lab-orders-strings.fr.json"), es: () => import("./lab-orders-strings.es.json") });
