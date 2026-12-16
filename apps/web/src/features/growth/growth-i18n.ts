import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { growthAr, growthEn } from "./growth-strings";

/** Merged into the app translations at import (the shared locale files stay untouched, same pattern as the Kiorly tab). */
i18n.addResourceBundle("en", "translation", { growth: growthEn }, true, false);
i18n.addResourceBundle("ar", "translation", { growth: growthAr }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("growth", { fr: () => import("./growth-strings.fr.json"), es: () => import("./growth-strings.es.json") });
