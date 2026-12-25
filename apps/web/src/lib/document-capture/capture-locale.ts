import { CAPTURE_LOCALES, CAPTURE_STRINGS, type CaptureLocale, type CaptureStringKey } from "@kiorly/document-capture";

/** Maps the app language (`ar`, `ar-EG`, `fr-CA` ...) to an SDK locale; unknown languages use English. */
export function captureLocaleFromLanguage(lang: string | undefined | null): CaptureLocale {
  const base = (lang ?? "").toLowerCase().split(/[-_]/)[0];
  return (CAPTURE_LOCALES as readonly string[]).includes(base) ? (base as CaptureLocale) : "en";
}

export const captureText = (locale: CaptureLocale, key: CaptureStringKey): string => CAPTURE_STRINGS[locale][key];

export function captureErrorText(locale: CaptureLocale, code: string | null | undefined): string {
  const key = `documentCapture.error.${code ?? "INTERNAL"}` as CaptureStringKey;
  return CAPTURE_STRINGS[locale][key] ?? CAPTURE_STRINGS[locale]["documentCapture.error.INTERNAL"];
}
