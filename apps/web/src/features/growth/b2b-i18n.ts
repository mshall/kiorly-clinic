import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import { b2bAr, b2bEn } from "./b2b-strings";

/** GRW-P4-C: merged under `growth.b2b` (deep merge keeps the existing growth keys). */
i18n.addResourceBundle("en", "translation", { growth: { b2b: b2bEn } }, true, false);
i18n.addResourceBundle("ar", "translation", { growth: { b2b: b2bAr } }, true, false);

/** French and Spanish (W2-CL-WEB, MACHINE_DRAFT): lazy chunks, loaded only when that language is active; T3 keys are held back (lib/i18n-critical.ts). */
registerLatinCatalogue("growth.b2b", { fr: () => import("./b2b-strings.fr.json"), es: () => import("./b2b-strings.es.json") });
