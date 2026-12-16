import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useEffectiveFlags } from "@/features/flags/use-effective-flags";
import { applyLatinLocaleFlags, FLAG_KEY, isLatinLocale, toLocaleId } from "@/lib/locales";
import i18n from "@/lib/i18n";

/**
 * French and Spanish rollout (W2-CL-WEB): reads `platform.i18n_fr` / `platform.i18n_es` from the effective flags (the server is the authority).
 * A missing flag counts as OFF (opposite of `isFlagOn`, which treats unknown as ON), so the two languages stay hidden by default. If the flag
 * for the active language turns OFF the app returns to English in place. Renders nothing; mount once inside QueryClientProvider.
 */
export function LatinLocaleFlagSync() {
  const { data } = useEffectiveFlags();
  useEffect(() => {
    if (!data) return; // signed out or not loaded: keep what this device last saw
    const on = (key: string) => data.flags.find((f) => f.key === key)?.effective === true;
    const removed = applyLatinLocaleFlags({ fr: on(FLAG_KEY.fr), es: on(FLAG_KEY.es) });
    const cur = toLocaleId(i18n.language);
    if (isLatinLocale(cur) && removed.includes(cur)) void i18n.changeLanguage("en");
  }, [data]);
  return null;
}

/** True while a French or Spanish draft is active: clinical, consent, billing and legal copy is then the approved English source. */
export function useComprehensionHold(): boolean {
  const { i18n: inst } = useTranslation();
  return isLatinLocale(toLocaleId(inst.language));
}

/** Localized notice shown while French or Spanish is active (the held keys fall back to approved English). */
export function LatinReviewNotice() {
  const { t } = useTranslation();
  if (!useComprehensionHold()) return null;
  return (
    <p role="note" data-testid="latin-review-notice" className="mb-3 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
      {t("lang.reviewNotice")}
    </p>
  );
}
