import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { doorAr, doorEn } from "./kiorly-door-strings";
import { marketingAr, marketingEn } from "./kiorly-marketing-strings";

/** Merged into the app translations at import (the shared locale files stay untouched). */
i18n.addResourceBundle("en", "translation", { kiorlyMarketing: marketingEn, kiorlyDoor: doorEn }, true, false);
i18n.addResourceBundle("ar", "translation", { kiorlyMarketing: marketingAr, kiorlyDoor: doorAr }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("kiorlyMarketing", { fr: () => import("./kiorly-marketing-strings.fr.json"), es: () => import("./kiorly-marketing-strings.es.json") });
registerLatinCatalogue("kiorlyDoor", { fr: () => import("./kiorly-door-strings.fr.json"), es: () => import("./kiorly-door-strings.es.json") });
