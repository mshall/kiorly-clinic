import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { creditsAr, creditsEn } from "./credits-strings";

/** Merged under `credits` at import (the shared locale files stay untouched, same pattern as growth). */
i18n.addResourceBundle("en", "translation", { credits: creditsEn }, true, false);
i18n.addResourceBundle("ar", "translation", { credits: creditsAr }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("credits", { fr: () => import("./credits-strings.fr.json"), es: () => import("./credits-strings.es.json") });
