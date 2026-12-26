import i18n, { registerLatinCatalogue } from "@/lib/i18n";
import en from "./pay-recovery-strings.en.json";
import ar from "./pay-recovery-strings.ar.json";

/** Merged under `providerDesk` at import; shared locale JSON files and i18n.ts stay untouched. */
i18n.addResourceBundle("en", "translation", { providerDesk: en }, true, false);
i18n.addResourceBundle("ar", "translation", { providerDesk: ar }, true, false);

/** French and Spanish MACHINE_DRAFT chunks; T3 keys are filtered by lib/i18n-critical.ts (0 held keys in this namespace). */
registerLatinCatalogue("providerDesk", { fr: () => import("./pay-recovery-strings.fr.json"), es: () => import("./pay-recovery-strings.es.json") });
