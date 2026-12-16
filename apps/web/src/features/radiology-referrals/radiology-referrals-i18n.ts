import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { radiologyReferralsAr, radiologyReferralsEn } from "./radiology-referrals-strings";

let registered = false;
export function registerRadiologyReferralsI18n(): void {
  if (registered) return;
  registered = true;
  i18n.addResourceBundle("en", "translation", { radiologyReferrals: radiologyReferralsEn }, true, true);
  i18n.addResourceBundle("ar", "translation", { radiologyReferrals: radiologyReferralsAr }, true, true);
}
registerRadiologyReferralsI18n();

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("radiologyReferrals", { fr: () => import("./radiology-referrals-strings.fr.json"), es: () => import("./radiology-referrals-strings.es.json") });
