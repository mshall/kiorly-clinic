import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { payAr, payEn } from "./pay-strings";

/** Merged under `pay` at import (the shared locale files stay untouched, same pattern as credits and growth). */
i18n.addResourceBundle("en", "translation", { pay: payEn }, true, false);
i18n.addResourceBundle("ar", "translation", { pay: payAr }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("pay", { fr: () => import("./pay-strings.fr.json"), es: () => import("./pay-strings.es.json") });
