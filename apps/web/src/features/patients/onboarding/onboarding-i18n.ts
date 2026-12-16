import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { obAr, obEn } from "./onboarding-strings";
import { onbAr, onbEn } from "./onb-strings";

/** Merged under `ob` (phase 1A: passport, kiosk, offline, emergency) and `onb` (phase 1B: invites, analytics, relationships) at import (the shared locale files stay untouched, same pattern as `pid`). */
i18n.addResourceBundle("en", "translation", { ob: obEn }, true, false);
i18n.addResourceBundle("ar", "translation", { ob: obAr }, true, false);
i18n.addResourceBundle("en", "translation", { onb: onbEn }, true, false);
i18n.addResourceBundle("ar", "translation", { onb: onbAr }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("ob", { fr: () => import("./onboarding-strings.fr.json"), es: () => import("./onboarding-strings.es.json") });
registerLatinCatalogue("onb", { fr: () => import("./onb-strings.fr.json"), es: () => import("./onb-strings.es.json") });
