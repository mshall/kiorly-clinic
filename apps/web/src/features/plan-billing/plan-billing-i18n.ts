import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { planBillingAr, planBillingEn } from "./plan-billing-strings";

/** Merged under `planBilling` at import (the shared locale files stay untouched, same pattern as credits and growth). */
i18n.addResourceBundle("en", "translation", { planBilling: planBillingEn }, true, false);
i18n.addResourceBundle("ar", "translation", { planBilling: planBillingAr }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("planBilling", { fr: () => import("./plan-billing-strings.fr.json"), es: () => import("./plan-billing-strings.es.json") });
