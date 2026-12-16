import { useTranslation } from "react-i18next";
import { isLatinLocale, toLocaleId } from "@/lib/locales";

/** True while a French or Spanish draft is active: clinical, consent, billing and legal copy is then the approved English source (W2-CL-WEB). */
export function useComprehensionHold(): boolean {
  const { i18n } = useTranslation();
  return isLatinLocale(toLocaleId(i18n.language));
}
