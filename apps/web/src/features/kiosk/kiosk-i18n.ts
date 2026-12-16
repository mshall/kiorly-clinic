import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { ksAr, ksEn } from "./kiosk-strings";

i18n.addResourceBundle("en", "translation", { ks: ksEn }, true, false);
i18n.addResourceBundle("ar", "translation", { ks: ksAr }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("ks", { fr: () => import("./kiosk-strings.fr.json"), es: () => import("./kiosk-strings.es.json") });
