import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { ar, en } from "./kiorly-connect-strings";

/** Merged into the app translations at import (the shared locale files stay untouched). */
i18n.addResourceBundle("en", "translation", { kiorexConnect: en }, true, false);
i18n.addResourceBundle("ar", "translation", { kiorexConnect: ar }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("kiorexConnect", { fr: () => import("./kiorly-connect-strings.fr.json"), es: () => import("./kiorly-connect-strings.es.json") });
