import { BadRequestException } from "@nestjs/common";
import { type ApiLocale, toApiLocale } from "./api-locale";

/**
 * W2-CL-API: stable semantic error codes with typed interpolation. The server sends `{ code, params, message }`: `message` stays the English
 * source (unchanged behaviour for existing clients); clients localize from `code` and `params` (never by matching message text), and integration
 * callers may ask for a language with `renderSemanticError`. Adding a language never changes a code.
 */
export interface SemanticErrorParams {
  LOCALE_UNSUPPORTED: { supported: readonly string[] };
  DOCUMENT_LANGUAGE_FIXED: { documentId: string; language: string };
  TRANSLATION_NOT_APPROVED: { domain: "clinical" | "consent" | "financial" | "legal" };
}
export type SemanticErrorCode = keyof SemanticErrorParams;

const MESSAGES: { [C in SemanticErrorCode]: Record<ApiLocale, (p: SemanticErrorParams[C]) => string> } = {
  LOCALE_UNSUPPORTED: {
    en: (p) => `Language is not supported. Use one of: ${p.supported.join(", ")}.`,
    ar: (p) => `اللغة غير مدعومة. استخدم إحدى: ${p.supported.join(", ")}.`,
    fr: (p) => `Cette langue n’est pas prise en charge. Utilisez l’une des suivantes : ${p.supported.join(", ")}.`,
    es: (p) => `El idioma no es compatible. Utilice uno de los siguientes: ${p.supported.join(", ")}.`,
  },
  DOCUMENT_LANGUAGE_FIXED: {
    en: (p) => `Document ${p.documentId} was issued in ${p.language} and keeps that language.`,
    ar: (p) => `صدر المستند ${p.documentId} باللغة ${p.language} ويبقى بها.`,
    fr: (p) => `Le document ${p.documentId} a été émis en ${p.language} et conserve cette langue.`,
    es: (p) => `El documento ${p.documentId} se emitió en ${p.language} y conserva ese idioma.`,
  },
  TRANSLATION_NOT_APPROVED: {
    en: (p) => `This ${p.domain} text is shown in the approved source language until its translation is approved.`,
    ar: (p) => `يُعرض هذا النص (${p.domain}) باللغة المصدر المعتمدة إلى أن تُعتمد ترجمته.`,
    fr: (p) => `Ce texte (${p.domain}) est affiché dans la langue source approuvée tant que sa traduction n’est pas approuvée.`,
    es: (p) => `Este texto (${p.domain}) se muestra en el idioma de origen aprobado hasta que se apruebe su traducción.`,
  },
};

export function renderSemanticError<C extends SemanticErrorCode>(code: C, params: SemanticErrorParams[C], locale?: string | null): string {
  const l = toApiLocale(locale) ?? "en";
  return (MESSAGES[code][l] as (p: SemanticErrorParams[C]) => string)(params);
}

export function semanticError<C extends SemanticErrorCode>(code: C, params: SemanticErrorParams[C]): BadRequestException {
  return new BadRequestException({ code, params, message: renderSemanticError(code, params, "en") });
}
