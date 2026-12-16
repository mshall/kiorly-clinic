import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { promotionsAr, promotionsEn } from "./promotions-strings";

/** Merged under `promotions` at import (the shared locale files stay untouched, same pattern as credits). */
i18n.addResourceBundle("en", "translation", { promotions: promotionsEn }, true, false);
i18n.addResourceBundle("ar", "translation", { promotions: promotionsAr }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("promotions", { fr: () => import("./promotions-strings.fr.json"), es: () => import("./promotions-strings.es.json") });
